const db = require('../database');
const XLSX = require('xlsx');

function calculateCommission(distance, weight) {
  const baseCommission = 5;
  const distanceCommission = Math.max(0, Math.ceil(distance - 3)) * 1.5;
  const weightCommission = Math.max(0, Math.ceil((weight - 5) / 5)) * 0.8;
  return Math.round((baseCommission + distanceCommission + weightCommission) * 100) / 100;
}

function createSettlement(orderId, riderId, distance, weight) {
  const amount = calculateCommission(distance, weight);
  const today = new Date().toISOString().split('T')[0];

  const stmt = db.prepare(`
    INSERT INTO settlements (rider_id, order_id, amount, distance, weight, settlement_date, status)
    VALUES (?, ?, ?, ?, ?, ?, 'completed')
  `);
  const result = stmt.run(riderId, orderId, amount, distance, weight, today);

  db.prepare(`
    INSERT INTO financial_records (type, order_id, rider_id, amount, description)
    VALUES ('commission', ?, ?, ?, ?)
  `).run(orderId, riderId, amount, `订单配送提成 - 距离${distance.toFixed(1)}km/重量${weight}kg`);

  db.prepare(`
    UPDATE riders SET total_deliveries = total_deliveries + 1 WHERE id = ?
  `).run(riderId);

  return { id: result.lastInsertRowid, amount };
}

function getRiderEarnings(riderId, startDate, endDate) {
  const params = [riderId];
  let dateFilter = '';
  
  if (startDate && endDate) {
    dateFilter = 'AND settlement_date BETWEEN ? AND ?';
    params.push(startDate, endDate);
  }

  const settlements = db.prepare(`
    SELECT s.*, o.order_no
    FROM settlements s
    JOIN orders o ON s.order_id = o.id
    WHERE s.rider_id = ? ${dateFilter}
    ORDER BY s.created_at DESC
  `).all(...params);

  const total = settlements.reduce((sum, s) => sum + s.amount, 0);
  const count = settlements.length;

  return {
    total,
    count,
    settlements,
    avgPerOrder: count > 0 ? (total / count).toFixed(2) : 0
  };
}

function getDailySettlement(date) {
  const targetDate = date || new Date().toISOString().split('T')[0];

  const results = db.prepare(`
    SELECT 
      r.id as rider_id,
      u.name as rider_name,
      u.phone,
      r.vehicle_type,
      COUNT(s.id) as order_count,
      SUM(s.amount) as total_amount,
      SUM(s.distance) as total_distance,
      SUM(s.weight) as total_weight
    FROM settlements s
    JOIN riders r ON s.rider_id = r.id
    JOIN users u ON r.user_id = u.id
    WHERE s.settlement_date = ? AND s.status = 'completed'
    GROUP BY r.id
    ORDER BY total_amount DESC
  `).all(targetDate);

  return {
    date: targetDate,
    summary: {
      totalRiders: results.length,
      totalOrders: results.reduce((sum, r) => sum + r.order_count, 0),
      totalAmount: Math.round(results.reduce((sum, r) => sum + r.total_amount, 0) * 100) / 100,
      totalDistance: Math.round(results.reduce((sum, r) => sum + r.total_distance, 0) * 100) / 100
    },
    details: results
  };
}

function exportFinancialRecords(startDate, endDate) {
  const records = db.prepare(`
    SELECT 
      fr.id,
      fr.type,
      fr.amount,
      fr.description,
      fr.created_at,
      o.order_no,
      u1.name as rider_name,
      u2.name as merchant_name
    FROM financial_records fr
    LEFT JOIN orders o ON fr.order_id = o.id
    LEFT JOIN riders r ON fr.rider_id = r.id
    LEFT JOIN users u1 ON r.user_id = u1.id
    LEFT JOIN merchants m ON fr.merchant_id = m.id
    LEFT JOIN users u2 ON m.user_id = u2.id
    WHERE DATE(fr.created_at) BETWEEN ? AND ?
    ORDER BY fr.created_at DESC
  `).all(startDate, endDate);

  const ws = XLSX.utils.json_to_sheet(records.map(r => ({
    '流水号': r.id,
    '类型': r.type,
    '金额(元)': r.amount,
    '描述': r.description,
    '订单号': r.order_no || '-',
    '骑手': r.rider_name || '-',
    '商户': r.merchant_name || '-',
    '时间': r.created_at
  })));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '财务流水');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return buffer;
}

module.exports = {
  calculateCommission,
  createSettlement,
  getRiderEarnings,
  getDailySettlement,
  exportFinancialRecords
};
