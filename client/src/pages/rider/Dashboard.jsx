import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import { io } from 'socket.io-client';
import { useNavigate } from 'react-router-dom';

export default function RiderDashboard() {
  const [rider, setRider] = useState(null);
  const [stats, setStats] = useState(null);
  const [online, setOnline] = useState(false);
  const [activeOrders, setActiveOrders] = useState([]);
  const [newOrders, setNewOrders] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
    const socket = io();
    socket.on('new_order', (data) => {
      setNewOrders(prev => [data.order, ...prev]);
    });
    return () => socket.disconnect();
  }, []);

  const loadData = async () => {
    try {
      const res = await api.get('/riders/me');
      setRider(res.data.rider);
      setStats(res.data.earnings);
      setOnline(res.data.rider.online_status === 1);
      const ordersRes = await api.get('/orders?status=assigned');
      setActiveOrders(ordersRes.data.orders.filter(o => ['assigned', 'picked_up', 'in_transit'].includes(o.status)));
    } catch (err) { console.error(err); }
  };

  const toggleOnline = async () => {
    try {
      if (navigator.geolocation && !online) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          await api.post('/riders/online', {
            online: !online, lat: pos.coords.latitude, lng: pos.coords.longitude });
          setOnline(!online);
          loadData();
        }, async () => {
          await api.post('/riders/online', { online: !online, lat: 39.9100, lng: 116.4500 });
          setOnline(!online);
          loadData();
        });
      } else {
        await api.post('/riders/online', { online: !online });
        setOnline(!online);
        loadData();
      }
    } catch (err) {
      alert(err.response?.data?.error || '操作失败');
    }
  };

  const getStatusText = (s) => {
    const map = { assigned: '待取货', picked_up: '已取货', in_transit: '配送中' };
    return map[s] || s;
  };

  return (
    <div>
      <div className="page-header">
        <h2>骑手工作台</h2>
        <button className={`btn btn-sm ${online ? 'btn-danger' : 'btn-success'}`} onClick={toggleOnline}>
          {online ? '🔴 下线' : '🟢 上线接单'}
        </button>
      </div>

      {rider && (
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="label">今日收入(元)</div>
            <div className="value">{stats?.total || '0.00'}</div>
            <div className="trend">共 {stats?.count || 0} 单</div>
          </div>
          <div className="stat-card success">
            <div className="label">进行中订单</div>
            <div className="value">{activeOrders.length}</div>
            <div className="trend">最大接单上限 {rider.max_orders} 单</div>
          </div>
          <div className="stat-card warning">
            <div className="label">服务评分</div>
            <div className="value">{rider.rating}</div>
            <div className="trend">累计配送 {rider.total_deliveries} 单</div>
          </div>
          <div className="stat-card danger">
            <div className="label">当前状态</div>
            <div className="value" style={{ fontSize: '20px' }}>
              <span className={`badge ${online ? 'online' : 'offline'}`}>
                {online ? '在线接单中' : '离线'}
              </span>
            </div>
          </div>
        </div>
      )}

      {newOrders.length > 0 && (
        <div className="card" style={{ border: '2px solid #ffa502' }}>
          <h3 style={{ color: '#ffa502', marginBottom: '16px' }}>🔔 新订单提醒</h3>
          {newOrders.map(o => (
            <div key={o.id} className="rider-card">
              <div className="rider-avatar">{o.order_no.slice(-2)}</div>
              <div className="flex-1">
                <div style={{ fontWeight: '500' }}>{o.order_no}</div>
                <div className="text-sm text-muted">{o.delivery_address}</div>
                <div className="text-sm">距离: {o.estimated_distance}km · 费用: ¥{o.rider_commission}</div>
              </div>
              <button className="btn btn-success btn-sm" onClick={() => {
                setNewOrders(prev => prev.filter(x => x.id !== o.id));
                navigate('/rider/orders');
              }}>查看</button>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="flex justify-between items-center mb-4">
          <h3>进行中订单</h3>
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/rider/orders')}>
            全部订单 →
          </button>
        </div>
        {activeOrders.length > 0 ? (
          activeOrders.map(o => (
            <div key={o.id} className="rider-card" onClick={() => navigate(`/rider/orders`)}>
              <div className="rider-avatar">{o.order_no.slice(-2)}</div>
              <div className="flex-1">
                <div style={{ fontWeight: '500' }}>{o.order_no}</div>
                <div className="text-sm text-muted">取: {o.pickup_address}</div>
                <div className="text-sm text-muted">送: {o.delivery_address}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div><span className={`badge ${o.status}`}>{getStatusText(o.status)}</span></div>
                <div className="text-sm mt-4">¥{o.rider_commission}</div>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <div className="icon">📦</div>
            <p>{online ? '暂无进行中订单，等待系统派单...' : '请先上线接单'}</p>
          </div>
        )}
      </div>
    </div>
  );
}
