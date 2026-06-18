const express = require('express');
const db = require('../database');
const { authenticate, requireRoles } = require('../middleware/auth');
const {
  getRiderEarnings, getDailySettlement, exportFinancialRecords
} = require('../services/finance');

const router = express.Router();

router.get('/settlement/daily', authenticate, requireRoles('admin', 'dispatcher', 'rider'), (req, res) => {
  const { date } = req.query;

  if (req.user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
    const earnings = getRiderEarnings(rider.id, date, date);
    return res.json(earnings);
  }

  const settlement = getDailySettlement(date);
  res.json(settlement);
});

router.get('/riders/:riderId/earnings', authenticate, (req, res) => {
  const { startDate, endDate } = req.query;

  if (req.user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
    if (rider.id !== parseInt(req.params.riderId)) {
      return res.status(403).json({ error: '无权查看他人收入' });
    }
  } else if (!['admin', 'dispatcher'].includes(req.user.role)) {
    return res.status(403).json({ error: '权限不足' });
  }

  const earnings = getRiderEarnings(req.params.riderId, startDate, endDate);
  res.json(earnings);
});

router.get('/records', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const { startDate, endDate, type, page = 1, pageSize = 50 } = req.query;
  const offset = (page - 1) * pageSize;

  let whereClause = [];
  const params = [];

  if (startDate && endDate) {
    whereClause.push('DATE(fr.created_at) BETWEEN ? AND ?');
    params.push(startDate, endDate);
  }

  if (type) {
    whereClause.push('fr.type = ?');
    params.push(type);
  }

  const whereSql = whereClause.length > 0 ? 'WHERE ' + whereClause.join(' AND ') : '';

  const records = db.prepare(`
    SELECT fr.*, o.order_no, u1.name as rider_name, u2.name as merchant_name
    FROM financial_records fr
    LEFT JOIN orders o ON fr.order_id = o.id
    LEFT JOIN riders r ON fr.rider_id = r.id
    LEFT JOIN users u1 ON r.user_id = u1.id
    LEFT JOIN merchants m ON fr.merchant_id = m.id
    LEFT JOIN users u2 ON m.user_id = u2.id
    ${whereSql}
    ORDER BY fr.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM financial_records fr ${whereSql}
  `).get(...params).count;

  const summary = db.prepare(`
    SELECT 
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN type = 'commission' THEN amount ELSE 0 END), 0) as total_commission,
      COALESCE(SUM(CASE WHEN type = 'recharge' THEN amount ELSE 0 END), 0) as total_recharge,
      COALESCE(SUM(amount), 0) as total_amount
    FROM financial_records fr ${whereSql}
  `).get(...params);

  res.json({ records, total, page: parseInt(page), pageSize: parseInt(pageSize), summary });
});

router.get('/export', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const { startDate, endDate } = req.query;

  if (!startDate || !endDate) {
    return res.status(400).json({ error: '请指定导出日期范围' });
  }

  const buffer = exportFinancialRecords(startDate, endDate);
  const filename = `财务流水_${startDate}_${endDate}.xlsx`;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
  res.send(buffer);
});

router.get('/claims', authenticate, requireRoles('admin', 'dispatcher', 'merchant'), (req, res) => {
  const { status, page = 1, pageSize = 30 } = req.query;
  const offset = (page - 1) * pageSize;

  let whereClause = [];
  const params = [];

  if (req.user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
    whereClause.push('c.merchant_id = ?');
    params.push(merchant.id);
  }

  if (status) {
    whereClause.push('c.status = ?');
    params.push(status);
  }

  const whereSql = whereClause.length > 0 ? 'WHERE ' + whereClause.join(' AND ') : '';

  const claims = db.prepare(`
    SELECT c.*, o.order_no, o.freight_fee, u.name as merchant_name
    FROM claims c
    LEFT JOIN orders o ON c.order_id = o.id
    LEFT JOIN merchants m ON c.merchant_id = m.id
    LEFT JOIN users u ON m.user_id = u.id
    ${whereSql}
    ORDER BY c.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM claims c ${whereSql}
  `).get(...params).count;

  res.json({ claims, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.post('/claims/:id/process', authenticate, requireRoles('admin', 'dispatcher'), (req, res) => {
  const { status, amount } = req.body;

  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: '状态无效' });
  }

  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
  if (!claim) {
    return res.status(404).json({ error: '理赔单不存在' });
  }

  if (claim.status !== 'pending') {
    return res.status(400).json({ error: '理赔单已处理' });
  }

  db.prepare('UPDATE claims SET status = ?, claim_amount = COALESCE(?, claim_amount) WHERE id = ?')
    .run(status, amount, req.params.id);

  if (status === 'approved' && amount) {
    db.prepare(`
      INSERT INTO financial_records (type, order_id, merchant_id, amount, description)
      VALUES ('claim', ?, ?, ?, '理赔赔付')
    `).run(claim.order_id, claim.merchant_id, parseFloat(amount));
  }

  res.json({ message: '理赔处理完成' });
});

module.exports = router;
