import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';

export default function RiderEarnings() {
  const [earnings, setEarnings] = useState(null);
  const [range, setRange] = useState('today');
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => { loadEarnings(); }, [range]);

  const loadEarnings = async () => {
    try {
      const today = new Date();
      let startDate, endDate;

      if (range === 'today') {
        const d = today.toISOString().split('T')[0];
        startDate = d; endDate = d;
      } else if (range === 'week') {
        const weekAgo = new Date(today.getTime() - 7 * 24 * 3600 * 1000).toISOString().split('T')[0];
        startDate = weekAgo; endDate = today.toISOString().split('T')[0];
      } else {
        const monthAgo = new Date(today.getTime() - 30 * 24 * 3600 * 1000).toISOString().split('T')[0];
        startDate = monthAgo; endDate = today.toISOString().split('T')[0];
      }

      const res = await api.get(`/riders/${user.id || 1}/earnings`, {
        params: { startDate, endDate }
      });
      setEarnings(res.data);
    } catch (err) { console.error(err); }
  };

  return (
    <div>
      <div className="page-header">
        <h2>我的收入</h2>
      </div>

      <div className="filter-bar">
        <button className={`btn btn-sm ${range === 'today' ? '' : 'btn-secondary'}`}
          onClick={() => setRange('today')}>今日</button>
        <button className={`btn btn-sm ${range === 'week' ? '' : 'btn-secondary'}`}
          onClick={() => setRange('week')}>本周</button>
        <button className={`btn btn-sm ${range === 'month' ? '' : 'btn-secondary'}`}
          onClick={() => setRange('month')}>本月</button>
      </div>

      {earnings && (
        <>
          <div className="stats-grid">
            <div className="stat-card success">
              <div className="label">总收入(元)</div>
              <div className="value">{earnings.total.toFixed(2)}</div>
            </div>
            <div className="stat-card primary">
              <div className="label">完成订单</div>
              <div className="value">{earnings.count}</div>
            </div>
            <div className="stat-card warning">
              <div className="label">平均每单(元)</div>
              <div className="value">{earnings.avgPerOrder}</div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '16px' }}>结算明细</h3>
            {earnings.settlements.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>订单号</th>
                    <th>结算日期</th>
                    <th>配送距离</th>
                    <th>货物重量</th>
                    <th>提成金额</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {earnings.settlements.map(s => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: '500' }}>{s.order_no}</td>
                      <td className="text-sm">{s.settlement_date}</td>
                      <td className="text-sm">{s.distance.toFixed(1)} km</td>
                      <td className="text-sm">{s.weight} kg</td>
                      <td style={{ color: '#2ed573', fontWeight: '500' }}>¥{s.amount.toFixed(2)}</td>
                      <td>
                        <span className={`badge ${s.status === 'completed' ? 'delivered' : 'pending'}`}>
                          {s.status === 'completed' ? '已结算' : '待结算'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty-state">
                <div className="icon">💰</div>
                <p>暂无结算记录</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
