import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import { useNavigate } from 'react-router-dom';

export default function MerchantDashboard() {
  const [stats, setStats] = useState(null);
  const [merchant, setMerchant] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [merchantRes, ordersRes, statsRes] = await Promise.all([
        api.get('/merchants/me'),
        api.get('/orders?pageSize=5'),
        api.get('/admin/stats')
      ]);
      setMerchant(merchantRes.data.merchant);
      setRecentOrders(ordersRes.data.orders);
      setStats({ ...statsRes.data.todayStats, merchantStats: merchantRes.data.stats });
    } catch (err) {
      console.error(err);
    }
  };

  const getStatusText = (status) => {
    const map = {
      pending: '待分配', assigned: '已派单', picked_up: '已取货',
      in_transit: '配送中', delivered: '已完成', exception: '异常', cancelled: '已取消'
    };
    return map[status] || status;
  };

  return (
    <div>
      <div className="page-header">
        <h2>工作台</h2>
        <button className="btn btn-sm" onClick={() => navigate('/merchant/create')}>
          ➕ 创建订单
        </button>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="label">今日订单</div>
            <div className="value">{stats.merchantStats?.total_orders || 0}</div>
          </div>
          <div className="stat-card success">
            <div className="label">已完成</div>
            <div className="value">{stats.merchantStats?.delivered_orders || 0}</div>
          </div>
          <div className="stat-card warning">
            <div className="label">累计消费(元)</div>
            <div className="value">{(stats.merchantStats?.total_spent || 0).toFixed(2)}</div>
          </div>
          <div className="stat-card danger">
            <div className="label">账户余额(元)</div>
            <div className="value">{(merchant?.balance || 0).toFixed(2)}</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex justify-between items-center mb-4">
          <h3>最近订单</h3>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/merchant/orders')}>
            查看全部 →
          </button>
        </div>
        {recentOrders.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>订单号</th>
                <th>配送地址</th>
                <th>费用</th>
                <th>状态</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map(o => (
                <tr key={o.id}>
                  <td style={{ fontWeight: '500' }}>{o.order_no}</td>
                  <td className="text-sm text-muted">{o.delivery_address}</td>
                  <td>¥{o.freight_fee}</td>
                  <td><span className={`badge ${o.status}`}>{getStatusText(o.status)}</span></td>
                  <td className="text-sm text-muted">{new Date(o.created_at).toLocaleString('zh-CN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <div className="icon">📦</div>
            <p>暂无订单，点击创建您的第一笔订单</p>
          </div>
        )}
      </div>
    </div>
  );
}
