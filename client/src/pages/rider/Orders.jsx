import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import PickupModal from './PickupModal.jsx';
import DeliverModal from './DeliverModal.jsx';
import OrderDetailModal from '../OrderDetailModal.jsx';

export default function RiderOrders() {
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState('active');
  const [pickupOrder, setPickupOrder] = useState(null);
  const [deliverOrder, setDeliverOrder] = useState(null);
  const [detailOrder, setDetailOrder] = useState(null);

  useEffect(() => { loadOrders(); }, [activeTab]);

  const loadOrders = async () => {
    try {
      let status = '';
      if (activeTab === 'active') status = 'assigned';
      else if (activeTab === 'delivered') status = 'delivered';
      const res = await api.get('/orders', { params: { status, pageSize: 50 } });
      setOrders(res.data.orders);
    } catch (err) { console.error(err); }
  };

  const getStatusText = (s) => {
    const map = {
      assigned: '待取货', picked_up: '已取货', in_transit: '配送中',
      delivered: '已完成', exception: '异常', cancelled: '已取消'
    };
    return map[s] || s;
  };

  const getActionButton = (order) => {
    if (order.status === 'assigned') {
      return (
        <button className="btn btn-success btn-sm" onClick={() => setPickupOrder(order)}>
          📸 拍照取货
        </button>
      );
    }
    if (order.status === 'picked_up') {
      return (
        <button className="btn btn-sm" onClick={async () => {
          await api.post(`/orders/${order.id}/in-transit`);
          loadOrders();
          alert('已开始配送');
        }}>
          🚚 开始配送
        </button>
      );
    }
    if (order.status === 'in_transit') {
      return (
        <button className="btn btn-success btn-sm" onClick={() => setDeliverOrder(order)}>
          ✅ 确认签收
        </button>
      );
    }
    return null;
  };

  const activeOrders = orders.filter(o => ['assigned', 'picked_up', 'in_transit'].includes(o.status));
  const historyOrders = orders.filter(o => !['assigned', 'picked_up', 'in_transit'].includes(o.status));
  const displayOrders = activeTab === 'active' ? activeOrders : historyOrders;

  return (
    <div>
      <div className="page-header">
        <h2>订单列表</h2>
      </div>

      <div className="tabs">
        <div className={`tab ${activeTab === 'active' ? 'active' : ''}`} onClick={() => setActiveTab('active')}>
          进行中 ({activeOrders.length})
        </div>
        <div className={`tab ${activeTab === 'delivered' ? 'active' : ''}`} onClick={() => setActiveTab('delivered')}>
          历史订单
        </div>
      </div>

      <div className="card">
        {displayOrders.length > 0 ? (
          displayOrders.map(o => (
            <div key={o.id} className="rider-card">
              <div className="rider-avatar">{o.order_no.slice(-2)}</div>
              <div className="flex-1">
                <div style={{ fontWeight: '500' }}>{o.order_no}</div>
                <div className="text-sm text-muted">📤 {o.pickup_address}</div>
                <div className="text-sm text-muted">📍 {o.delivery_address}</div>
                <div className="text-sm mt-4">
                  重量: {o.cargo_weight}kg · 距离: {o.estimated_distance}km
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ marginBottom: '8px' }}>
                  <span className={`badge ${o.status}`}>{getStatusText(o.status)}</span>
                </div>
                <div style={{ fontWeight: 'bold', color: '#2ed573', marginBottom: '8px' }}>
                  ¥{o.rider_commission}
                </div>
                <div className="flex" style={{ gap: '6px' }}>
                  {getActionButton(o)}
                  <button className="btn btn-secondary btn-sm" onClick={() => setDetailOrder(o)}>
                    详情
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <div className="icon">📦</div>
            <p>{activeTab === 'active' ? '暂无进行中订单' : '暂无历史订单'}</p>
          </div>
        )}
      </div>

      {pickupOrder && (
        <PickupModal order={pickupOrder} onClose={() => { setPickupOrder(null); loadOrders(); }} />
      )}
      {deliverOrder && (
        <DeliverModal order={deliverOrder} onClose={() => { setDeliverOrder(null); loadOrders(); }} />
      )}
      {detailOrder && (
        <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} onRefresh={loadOrders} />
      )}
    </div>
  );
}
