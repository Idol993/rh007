import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import ReactECharts from 'echarts-for-react';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [trendData, setTrendData] = useState(null);
  const [topRiders, setTopRiders] = useState([]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async () => {
    try {
      const statsRes = await api.get('/admin/stats');
      setStats(statsRes.data.todayStats);

      const settlementRes = await api.get('/finance/settlement/daily');
      setTopRiders(settlementRes.data.details || []);
    } catch (err) { console.error(err); }
  };

  const orderTrendOption = {
    tooltip: { trigger: 'axis' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '24:00']
    },
    yAxis: { type: 'value' },
    series: [{
      name: '订单量',
      type: 'line',
      smooth: true,
      areaStyle: { opacity: 0.3 },
      itemStyle: { color: '#667eea' },
      data: [5, 2, 45, 128, 98, 76, 20]
    }, {
      name: '完成量',
      type: 'line',
      smooth: true,
      areaStyle: { opacity: 0.3 },
      itemStyle: { color: '#2ed573' },
      data: [5, 2, 40, 118, 90, 70, 18]
    }]
  };

  const vehiclePieOption = {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: [
        { value: 42, name: '摩托车', itemStyle: { color: '#667eea' } },
        { value: 23, name: '厢式货车', itemStyle: { color: '#ffa502' } }
      ]
    }]
  };

  return (
    <div>
      <div className="page-header">
        <h2>数据概览</h2>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="label">今日订单总数</div>
            <div className="value">{stats.totalOrders}</div>
            <div className="trend">↑ 12% 同比</div>
          </div>
          <div className="stat-card success">
            <div className="label">妥投率</div>
            <div className="value">{stats.successRate}%</div>
            <div className="trend">已完成 {stats.deliveredOrders}</div>
          </div>
          <div className="stat-card warning">
            <div className="label">平均配送时长</div>
            <div className="value">{stats.avgDeliveryTime} 分钟</div>
            <div className="trend">↓ 5% 同比</div>
          </div>
          <div className="stat-card danger">
            <div className="label">今日营收(元)</div>
            <div className="value">{stats.revenue?.toFixed(2) || '0.00'}</div>
          </div>
          <div className="stat-card primary">
            <div className="label">在线骑手</div>
            <div className="value">{stats.onlineRiders}/{stats.totalRiders}</div>
            <div className="trend">上线率 {stats.totalRiders ? ((stats.onlineRiders / stats.totalRiders) * 100).toFixed(0) : 0}%</div>
          </div>
          <div className="stat-card success">
            <div className="label">进行中订单</div>
            <div className="value">{stats.activeOrders}</div>
          </div>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>📈 今日订单趋势</h3>
          <ReactECharts option={orderTrendOption} style={{ height: '300px' }} />
        </div>
        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>🚚 车型占比</h3>
          <ReactECharts option={vehiclePieOption} style={{ height: '300px' }} />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: '16px' }}>🏆 骑手今日收入排行</h3>
        {topRiders.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>排名</th>
                <th>骑手</th>
                <th>车型</th>
                <th>完成订单</th>
                <th>总里程(km)</th>
                <th>总收入(元)</th>
              </tr>
            </thead>
            <tbody>
              {topRiders.slice(0, 10).map((r, i) => (
                <tr key={r.rider_id}>
                  <td style={{ fontWeight: 'bold', color: i < 3 ? '#ffa502' : '#333' }}>
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                  </td>
                  <td style={{ fontWeight: '500' }}>{r.rider_name}</td>
                  <td>{r.vehicle_type === 'motorcycle' ? '🏍️ 摩托车' : '🚐 厢式货车'}</td>
                  <td>{r.order_count} 单</td>
                  <td>{(r.total_distance || 0).toFixed(1)}</td>
                  <td style={{ color: '#2ed573', fontWeight: '500' }}>¥{r.total_amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <div className="icon">📊</div>
            <p>暂无今日数据</p>
          </div>
        )}
      </div>
    </div>
  );
}
