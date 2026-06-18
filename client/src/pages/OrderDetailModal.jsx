import React from 'react';

export default function OrderDetailModal({ order, onClose, onRefresh }) {
  const getStatusText = (s) => {
    const map = {
      pending: '待分配', assigned: '已派单', picked_up: '已取货',
      in_transit: '配送中', delivered: '已完成', exception: '异常', cancelled: '已取消'
    };
    return map[s] || s;
  };

  const getStatusTimeline = () => {
    const steps = [
      { key: 'pending', label: '订单创建', done: true },
      { key: 'assigned', label: '骑手接单', done: ['assigned', 'picked_up', 'in_transit', 'delivered'].includes(order.status) },
      { key: 'picked_up', label: '骑手取货', done: ['picked_up', 'in_transit', 'delivered'].includes(order.status) },
      { key: 'in_transit', label: '配送中', done: ['in_transit', 'delivered'].includes(order.status) },
      { key: 'delivered', label: '已签收', done: order.status === 'delivered' }
    ];
    if (order.status === 'exception') {
      steps.push({ key: 'exception', label: '异常签收', done: true });
    }
    if (order.status === 'cancelled') {
      steps.push({ key: 'cancelled', label: '已取消', done: true });
    }
    return steps;
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
        <div className="flex justify-between items-center mb-4">
          <h3>订单详情 - {order.order_no}</h3>
          <span className={`badge ${order.status}`}>{getStatusText(order.status)}</span>
        </div>

        <div className="tracking-route-info mb-4">
          <div className="addr-from">
            <span className="addr-dot"></span>
            <div>
              <div style={{ fontWeight: '500' }}>{order.pickup_address}</div>
              {order.merchant_name && <div className="text-sm text-muted">{order.merchant_name}</div>}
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

        <div className="timeline mb-4">
          {getStatusTimeline().map((step, idx) => (
            <div key={idx} className="timeline-item">
              <div className="timeline-dot" style={{
                background: step.done ? '#2ed573' : step.key === order.status ? '#667eea' : '#cbd5e1'
              }}></div>
              <div className="timeline-content">
                <div className="status" style={{ color: step.done ? '#065f46' : '#94a3b8' }}>
                  {step.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid-2 mb-4" style={{ gap: '12px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="text-muted text-sm">货物重量</label>
            <div>{order.cargo_weight} kg</div>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="text-muted text-sm">货物体积</label>
            <div>{order.cargo_volume} m³</div>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="text-muted text-sm">预估距离</label>
            <div>{order.estimated_distance} km</div>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="text-muted text-sm">配送费用</label>
            <div style={{ color: '#2ed573', fontWeight: 'bold' }}>¥{order.freight_fee}</div>
          </div>
        </div>

        {order.rider_name && (
          <div className="card" style={{ background: '#f8fafc', padding: '12px', marginBottom: '16px' }}>
            <div className="flex items-center" style={{ gap: '12px' }}>
              <div className="rider-avatar">{order.rider_name?.[0]}</div>
              <div>
                <div style={{ fontWeight: '500' }}>{order.rider_name}</div>
                <div className="text-sm text-muted">
                  {order.rider_vehicle === 'motorcycle' ? '🏍️ 摩托车' : '🚐 厢式货车'} · {order.rider_phone}
                </div>
              </div>
            </div>
          </div>
        )}

        {order.cargo_desc && (
          <div className="form-group">
            <label className="text-muted text-sm">货物描述</label>
            <div>{order.cargo_desc}</div>
          </div>
        )}

        {order.ocr_result && (
          <div className="form-group">
            <label className="text-muted text-sm">OCR识别结果</label>
            <div className="text-sm">
              匹配率: {(JSON.parse(order.ocr_result).verification?.matchRate * 100 || 0).toFixed(0)}%
            </div>
          </div>
        )}

        <div className="flex mt-4" style={{ gap: '12px', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
