const express = require('express');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');
const { findBestRider, planRoute } = require('../services/dispatch');
const { notifyNewOrder, notifyOrderStatusChange } = require('../socket');

const router = express.Router();

router.get('/pending', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  const orders = db.prepare(`
    SELECT o.*, m.shop_name, u.name as merchant_name
    FROM orders o
    JOIN merchants m ON o.merchant_id = m.id
    JOIN users u ON m.user_id = u.id
    WHERE o.status = 'pending'
    ORDER BY o.created_at ASC
  `).all();

  const availableRiders = db.prepare(`
    SELECT r.*, u.name, u.phone
    FROM riders r
    JOIN users u ON r.user_id = u.id
    WHERE r.online_status = 1 AND r.order_count < r.max_orders AND u.status = 'active'
  `).all();

  res.json({ orders, availableRiders });
});

router.post('/assign', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  const { orderId, riderId } = req.body;

  if (!orderId || !riderId) {
    return res.status(400).json({ error: '缺少订单或骑手信息' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!['pending', 'assigned'].includes(order.status)) {
    return res.status(400).json({ error: '订单状态不允许重新分配' });
  }

  const rider = db.prepare('SELECT * FROM riders WHERE id = ?').get(riderId);
  if (!rider) {
    return res.status(404).json({ error: '骑手不存在' });
  }

  if (order.rider_id && order.rider_id !== riderId) {
    db.prepare('UPDATE riders SET order_count = order_count - 1 WHERE id = ?').run(order.rider_id);
  }

  db.prepare(`
    UPDATE orders SET rider_id = ?, status = 'assigned', updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(riderId, orderId);

  if (order.rider_id !== riderId) {
    db.prepare('UPDATE riders SET order_count = order_count + 1 WHERE id = ?').run(riderId);
  }

  const fullOrder = db.prepare(`
    SELECT o.*, u.name as rider_name, u.phone as rider_phone
    FROM orders o
    LEFT JOIN riders r ON o.rider_id = r.id
    LEFT JOIN users u ON r.user_id = u.id
    WHERE o.id = ?
  `).get(orderId);

  notifyNewOrder(riderId, fullOrder);
  notifyOrderStatusChange(orderId, 'assigned', { rider });

  res.json({ message: '派单成功', order: fullOrder });
});

router.post('/auto-assign/:orderId', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.orderId);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (order.status !== 'pending') {
    return res.status(400).json({ error: '订单不是待分配状态' });
  }

  const rider = findBestRider(order);
  if (!rider) {
    return res.status(400).json({ error: '暂无可用骑手' });
  }

  db.prepare(`
    UPDATE orders SET rider_id = ?, status = 'assigned', updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(rider.id, order.id);

  db.prepare('UPDATE riders SET order_count = order_count + 1 WHERE id = ?').run(rider.id);

  const fullOrder = db.prepare(`
    SELECT o.*, u.name as rider_name, u.phone as rider_phone
    FROM orders o
    LEFT JOIN riders r ON o.rider_id = r.id
    LEFT JOIN users u ON r.user_id = u.id
    WHERE o.id = ?
  `).get(order.id);

  notifyNewOrder(rider.id, fullOrder);
  notifyOrderStatusChange(order.id, 'assigned', { rider });

  res.json({ message: '自动派单成功', order: fullOrder, rider });
});

router.get('/alerts', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  const { resolved } = req.query;

  let whereClause = '';
  const params = [];

  if (resolved !== undefined) {
    whereClause = 'WHERE ra.resolved = ?';
    params.push(resolved === 'true' ? 1 : 0);
  }

  const alerts = db.prepare(`
    SELECT ra.*, o.order_no, u.name as rider_name
    FROM risk_alerts ra
    LEFT JOIN orders o ON ra.order_id = o.id
    LEFT JOIN riders r ON ra.rider_id = r.id
    LEFT JOIN users u ON r.user_id = u.id
    ${whereClause}
    ORDER BY ra.created_at DESC
    LIMIT 100
  `).all(...params);

  res.json({ alerts });
});

router.post('/alerts/:id/resolve', authenticate, requireRoles('dispatcher', 'admin'), (req, res) => {
  db.prepare(`
    UPDATE risk_alerts SET resolved = 1 WHERE id = ?
  `).run(req.params.id);

  res.json({ message: '预警已处理' });
});

router.get('/rider/:riderId/route', authenticate, (req, res) => {
  const orders = db.prepare(`
    SELECT * FROM orders 
    WHERE rider_id = ? AND status IN ('assigned', 'picked_up', 'in_transit')
    ORDER BY created_at
  `).all(req.params.riderId);

  const rider = db.prepare('SELECT * FROM riders WHERE id = ?').get(req.params.riderId);

  res.json({
    waypoints: planRoute(orders),
    rider: {
      lat: rider?.current_lat,
      lng: rider?.current_lng
    },
    orders
  });
});

module.exports = router;
