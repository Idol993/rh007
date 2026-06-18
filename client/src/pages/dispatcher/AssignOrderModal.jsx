import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';

export default function AssignOrderModal({ order, onClose }) {
  const [riders, setRiders] = useState([]);
  const [selectedRider, setSelectedRider] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadRiders();
  }, [order.vehicle_type]);

  const loadRiders = async () => {
    try {
      const res = await api.get('/riders', {
        params: { online: true, vehicleType: order.vehicle_type, pageSize: 50 }
      });
      setRiders(res.data.riders);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAutoAssign = async () => {
    setLoading(true);
    try {
      await api.post(`/dispatch/auto-assign/${order.id}`);
      alert('自动派单成功');
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '派单失败');
    } finally {
      setLoading(false);
    }
  };

  const handleManualAssign = async () => {
    if (!selectedRider) {
      alert('请选择骑手');
      return;
    }
    setLoading(true);
    try {
      await api.post('/dispatch/assign', { orderId: order.id, riderId: selectedRider.id });
      alert(`已派单给骑手 ${selectedRider.name}`);
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '派单失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
        <h3>派单 - {order.order_no}</h3>

        <div className="tracking-route-info mb-4">
          <div className="addr-from">
            <span className="addr-dot"></span>
            <div>
              <div style={{ fontWeight: '500' }}>{order.pickup_address}</div>
            </div>
          </div>
          <div className="line-between"></div>
          <div className="addr-to">
            <span className="addr-dot to"></span>
            <div>
              <div style={{ fontWeight: '500' }}>{order.delivery_address}</div>
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center mb-4">
          <div className="text-sm text-muted">
            {order.vehicle_type === 'motorcycle' ? '🏍️ 摩托车' : '🚐 厢式货车'} · 
            {order.estimated_distance}km · {order.cargo_weight}kg · ¥{order.rider_commission}
          </div>
          <button className="btn btn-sm" onClick={handleAutoAssign} disabled={loading}>
            🤖 智能派单
          </button>
        </div>

        <div className="form-group">
          <label>选择骑手（在线可接单）</label>
        </div>

        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {riders.length > 0 ? (
            riders.map(r => (
              <div key={r.id}
                className={`rider-card ${selectedRider?.id === r.id ? 'selected' : ''}`}
                onClick={() => setSelectedRider(r)}
              >
                <div className="rider-avatar">{r.name?.[0]}</div>
                <div className="flex-1">
                  <div style={{ fontWeight: '500' }}>
                    {r.name}
                    <span className={`badge ${r.online_status ? 'online' : 'offline'}`} style={{ marginLeft: '8px' }}>
                      {r.online_status ? '在线' : '离线'}
                    </span>
                  </div>
                  <div className="text-sm text-muted">
                    {r.vehicle_type === 'motorcycle' ? '🏍️' : '🚐'} {r.plate_number || '未录入车牌'} · 
                    评分 {r.rating} · 
                    订单 {r.order_count}/{r.max_orders}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state"><div className="icon">😔</div><p>暂无可用骑手</p></div>
          )}
        </div>

        <div className="flex mt-4" style={{ gap: '12px' }}>
          <button className="btn btn-secondary" onClick={onClose}>取消</button>
          <button className="btn btn-success" onClick={handleManualAssign} disabled={!selectedRider || loading}>
            {loading ? '派单中...' : '确认派单'}
          </button>
        </div>
      </div>
    </div>
  );
}
