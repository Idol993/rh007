const express = require('express');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');
const { getRiderEarnings } = require('../services/finance');

const router = express.Router();

router.get('/', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  const { online, vehicleType, page = 1, pageSize = 50 } = req.query;
  const offset = (page - 1) * pageSize;

  let whereClause = [];
  const params = [];

  if (online !== undefined) {
    whereClause.push('r.online_status = ?');
    params.push(online === 'true' ? 1 : 0);
  }

  if (vehicleType) {
    whereClause.push('r.vehicle_type = ?');
    params.push(vehicleType);
  }

  const whereSql = whereClause.length > 0 ? 'WHERE ' + whereClause.join(' AND ') : '';

  const riders = db.prepare(`
    SELECT r.*, u.name, u.username, u.phone, u.avatar, u.status
    FROM riders r
    JOIN users u ON r.user_id = u.id
    ${whereSql}
    ORDER BY r.online_status DESC, r.order_count ASC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM riders r JOIN users u ON r.user_id = u.id ${whereSql}
  `).get(...params).count;

  res.json({ riders, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.get('/me', authenticate, requireRoles('rider'), (req, res) => {
  const rider = db.prepare(`
    SELECT r.*, u.name, u.username, u.phone, u.avatar
    FROM riders r
    JOIN users u ON r.user_id = u.id
    WHERE r.user_id = ?
  `).get(req.user.id);

  const earnings = getRiderEarnings(rider.id);
  const todayOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders 
    WHERE rider_id = ? AND DATE(created_at) = DATE('now')
  `).get(rider.id).count;

  res.json({ rider, earnings, todayOrders });
});

router.get('/:id', authenticate, (req, res) => {
  const rider = db.prepare(`
    SELECT r.*, u.name, u.username, u.phone, u.avatar, u.status
    FROM riders r
    JOIN users u ON r.user_id = u.id
    WHERE r.id = ?
  `).get(req.params.id);

  if (!rider) {
    return res.status(404).json({ error: '骑手不存在' });
  }

  const activeOrders = db.prepare(`
    SELECT * FROM orders 
    WHERE rider_id = ? AND status IN ('assigned', 'picked_up', 'in_transit')
    ORDER BY created_at
  `).all(req.params.id);

  res.json({ rider, activeOrders });
});

router.post('/online', authenticate, requireRoles('rider'), (req, res) => {
  const { online, lat, lng } = req.body;

  const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);

  const updateData = { online_status: online ? 1 : 0 };
  if (lat !== undefined && lng !== undefined) {
    updateData.current_lat = lat;
    updateData.current_lng = lng;
  }

  const sets = Object.keys(updateData).map(k => `${k} = ?`).join(', ');
  const values = Object.values(updateData);

  db.prepare(`UPDATE riders SET ${sets} WHERE user_id = ?`).run(...values, req.user.id);

  res.json({ message: online ? '已上线' : '已下线', rider: { ...rider, ...updateData } });
});

router.post('/location', authenticate, requireRoles('rider'), (req, res) => {
  const { lat, lng, orderId } = req.body;

  if (lat === undefined || lng === undefined) {
    return res.status(400).json({ error: '缺少位置信息' });
  }

  const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);

  db.prepare(`
    UPDATE riders SET current_lat = ?, current_lng = ? WHERE id = ?
  `).run(parseFloat(lat), parseFloat(lng), rider.id);

  if (orderId) {
    db.prepare(`
      INSERT INTO order_tracking (order_id, rider_id, lat, lng)
      VALUES (?, ?, ?, ?)
    `).run(orderId, rider.id, parseFloat(lat), parseFloat(lng));
  }

  res.json({ message: '位置已更新' });
});

router.get('/:id/earnings', authenticate, (req, res) => {
  const { startDate, endDate } = req.query;

  if (req.user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
    if (rider.id !== parseInt(req.params.id)) {
      return res.status(403).json({ error: '无权查看他人收入' });
    }
  }

  const earnings = getRiderEarnings(req.params.id, startDate, endDate);
  res.json(earnings);
});

module.exports = router;
