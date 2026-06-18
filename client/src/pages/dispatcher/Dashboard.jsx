import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import api from '../../utils/api.js';
import { io } from 'socket.io-client';

export default function DispatcherDashboard() {
  const [stats, setStats] = useState(null);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [availableRiders, setAvailableRiders] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const mapRef = useRef(null);
  const mapContainer = useRef(null);
  const markersRef = useRef({});

  useEffect(() => {
    loadData();
    const socket = io();
    socket.emit('join_dispatcher');
    socket.on('dispatch_order_update', loadData);
    socket.on('risk_alert', (data) => {
      setAlerts(prev => [data, ...prev]);
    });
    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    if (mapContainer.current && !mapRef.current) {
      initMap();
    }
  }, [stats]);

  useEffect(() => {
    if (mapRef.current && availableRiders.length > 0) {
      updateRiderMarkers();
    }
  }, [availableRiders]);

  const loadData = async () => {
    try {
      const [statsRes, pendingRes, alertsRes, heatmapRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/dispatch/pending'),
        api.get('/dispatch/alerts', { params: { resolved: false } }),
        api.get('/admin/heatmap')
      ]);
      setStats(statsRes.data.todayStats);
      setPendingOrders(pendingRes.data.orders);
      setAvailableRiders(heatmapRes.data.activeRiders || pendingRes.data.availableRiders);
      setAlerts(alertsRes.data.alerts);
    } catch (err) { console.error(err); }
  };

  const initMap = () => {
    mapRef.current = L.map(mapContainer.current).setView([39.9087, 116.4476], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(mapRef.current);
  };

  const updateRiderMarkers = () => {
    Object.values(markersRef.current).forEach(m => m.remove());
    markersRef.current = {};

    availableRiders.forEach(rider => {
      if (!rider.lat || !rider.lng) return;
      const color = rider.order_count >= rider.max_orders ? '#94a3b8' : '#2ed573';
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div style="background:${color};color:white;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);">
          ${rider.vehicle_type === 'motorcycle' ? '🛵' : '🚐'}
        </div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      const marker = L.marker([rider.lat, rider.lng], { icon })
        .addTo(mapRef.current)
        .bindPopup(`
          <b>${rider.name}</b><br>
          ${rider.vehicle_type === 'motorcycle' ? '摩托车' : '厢式货车'}<br>
          当前订单: ${rider.order_count}/${rider.max_orders}
        `);
      markersRef.current[`rider_${rider.id}`] = marker;
    });
  };

  const handleAutoAssign = async (orderId) => {
    try {
      await api.post(`/dispatch/auto-assign/${orderId}`);
      alert('自动派单成功');
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || '派单失败');
    }
  };

  const getStatusText = (s) => ({
    pending: '待分配', assigned: '已派单', in_transit: '配送中', delivered: '已完成'
  }[s] || s);

  return (
    <div>
      <div className="page-header">
        <h2>调度中心</h2>
        <button className="btn btn-sm" onClick={loadData}>🔄 刷新</button>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="label">今日订单</div>
            <div className="value">{stats.totalOrders}</div>
            <div className="trend">进行中 {stats.activeOrders}</div>
          </div>
          <div className="stat-card success">
            <div className="label">妥投率</div>
            <div className="value">{stats.successRate}%</div>
            <div className="trend">已完成 {stats.deliveredOrders}</div>
          </div>
          <div className="stat-card warning">
            <div className="label">平均配送时长</div>
            <div className="value">{stats.avgDeliveryTime} 分钟</div>
          </div>
          <div className="stat-card danger">
            <div className="label">在线骑手</div>
            <div className="value">{stats.onlineRiders}/{stats.totalRiders}</div>
          </div>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>🗺️ 骑手实时位置</h3>
          <div ref={mapContainer} style={{ height: '400px', borderRadius: '8px', overflow: 'hidden' }}></div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>⏳ 待分配订单 ({pendingOrders.length})</h3>
          {pendingOrders.length > 0 ? (
            pendingOrders.map(o => (
              <div key={o.id} className="rider-card" style={{ marginBottom: '8px' }}>
                <div className="rider-avatar">{o.order_no.slice(-2)}</div>
                <div className="flex-1">
                  <div style={{ fontWeight: '500' }}>{o.order_no}</div>
                  <div className="text-sm text-muted">{o.delivery_address}</div>
                  <div className="text-sm">{o.estimated_distance}km · ¥{o.freight_fee}</div>
                </div>
                <button className="btn btn-success btn-sm" onClick={() => handleAutoAssign(o.id)}>
                  自动派单
                </button>
              </div>
            ))
          ) : (
            <div className="empty-state"><div className="icon">✅</div><p>所有订单已分配</p></div>
          )}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: '16px', color: '#ff4757' }}>⚠️ 风控预警 ({alerts.length})</h3>
          <div className="alert-list">
            {alerts.map(a => (
              <div key={a.id} className={`alert-item ${a.alert_level}`}>
                <div className="flex justify-between items-center">
                  <div>
                    <div style={{ fontWeight: '500' }}>
                      {a.alert_type === 'route_deviation' ? '🛣️ 路线偏离' : '⏱️ 停留超时'}
                    </div>
                    <div className="text-sm text-muted">{a.alert_message}</div>
                    <div className="text-sm text-muted">
                      订单: {a.order_no} · 骑手: {a.rider_name} · {new Date(a.created_at).toLocaleString('zh-CN')}
                    </div>
                  </div>
                  <button className="btn btn-secondary btn-sm" onClick={async () => {
                    await api.post(`/dispatch/alerts/${a.id}/resolve`);
                    loadData();
                  }}>已处理</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
