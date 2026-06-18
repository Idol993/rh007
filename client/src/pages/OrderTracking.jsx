import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import L from 'leaflet';
import api from '../utils/api.js';
import { io } from 'socket.io-client';

export default function OrderTracking() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState([]);
  const mapRef = useRef(null);
  const mapContainer = useRef(null);
  const markersRef = useRef({});

  useEffect(() => {
    loadOrder();
    const socket = io();
    socket.emit('join_order', orderId);
    socket.on('order_tracking_update', (data) => {
      setTracking(prev => [...prev, data]);
      updateRiderPosition(data.lat, data.lng);
    });
    socket.on('order_status_change', () => loadOrder());
    return () => socket.disconnect();
  }, [orderId]);

  useEffect(() => {
    if (order && mapContainer.current && !mapRef.current) {
      initMap();
    }
  }, [order]);

  const loadOrder = async () => {
    try {
      const res = await api.get(`/orders/${orderId}`);
      setOrder(res.data.order);
      setTracking(res.data.tracking);
    } catch (err) {
      console.error(err);
    }
  };

  const initMap = () => {
    if (!order) return;
    const center = [(order.pickup_lat + order.delivery_lat) / 2, (order.pickup_lng + order.delivery_lng) / 2];

    mapRef.current = L.map(mapContainer.current).setView(center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(mapRef.current);

    const pickupIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="background:#667eea;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;">起</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const deliveryIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="background:#2ed573;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;">终</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const riderIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="background:#ff4757;color:white;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;">🛵</div>',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });

    markersRef.current.pickup = L.marker([order.pickup_lat, order.pickup_lng], { icon: pickupIcon })
      .addTo(mapRef.current).bindPopup('取货点: ' + order.pickup_address);

    markersRef.current.delivery = L.marker([order.delivery_lat, order.delivery_lng], { icon: deliveryIcon })
      .addTo(mapRef.current).bindPopup('送达点: ' + order.delivery_address);

    const route = L.polyline([
      [order.pickup_lat, order.pickup_lng],
      [order.delivery_lat, order.delivery_lng]
    ], { color: '#667eea', weight: 4, opacity: 0.6, dashArray: '10,10' }).addTo(mapRef.current);

    if (tracking.length > 0) {
      const last = tracking[tracking.length - 1];
      markersRef.current.rider = L.marker([last.lat, last.lng], { icon: riderIcon })
        .addTo(mapRef.current).bindPopup('骑手位置');
    } else if (order.rider_lat) {
      markersRef.current.rider = L.marker([order.rider_lat, order.rider_lng], { icon: riderIcon })
        .addTo(mapRef.current).bindPopup('骑手位置');
    }

    mapRef.current.fitBounds(route.getBounds().pad(0.3));
  };

  const updateRiderPosition = (lat, lng) => {
    if (!mapRef.current) return;
    const riderIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="background:#ff4757;color:white;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;">🛵</div>',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });

    if (markersRef.current.rider) {
      markersRef.current.rider.setLatLng([lat, lng]);
    } else {
      markersRef.current.rider = L.marker([lat, lng], { icon: riderIcon })
        .addTo(mapRef.current).bindPopup('骑手位置');
    }
  };

  const getStatusText = (s) => {
    const map = {
      pending: '待分配', assigned: '已派单', picked_up: '已取货',
      in_transit: '配送中', delivered: '已完成', exception: '异常', cancelled: '已取消'
    };
    return map[s] || s;
  };

  if (!order) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>;
  }

  return (
    <div style={{ padding: '20px', background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <div className="card">
          <div className="flex justify-between items-center mb-4">
            <h2>订单配送跟踪</h2>
            <span className={`badge ${order.status}`}>{getStatusText(order.status)}</span>
          </div>
          <div style={{ fontSize: '14px', color: '#64748b' }}>
            订单号: {order.order_no}
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>📍 实时位置</h3>
          <div ref={mapContainer} className="map-container"></div>
        </div>

        <div className="card">
          <div className="tracking-route-info mb-4">
            <div className="addr-from">
              <span className="addr-dot"></span>
              <div>
                <div style={{ fontWeight: '500' }}>取货: {order.pickup_address}</div>
                {order.merchant_name && <div className="text-sm text-muted">{order.merchant_name}</div>}
              </div>
            </div>
            <div className="line-between"></div>
            <div className="addr-to">
              <span className="addr-dot to"></span>
              <div>
                <div style={{ fontWeight: '500' }}>送货: {order.delivery_address}</div>
              </div>
            </div>
          </div>

          {order.rider_name && (
            <div className="card" style={{ background: '#f8fafc', padding: '12px' }}>
              <div className="flex items-center" style={{ gap: '12px' }}>
                <div className="rider-avatar">{order.rider_name?.[0]}</div>
                <div className="flex-1">
                  <div style={{ fontWeight: '500' }}>{order.rider_name}</div>
                  <div className="text-sm text-muted">
                    {order.rider_vehicle === 'motorcycle' ? '🏍️ 摩托车' : '🚐 厢式货车'}
                  </div>
                </div>
                <a href={`tel:${order.rider_phone}`} className="btn btn-sm">📞 联系</a>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>配送进度</h3>
          <div className="timeline">
            {[
              { label: '订单已创建', done: true, time: order.created_at },
              { label: '骑手已接单', done: ['assigned', 'picked_up', 'in_transit', 'delivered'].includes(order.status) },
              { label: '骑手已取货', done: ['picked_up', 'in_transit', 'delivered'].includes(order.status) },
              { label: '正在配送中', done: ['in_transit', 'delivered'].includes(order.status) },
              { label: '已签收完成', done: order.status === 'delivered', time: order.signed_at }
            ].map((step, idx) => (
              <div key={idx} className="timeline-item">
                <div className="timeline-dot" style={{
                  background: step.done ? '#2ed573' : '#cbd5e1'
                }}></div>
                <div className="timeline-content">
                  <div className="status" style={{ color: step.done ? '#065f46' : '#94a3b8' }}>
                    {step.label}
                  </div>
                  {step.time && <div className="time">{new Date(step.time).toLocaleString('zh-CN')}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {order.status === 'in_transit' && (
          <div className="card" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
            <h3 style={{ marginBottom: '12px', color: 'white' }}>🔐 签收验证码</h3>
            <div style={{ fontSize: '36px', fontWeight: 'bold', letterSpacing: '8px' }}>
              {order.verification_code}
            </div>
            <p style={{ opacity: 0.9, marginTop: '8px' }}>请将此验证码告知骑手以完成签收</p>
          </div>
        )}
      </div>
    </div>
  );
}
