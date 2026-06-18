const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/stats', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const totalOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders WHERE DATE(created_at) = ?
  `).get(today).count;

  const deliveredOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders 
    WHERE status = 'delivered' AND DATE(created_at) = ?
  `).get(today).count;

  const avgDeliveryTime = db.prepare(`
    SELECT AVG(
      (julianday(signed_at) - julianday(created_at)) * 24 * 60
    ) as avg_time
    FROM orders 
    WHERE status = 'delivered' AND DATE(created_at) = ?
  `).get(today).avg_time;

  const onlineRiders = db.prepare(`
    SELECT COUNT(*) as count FROM riders WHERE online_status = 1
  `).get().count;

  const totalRiders = db.prepare('SELECT COUNT(*) as count FROM riders').get().count;
  const activeOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders 
    WHERE status IN ('assigned', 'picked_up', 'in_transit')
  `).get().count;

  const successRate = totalOrders > 0 ? (deliveredOrders / totalOrders * 100).toFixed(1) : 0;

  const revenue = db.prepare(`
    SELECT COALESCE(SUM(freight_fee), 0) as total 
    FROM orders WHERE status = 'delivered' AND DATE(created_at) = ?
  `).get(today).total;

  res.json({
    todayStats: {
      totalOrders,
      deliveredOrders,
      activeOrders,
      avgDeliveryTime: avgDeliveryTime ? Math.round(avgDeliveryTime) : 0,
      successRate: parseFloat(successRate),
      revenue: Math.round(revenue * 100) / 100,
      onlineRiders,
      totalRiders
    }
  });
});

router.get('/heatmap', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const { startDate, endDate } = req.query;
  const today = new Date().toISOString().split('T')[0];

  const orders = db.prepare(`
    SELECT delivery_lat as lat, delivery_lng as lng, COUNT(*) as count
    FROM orders
    WHERE status = 'delivered' 
      AND DATE(created_at) BETWEEN ? AND ?
      AND delivery_lat IS NOT NULL 
      AND delivery_lng IS NOT NULL
    GROUP BY delivery_lat, delivery_lng
    ORDER BY count DESC
    LIMIT 200
  `).all(startDate || today, endDate || today);

  const pickupOrders = db.prepare(`
    SELECT pickup_lat as lat, pickup_lng as lng, COUNT(*) as count
    FROM orders
    WHERE status IN ('pending', 'assigned', 'picked_up', 'in_transit')
      AND pickup_lat IS NOT NULL 
      AND pickup_lng IS NOT NULL
    GROUP BY pickup_lat, pickup_lng
    ORDER BY count DESC
    LIMIT 100
  `).all();

  const activeRiders = db.prepare(`
    SELECT r.id, r.current_lat as lat, r.current_lng as lng, 
           r.vehicle_type, r.order_count, u.name, r.online_status
    FROM riders r
    JOIN users u ON r.user_id = u.id
    WHERE r.online_status = 1
  `).all();

  res.json({
    deliveryPoints: orders,
    pickupPoints: pickupOrders,
    activeRiders
  });
});

router.get('/users', authenticate, requireRoles('admin'), (req, res) => {
  const { role, page = 1, pageSize = 50 } = req.query;
  const offset = (page - 1) * pageSize;

  let whereClause = '';
  const params = [];

  if (role) {
    whereClause = 'WHERE role = ?';
    params.push(role);
  }

  const users = db.prepare(`
    SELECT id, username, role, name, phone, status, created_at
    FROM users ${whereClause}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  const total = db.prepare(`SELECT COUNT(*) as count FROM users ${whereClause}`).get(...params).count;

  res.json({ users, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.post('/users', authenticate, requireRoles('admin'), (req, res) => {
  const { username, password, role, name, phone } = req.body;

  if (!username || !password || !role) {
    return res.status(400).json({ error: '必填项不能为空' });
  }

  if (!['rider', 'merchant', 'dispatcher', 'admin'].includes(role)) {
    return res.status(400).json({ error: '角色无效' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return res.status(400).json({ error: '用户名已存在' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);

  const result = db.prepare(`
    INSERT INTO users (username, password, role, name, phone, status)
    VALUES (?, ?, ?, ?, ?, 'active')
  `).run(username, hashedPassword, role, name || '', phone || '');

  const userId = result.lastInsertRowid;

  if (role === 'rider') {
    db.prepare(`
      INSERT INTO riders (user_id, vehicle_type, online_status, order_count, max_orders, rating)
      VALUES (?, 'motorcycle', 0, 0, 5, 5.0)
    `).run(userId);
  } else if (role === 'merchant') {
    db.prepare(`
      INSERT INTO merchants (user_id, shop_name, balance)
      VALUES (?, ?, 0)
    `).run(userId, name || '新商户');
  }

  res.json({ message: '用户创建成功', userId });
});

router.put('/users/:id', authenticate, requireRoles('admin'), (req, res) => {
  const { name, phone, status, role } = req.body;

  db.prepare(`
    UPDATE users SET 
      name = COALESCE(?, name),
      phone = COALESCE(?, phone),
      status = COALESCE(?, status),
      role = COALESCE(?, role)
    WHERE id = ?
  `).run(name, phone, status, role, req.params.id);

  res.json({ message: '用户信息已更新' });
});

router.post('/users/:id/reset-password', authenticate, requireRoles('admin'), (req, res) => {
  const { password } = req.body;

  if (!password || password.length < 6) {
    return res.status(400).json({ error: '密码至少6位' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashedPassword, req.params.id);

  res.json({ message: '密码重置成功' });
});

router.put('/riders/:id', authenticate, requireRoles('admin'), (req, res) => {
  const { vehicleType, plateNumber, maxOrders } = req.body;

  db.prepare(`
    UPDATE riders SET 
      vehicle_type = COALESCE(?, vehicle_type),
      plate_number = COALESCE(?, plate_number),
      max_orders = COALESCE(?, max_orders)
    WHERE id = ?
  `).run(vehicleType, plateNumber, maxOrders, req.params.id);

  res.json({ message: '骑手信息已更新' });
});

module.exports = router;
