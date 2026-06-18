const express = require('express');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const { page = 1, pageSize = 50 } = req.query;
  const offset = (page - 1) * pageSize;

  const merchants = db.prepare(`
    SELECT m.*, u.name, u.username, u.phone, u.status
    FROM merchants m
    JOIN users u ON m.user_id = u.id
    ORDER BY m.created_at DESC
    LIMIT ? OFFSET ?
  `).all(parseInt(pageSize), offset);

  const total = db.prepare('SELECT COUNT(*) as count FROM merchants').get().count;

  res.json({ merchants, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.get('/me', authenticate, requireRoles('merchant'), (req, res) => {
  const merchant = db.prepare(`
    SELECT m.*, u.name, u.username, u.phone, u.avatar
    FROM merchants m
    JOIN users u ON m.user_id = u.id
    WHERE m.user_id = ?
  `).get(req.user.id);

  if (!merchant) {
    return res.status(404).json({ error: '商户信息不存在' });
  }

  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total_orders,
      SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_orders,
      SUM(CASE WHEN status = 'delivered' THEN freight_fee ELSE 0 END) as total_spent
    FROM orders WHERE merchant_id = ?
  `).get(merchant.id);

  res.json({ merchant, stats });
});

router.get('/:id', authenticate, (req, res) => {
  const merchant = db.prepare(`
    SELECT m.*, u.name, u.username, u.phone, u.status
    FROM merchants m
    JOIN users u ON m.user_id = u.id
    WHERE m.id = ?
  `).get(req.params.id);

  if (!merchant) {
    return res.status(404).json({ error: '商户不存在' });
  }

  res.json({ merchant });
});

router.put('/me', authenticate, requireRoles('merchant'), (req, res) => {
  const { shopName, address, lat, lng } = req.body;

  db.prepare(`
    UPDATE merchants SET 
      shop_name = COALESCE(?, shop_name),
      address = COALESCE(?, address),
      lat = COALESCE(?, lat),
      lng = COALESCE(?, lng)
    WHERE user_id = ?
  `).run(shopName, address, lat, lng, req.user.id);

  const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
  res.json({ merchant });
});

router.post('/recharge', authenticate, requireRoles('merchant', 'admin'), (req, res) => {
  const { amount, merchantId } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ error: '充值金额必须大于0' });
  }

  let targetMerchantId = merchantId;
  if (req.user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
    targetMerchantId = merchant.id;
  }

  db.prepare(`
    UPDATE merchants SET balance = balance + ? WHERE id = ?
  `).run(parseFloat(amount), targetMerchantId);

  db.prepare(`
    INSERT INTO financial_records (type, merchant_id, amount, description)
    VALUES ('recharge', ?, ?, '账户充值')
  `).run(targetMerchantId, parseFloat(amount));

  const merchant = db.prepare('SELECT * FROM merchants WHERE id = ?').get(targetMerchantId);
  res.json({ message: '充值成功', balance: merchant.balance });
});

module.exports = router;
