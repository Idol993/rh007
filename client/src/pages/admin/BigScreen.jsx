import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import ReactECharts from 'echarts-for-react';
import api from '../../utils/api.js';
import { io } from 'socket.io-client';

export default function AdminBigScreen() {
  const [stats, setStats] = useState(null);
  const [heatmapData, setHeatmapData] = useState({ deliveryPoints: [], pickupPoints: [], activeRiders: [] });
  const [topRiders, setTopRiders] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const mapRef = useRef(null);
  const mapContainer = useRef(null);
  const heatLayerRef = useRef(null);
  const markersRef = useRef({});

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 10000);
    const socket = io();
    socket.emit('join_dispatcher');
    socket.on('dashboard_update', () => loadData());
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (mapContainer.current && !mapRef.current) {
      initMap();
    }
  }, []);

  useEffect(() => {
    if (mapRef.current && heatmapData.deliveryPoints.length > 0) {
      updateHeatmap();
    }
  }, [heatmapData]);

  const loadData = async () => {
    try {
      const [statsRes, heatmapRes, ordersRes, settlementRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/heatmap'),
        api.get('/orders?pageSize=8'),
        api.get('/finance/settlement/daily')
      ]);
      setStats(statsRes.data.todayStats);
      setHeatmapData(heatmapRes.data);
      setRecentOrders(ordersRes.data.orders);
      setTopRiders(settlementRes.data.details?.slice(0, 6) || []);
    } catch (err) { console.error(err); }
  };

  const initMap = () => {
    mapRef.current = L.map(mapContainer.current, {
      zoomControl: false,
      attributionControl: false
    }).setView([39.9087, 116.4476], 12);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19
    }).addTo(mapRef.current);
  };

  const updateHeatmap = () => {
    Object.values(markersRef.current).forEach(m => mapRef.current.removeLayer(m));
    markersRef.current = {};

    heatmapData.deliveryPoints.forEach(p => {
      const intensity = Math.min(p.count / 5, 1);
      const circle = L.circleMarker([p.lat, p.lng], {
        radius: 8 + p.count * 2,
        fillColor: '#2ed573',
        color: '#2ed573',
        weight: 0,
        fillOpacity: 0.3 + intensity * 0.4
      }).addTo(mapRef.current);
      markersRef.current[`d_${p.lat}_${p.lng}`] = circle;
    });

    heatmapData.pickupPoints.forEach(p => {
      const circle = L.circleMarker([p.lat, p.lng], {
        radius: 6 + p.count * 2,
        fillColor: '#ffa502',
        color: '#ffa502',
        weight: 0,
        fillOpacity: 0.5
      }).addTo(mapRef.current);
      markersRef.current[`p_${p.lat}_${p.lng}`] = circle;
    });

    heatmapData.activeRiders.forEach(rider => {
      if (!rider.lat || !rider.lng) return;
      const icon = L.divIcon({
        className: '',
        html: `<div style="
          width: 24px; height: 24px; border-radius: 50%;
          background: radial-gradient(circle, #ff4757 0%, #ff4757 40%, transparent 70%);
          animation: pulse 2s infinite;
          display: flex; align-items: center; justify-content: center;
        ">
          <div style="
            width: 10px; height: 10px; border-radius: 50%; background: #ff4757;
            border: 2px solid white;
          "></div>
        </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });
      const marker = L.marker([rider.lat, rider.lng], { icon })
        .addTo(mapRef.current)
        .bindPopup(`<b>${rider.name}</b><br>${rider.vehicle_type === 'motorcycle' ? '🛵' : '🚐'} ${rider.order_count}单`);
      markersRef.current[`r_${rider.id}`] = marker;
    });
  };

  const getStatusText = (s) => ({
    pending: '待分配', assigned: '已派单', picked_up: '已取货',
    in_transit: '配送中', delivered: '已完成', exception: '异常', cancelled: '已取消'
  }[s] || s);

  const orderTrendOption = {
    grid: { top: 10, right: 10, bottom: 20, left: 30 },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i}:00`),
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af', fontSize: 10 }
    },
    yAxis: {
      type: 'value',
      axisLine: { lineStyle: { color: '#374151' } },
      splitLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af', fontSize: 10 }
    },
    series: [{
      type: 'line',
      smooth: true,
      data: [2, 1, 0, 0, 0, 1, 5, 18, 32, 28, 25, 38, 45, 32, 28, 35, 42, 38, 32, 28, 18, 12, 8, 3],
      lineStyle: { color: '#667eea', width: 2 },
      areaStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(102, 126, 234, 0.5)' },
            { offset: 1, color: 'rgba(102, 126, 234, 0.05)' }
          ]
        }
      },
      symbol: 'none'
    }]
  };

  const vehiclePieOption = {
    tooltip: { trigger: 'item' },
    legend: {
      bottom: 0, textStyle: { color: '#9ca3af', fontSize: 11 }
    },
    series: [{
      type: 'pie',
      radius: ['45%', '65%'],
      center: ['50%', '45%'],
      label: { color: '#9ca3af', fontSize: 10 },
      labelLine: { lineStyle: { color: '#374151' } },
      data: [
        { value: heatmapData.activeRiders.filter(r => r.vehicle_type === 'motorcycle').length || 1, name: '摩托车', itemStyle: { color: '#667eea' } },
        { value: heatmapData.activeRiders.filter(r => r.vehicle_type === 'van').length || 1, name: '厢式货车', itemStyle: { color: '#ffa502' } }
      ]
    }]
  };

  const successRateGauge = {
    series: [{
      type: 'gauge',
      startAngle: 200,
      endAngle: -20,
      min: 0, max: 100,
      radius: '85%',
      progress: { show: true, width: 18, itemStyle: { color: '#2ed573' } },
      pointer: { show: false },
      axisLine: { lineStyle: { width: 18, color: [[1, '#374151']] } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { show: false },
      anchor: { show: false },
      title: { show: false },
      detail: {
        valueAnimation: true,
        fontSize: 32,
        fontWeight: 'bold',
        color: '#2ed573',
        offsetCenter: [0, '0%'],
        formatter: '{value}%'
      },
      data: [{ value: stats?.successRate || 95 }]
    }]
  };

  const avgTimeGauge = {
    ...successRateGauge,
    series: [{
      ...successRateGauge.series[0],
      min: 0, max: 60,
      progress: { show: true, width: 18, itemStyle: { color: '#ffa502' } },
      axisLine: { lineStyle: { width: 18, color: [[1, '#374151']] } },
      detail: {
        ...successRateGauge.series[0].detail,
        color: '#ffa502',
        formatter: '{value}分钟'
      },
      data: [{ value: stats?.avgDeliveryTime || 32 }]
    }]
  };

  const bigScreenStyle = {
    background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    color: '#f1f5f9',
    minHeight: '100vh',
    padding: '20px'
  };

  return (
    <div style={bigScreenStyle}>
      <style>{`
        @keyframes pulse {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.3); opacity: 0.7; }
          100% { transform: scale(1); opacity: 1; }
        }
        .panel {
          background: rgba(30, 41, 59, 0.6);
          border: 1px solid rgba(102, 126, 234, 0.2);
          border-radius: 8px;
          padding: 16px;
          backdrop-filter: blur(10px);
        }
        .panel-title {
          font-size: 14px;
          font-weight: 600;
          color: #94a3b8;
          margin-bottom: 12px;
          padding-bottom: 8px;
          border-bottom: 1px solid rgba(102, 126, 234, 0.2);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .stat-value {
          font-size: 28px;
          font-weight: bold;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .big-header {
          text-align: center;
          padding: 10px 0 20px;
          font-size: 28px;
          font-weight: bold;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          letter-spacing: 8px;
        }
        .rider-row {
          display: flex;
          align-items: center;
          padding: 8px 0;
          border-bottom: 1px solid rgba(148, 163, 184, 0.1);
        }
        .rider-rank {
          width: 24px;
          height: 24px;
          border-radius: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 12px;
          margin-right: 12px;
        }
      `}</style>

      <div className="big-header">
        🚚 同城即时配送 · 运营指挥大屏
      </div>

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '16px', marginBottom: '20px' }}>
          {[
            { label: '今日订单', value: stats.totalOrders, icon: '📦' },
            { label: '已完成', value: stats.deliveredOrders, icon: '✅' },
            { label: '配送中', value: stats.activeOrders, icon: '🚚' },
            { label: '在线骑手', value: `${stats.onlineRiders}/${stats.totalRiders}`, icon: '🛵' },
            { label: '今日营收', value: `¥${(stats.revenue || 0).toFixed(0)}`, icon: '💰' },
            { label: '待分配', value: stats.totalOrders - stats.deliveredOrders - stats.activeOrders, icon: '⏳' }
          ].map((s, i) => (
            <div key={i} className="panel" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '20px', marginBottom: '4px' }}>{s.icon}</div>
              <div className="stat-value">{s.value}</div>
              <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 300px', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="panel">
            <div className="panel-title">📊 妥投率</div>
            <ReactECharts option={successRateGauge} style={{ height: '150px' }} />
          </div>
          <div className="panel">
            <div className="panel-title">⏱️ 平均配送时长</div>
            <ReactECharts option={avgTimeGauge} style={{ height: '150px' }} />
          </div>
          <div className="panel" style={{ flex: 1 }}>
            <div className="panel-title">🏆 骑手排行榜</div>
            {topRiders.length > 0 ? topRiders.map((r, i) => (
              <div key={r.rider_id} className="rider-row">
                <div className="rider-rank" style={{
                  background: i === 0 ? '#fbbf24' : i === 1 ? '#9ca3af' : i === 2 ? '#d97706' : '#374151',
                  color: i < 3 ? 'white' : '#9ca3af'
                }}>{i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px' }}>{r.rider_name}</div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {r.order_count}单 · {r.total_distance?.toFixed(0)}km
                  </div>
                </div>
                <div style={{ color: '#2ed573', fontWeight: 'bold', fontSize: '14px' }}>
                  ¥{r.total_amount?.toFixed(0)}
                </div>
              </div>
            )) : (
              <div style={{ color: '#64748b', textAlign: 'center', padding: '20px' }}>暂无数据</div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-title">🗺️ 实时订单热力图 & 骑手位置</div>
          <div ref={mapContainer} style={{ height: 'calc(100vh - 280px)', borderRadius: '6px', overflow: 'hidden' }}></div>
          <div style={{ display: 'flex', gap: '20px', marginTop: '12px', fontSize: '12px', color: '#94a3b8' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#ffa502', opacity: 0.6 }}></span>
              取货热点
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#2ed573', opacity: 0.6 }}></span>
              送达热点
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#ff4757' }}></span>
              在线骑手
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="panel">
            <div className="panel-title">📈 24小时订单趋势</div>
            <ReactECharts option={orderTrendOption} style={{ height: '180px' }} />
          </div>
          <div className="panel">
            <div className="panel-title">🚚 车型分布</div>
            <ReactECharts option={vehiclePieOption} style={{ height: '180px' }} />
          </div>
          <div className="panel" style={{ flex: 1 }}>
            <div className="panel-title">📋 最新订单</div>
            {recentOrders.map(o => (
              <div key={o.id} style={{
                padding: '8px 0',
                borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
                fontSize: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: '500' }}>{o.order_no}</span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '10px',
                    background: o.status === 'delivered' ? 'rgba(46, 213, 115, 0.2)' :
                      o.status === 'in_transit' ? 'rgba(207, 250, 254, 0.2)' :
                      'rgba(253, 224, 71, 0.2)',
                    color: o.status === 'delivered' ? '#2ed573' :
                      o.status === 'in_transit' ? '#cffafe' : '#fde047'
                  }}>{getStatusText(o.status)}</span>
                </div>
                <div style={{ color: '#64748b', marginTop: '4px', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  → {o.delivery_address}
                </div>
                <div style={{ color: '#64748b', marginTop: '2px', fontSize: '11px' }}>
                  ¥{o.freight_fee} · {new Date(o.created_at).toLocaleTimeString('zh-CN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
