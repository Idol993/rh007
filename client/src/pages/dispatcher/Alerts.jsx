import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import { io } from 'socket.io-client';

export default function DispatcherAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('unresolved');

  useEffect(() => {
    loadAlerts();
    const socket = io();
    socket.emit('join_dispatcher');
    socket.on('risk_alert', (data) => {
      setAlerts(prev => [{
        id: Date.now(),
        alert_type: data.type,
        alert_message: `订单偏离/超时提醒`,
        alert_level: data.type === 'stop_timeout' ? 'high' : 'warning',
        resolved: 0,
        created_at: data.timestamp,
        ...data
      }, ...prev]);
    });
    return () => socket.disconnect();
  }, [filter]);

  const loadAlerts = async () => {
    try {
      const resolved = filter === 'resolved' ? true : filter === 'unresolved' ? false : undefined;
      const params = resolved !== undefined ? { resolved } : {};
      const res = await api.get('/dispatch/alerts', { params });
      setAlerts(res.data.alerts);
    } catch (err) { console.error(err); }
  };

  const handleResolve = async (id) => {
    try {
      await api.post(`/dispatch/alerts/${id}/resolve`);
      loadAlerts();
    } catch (err) { console.error(err); }
  };

  const getAlertIcon = (type) => ({
    route_deviation: '🛣️',
    stop_timeout: '⏱️',
    speed_violation: '⚡',
    area_violation: '🚫'
  }[type] || '⚠️');

  const getAlertName = (type) => ({
    route_deviation: '路线偏离',
    stop_timeout: '停留超时',
    speed_violation: '超速',
    area_violation: '越界'
  }[type] || '预警');

  return (
    <div>
      <div className="page-header">
        <h2>风控预警中心</h2>
      </div>

      <div className="filter-bar">
        <button className={`btn btn-sm ${filter === 'unresolved' ? '' : 'btn-secondary'}`}
          onClick={() => setFilter('unresolved')}>未处理</button>
        <button className={`btn btn-sm ${filter === 'resolved' ? '' : 'btn-secondary'}`}
          onClick={() => setFilter('resolved')}>已处理</button>
        <button className={`btn btn-sm ${filter === 'all' ? '' : 'btn-secondary'}`}
          onClick={() => setFilter('all')}>全部</button>
      </div>

      <div className="card">
        <div className="alert-list">
          {alerts.length > 0 ? (
            alerts.map(a => (
              <div key={a.id} className={`alert-item ${a.alert_level}`} style={{ opacity: a.resolved ? 0.6 : 1 }}>
                <div className="flex justify-between items-center">
                  <div className="flex items-center" style={{ gap: '16px' }}>
                    <div style={{ fontSize: '32px' }}>{getAlertIcon(a.alert_type)}</div>
                    <div>
                      <div style={{ fontWeight: '500', fontSize: '16px' }}>
                        {getAlertName(a.alert_type)}
                        <span className={`badge ${a.alert_level}`} style={{ marginLeft: '8px' }}>
                          {a.alert_level === 'high' ? '高风险' : '警告'}
                        </span>
                      </div>
                      <div style={{ marginTop: '4px' }}>{a.alert_message}</div>
                      <div className="text-sm text-muted" style={{ marginTop: '4px' }}>
                        订单: {a.order_no || a.orderId} · 骑手: {a.rider_name || a.riderId} · 
                        {new Date(a.created_at || a.timestamp).toLocaleString('zh-CN')}
                      </div>
                    </div>
                  </div>
                  {!a.resolved && (
                    <button className="btn btn-secondary btn-sm" onClick={() => handleResolve(a.id)}>
                      标记已处理
                    </button>
                  )}
                  {a.resolved && <span className="badge delivered">已处理</span>}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">
              <div className="icon">✅</div>
              <p>暂无预警信息</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
