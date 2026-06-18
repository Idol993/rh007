const express = require('express');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');
const {
  calculateDistance, matchVehicle, calculateFreight,
  generateOrderNo, generateVerificationCode
} = require('../services/pricing');
const { findBestRider, planRoute } = require('../services/dispatch');
const { recognizeWaybill, verifyWaybill } = require('../services/ocr');
const { createSettlement } = require('../services/finance');
const { notifyNewOrder, notifyOrderStatusChange } = require('../socket');

const router = express.Router();

router.post('/quote', authenticate, (req, res) => {
  const { pickupLat, pickupLng, deliveryLat, deliveryLng, weight, volume } = req.body;

  if (!pickupLat || !pickupLng || !deliveryLat || !deliveryLng || !weight || !volume) {
    return res.status(400).json({ error: '请填写完整的配送信息' });
  }

  const distance = calculateDistance(
    parseFloat(pickupLat), parseFloat(pickupLng),
    parseFloat(deliveryLat), parseFloat(deliveryLng)
  );

  const vehicleType = matchVehicle(parseFloat(weight), parseFloat(volume), distance);
  if (!vehicleType) {
    return res.status(400).json({ error: '货物超出配送范围或规格限制' });
  }

  const freight = calculateFreight(vehicleType, distance, parseFloat(weight));
  const duration = Math.ceil(distance / (vehicleType === 'motorcycle' ? 0.4 : 0.5));

  res.json({
    distance: Math.round(distance * 100) / 100,
    vehicleType,
    vehicleName: vehicleType === 'motorcycle' ? '摩托车' : '厢式货车',
    estimatedDuration: duration,
    ...freight
  });
});

router.post('/', authenticate, requireRoles('merchant', 'dispatcher', 'admin'), (req, res) => {
  const {
    pickupAddress, pickupLat, pickupLng,
    deliveryAddress, deliveryLat, deliveryLng,
    cargoWeight, cargoVolume, cargoDesc, vehicleType
  } = req.body;

  if (!pickupAddress || !deliveryAddress || !cargoWeight || !cargoVolume) {
    return res.status(400).json({ error: '请填写完整的订单信息' });
  }

  let merchantId = null;
  if (req.user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
    merchantId = merchant.id;
  }

  const distance = calculateDistance(
    parseFloat(pickupLat), parseFloat(pickupLng),
    parseFloat(deliveryLat), parseFloat(deliveryLng)
  );

  const finalVehicleType = vehicleType || matchVehicle(cargoWeight, cargoVolume, distance);
  if (!finalVehicleType) {
    return res.status(400).json({ error: '货物超出配送范围或规格限制' });
  }

  const freight = calculateFreight(finalVehicleType, distance, cargoWeight);
  const orderNo = generateOrderNo();
  const verificationCode = generateVerificationCode();
  const duration = Math.ceil(distance / (finalVehicleType === 'motorcycle' ? 0.4 : 0.5));

  const orderData = {
    order_no: orderNo,
    merchant_id: merchantId,
    pickup_address: pickupAddress,
    pickup_lat: parseFloat(pickupLat),
    pickup_lng: parseFloat(pickupLng),
    delivery_address: deliveryAddress,
    delivery_lat: parseFloat(deliveryLat),
    delivery_lng: parseFloat(deliveryLng),
    cargo_weight: parseFloat(cargoWeight),
    cargo_volume: parseFloat(cargoVolume),
    cargo_desc: cargoDesc || '',
    vehicle_type: finalVehicleType,
    estimated_distance: Math.round(distance * 100) / 100,
    estimated_duration: duration,
    freight_fee: freight.freightFee,
    rider_commission: freight.riderCommission,
    status: 'pending',
    verification_code: verificationCode
  };

  const columns = Object.keys(orderData).join(', ');
  const placeholders = Object.keys(orderData).map(() => '?').join(', ');
  const values = Object.values(orderData);

  const result = db.prepare(`INSERT INTO orders (${columns}) VALUES (${placeholders})`).run(...values);
  const orderId = result.lastInsertRowid;

  const rider = findBestRider({
    ...orderData,
    id: orderId
  });

  if (rider) {
    db.prepare(`
      UPDATE orders SET rider_id = ?, status = 'assigned' WHERE id = ?
    `).run(rider.id, orderId);

    db.prepare(`
      UPDATE riders SET order_count = order_count + 1 WHERE id = ?
    `).run(rider.id);

    const order = db.prepare(`
      SELECT o.*, u.name as rider_name, u.phone as rider_phone
      FROM orders o
      LEFT JOIN riders r ON o.rider_id = r.id
      LEFT JOIN users u ON r.user_id = u.id
      WHERE o.id = ?
    `).get(orderId);

    notifyNewOrder(rider.id, order);
    notifyOrderStatusChange(orderId, 'assigned', { rider });
  }

  const finalOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  res.json({ order: finalOrder, assignedRider: rider });
});

router.get('/', authenticate, (req, res) => {
  const { status, page = 1, pageSize = 20 } = req.query;
  const offset = (page - 1) * pageSize;

  let whereClause = '';
  const params = [];

  if (req.user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
    whereClause += 'WHERE o.merchant_id = ?';
    params.push(merchant.id);
  } else if (req.user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
    whereClause += 'WHERE o.rider_id = ?';
    params.push(rider.id);
  }

  if (status) {
    whereClause += whereClause ? ' AND o.status = ?' : 'WHERE o.status = ?';
    params.push(status);
  }

  const orders = db.prepare(`
    SELECT o.*, 
      u1.name as merchant_name, 
      u2.name as rider_name, u2.phone as rider_phone,
      r.vehicle_type as rider_vehicle,
      r.current_lat as rider_lat, r.current_lng as rider_lng
    FROM orders o
    LEFT JOIN merchants m ON o.merchant_id = m.id
    LEFT JOIN users u1 ON m.user_id = u1.id
    LEFT JOIN riders r ON o.rider_id = r.id
    LEFT JOIN users u2 ON r.user_id = u2.id
    ${whereClause}
    ORDER BY o.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM orders o ${whereClause}
  `).get(...params).count;

  res.json({ orders, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.get('/:id', authenticate, (req, res) => {
  const order = db.prepare(`
    SELECT o.*, 
      u1.name as merchant_name, u1.phone as merchant_phone,
      m.shop_name, m.address as merchant_address,
      u2.name as rider_name, u2.phone as rider_phone,
      r.vehicle_type as rider_vehicle, r.plate_number,
      r.current_lat as rider_lat, r.current_lng as rider_lng
    FROM orders o
    LEFT JOIN merchants m ON o.merchant_id = m.id
    LEFT JOIN users u1 ON m.user_id = u1.id
    LEFT JOIN riders r ON o.rider_id = r.id
    LEFT JOIN users u2 ON r.user_id = u2.id
    WHERE o.id = ?
  `).get(req.params.id);

  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  const tracking = db.prepare(`
    SELECT * FROM order_tracking 
    WHERE order_id = ? 
    ORDER BY timestamp ASC
  `).all(req.params.id);

  res.json({ order, tracking });
});

router.post('/:id/pickup', authenticate, requireRoles('rider'), async (req, res) => {
  const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);

  if (!order || order.rider_id !== rider.id) {
    return res.status(403).json({ error: '无权操作此订单' });
  }

  if (order.status !== 'assigned') {
    return res.status(400).json({ error: '订单状态不正确' });
  }

  const { pickupPhoto } = req.body;
  let ocrResult = { extracted: {}, confidence: 0, verified: true };

  if (pickupPhoto) {
    try {
      const imagePath = pickupPhoto.startsWith('/uploads') 
        ? pickupPhoto.replace('/uploads/', '') 
        : pickupPhoto;
      const fullPath = require('path').join(__dirname, '../../uploads', imagePath);
      ocrResult.raw = await recognizeWaybill(fullPath);
      const verification = verifyWaybill(ocrResult.raw, order);
      ocrResult = { ...ocrResult.raw, verification };
    } catch (e) {
      console.error('OCR处理失败:', e);
    }
  }

  db.prepare(`
    UPDATE orders SET 
      status = 'picked_up', 
      pickup_photo = ?, 
      ocr_result = ?,
      updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(pickupPhoto || '', JSON.stringify(ocrResult), req.params.id);

  notifyOrderStatusChange(req.params.id, 'picked_up', { ocrVerified: ocrResult.verification?.verified });
  res.json({ message: '取货成功', ocrResult });
});

router.post('/:id/in-transit', authenticate, requireRoles('rider'), (req, res) => {
  const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);

  if (!order || order.rider_id !== rider.id) {
    return res.status(403).json({ error: '无权操作此订单' });
  }

  db.prepare(`
    UPDATE orders SET status = 'in_transit', updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(req.params.id);

  notifyOrderStatusChange(req.params.id, 'in_transit');
  res.json({ message: '开始配送' });
});

router.post('/:id/deliver', authenticate, requireRoles('rider'), (req, res) => {
  const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);

  if (!order || order.rider_id !== rider.id) {
    return res.status(403).json({ error: '无权操作此订单' });
  }

  const { verificationCode, faceVerified, deliveryPhoto, isException, exceptionType, exceptionPhotos } = req.body;

  if (isException) {
    db.prepare(`
      UPDATE orders SET 
        status = 'exception', 
        exception_type = ?, 
        exception_photos = ?,
        updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(exceptionType || '', (exceptionPhotos || []).join(','), req.params.id);

    db.prepare(`
      INSERT INTO claims (order_id, merchant_id, claim_amount, reason, photos, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(order.id, order.merchant_id, order.freight_fee * 2, exceptionType || '货物异常', (exceptionPhotos || []).join(','));

    notifyOrderStatusChange(req.params.id, 'exception', { exceptionType, exceptionPhotos });
    return res.json({ message: '异常签收已上报，理赔流程已启动' });
  }

  let verified = false;
  if (verificationCode && verificationCode === order.verification_code) {
    verified = true;
  } else if (faceVerified) {
    verified = true;
  }

  if (!verified) {
    return res.status(400).json({ error: '验证码错误或未完成验证' });
  }

  const settlement = createSettlement(order.id, rider.id, order.estimated_distance, order.cargo_weight);

  db.prepare(`
    UPDATE orders SET 
      status = 'delivered', 
      delivery_photo = ?,
      face_verified = ? ? 1 : 0,
      signed_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(deliveryPhoto || '', faceVerified ? 1 : 0, req.params.id);

  db.prepare(`
    UPDATE riders SET order_count = order_count - 1 WHERE id = ?
  `).run(rider.id);

  notifyOrderStatusChange(req.params.id, 'delivered', { settlement });
  res.json({ message: '签收成功', settlement });
});

router.post('/:id/route', authenticate, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  const rider = db.prepare('SELECT * FROM riders WHERE id = ?').get(order.rider_id);
  if (!rider) {
    return res.json({ waypoints: planRoute([order]) });
  }

  const riderOrders = db.prepare(`
    SELECT * FROM orders 
    WHERE rider_id = ? AND status IN ('assigned', 'picked_up', 'in_transit')
    ORDER BY created_at
  `).all(rider.id);

  res.json({ waypoints: planRoute(riderOrders) });
});

router.post('/:id/cancel', authenticate, requireRoles('merchant', 'dispatcher', 'admin'), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: '订单不存在' });
  }

  if (!['pending', 'assigned'].includes(order.status)) {
    return res.status(400).json({ error: '当前状态无法取消订单' });
  }

  if (order.rider_id) {
    db.prepare('UPDATE riders SET order_count = order_count - 1 WHERE id = ?').run(order.rider_id);
  }

  db.prepare(`
    UPDATE orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).run(req.params.id);

  notifyOrderStatusChange(req.params.id, 'cancelled');
  res.json({ message: '订单已取消' });
});

module.exports = router;
