import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import ReactECharts from 'echarts-for-react';

export default function AdminFinance() {
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [settlement, setSettlement] = useState(null);
  const [claims, setClaims] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [activeTab, setActiveTab] = useState('records');

  useEffect(() => {
    if (activeTab === 'records') loadRecords();
    if (activeTab === 'settlement') loadSettlement();
    if (activeTab === 'claims') loadClaims();
  }, [page, startDate, endDate, activeTab]);

  const loadRecords = async () => {
    try {
      const res = await api.get('/finance/records', { params: { startDate, endDate, page, pageSize } });
      setRecords(res.data.records);
      setSummary(res.data.summary);
    } catch (err) { console.error(err); }
  };

  const loadSettlement = async () => {
    try {
      const res = await api.get('/finance/settlement/daily', { params: { date: startDate } });
      setSettlement(res.data);
    } catch (err) { console.error(err); }
  };

  const loadClaims = async () => {
    try {
      const res = await api.get('/finance/claims', { params: { page, pageSize } });
      setClaims(res.data.claims);
    } catch (err) { console.error(err); }
  };

  const handleExport = () => {
    window.open(`/api/finance/export?startDate=${startDate}&endDate=${endDate}`, '_blank');
  };

  const handleClaimProcess = async (id, status) => {
    const amount = status === 'approved' ? prompt('请输入理赔金额：') : '0';
    if (status === 'approved' && (!amount || isNaN(amount))) return;
    try {
      await api.post(`/finance/claims/${id}/process`, { status, amount: parseFloat(amount) });
      loadClaims();
      alert('处理完成');
    } catch (err) {
      alert(err.response?.data?.error || '处理失败');
    }
  };

  const typeNames = { commission: '骑手提成', recharge: '商户充值', claim: '理赔赔付', refund: '退款' };

  const financeChartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['订单收入', '骑手支出'] },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: '订单收入', type: 'bar',
        itemStyle: { color: '#2ed573' },
        data: [3200, 3800, 4200, 3500, 4800, 5200, 3900]
      },
      {
        name: '骑手支出', type: 'bar',
        itemStyle: { color: '#667eea' },
        data: [2240, 2660, 2940, 2450, 3360, 3640, 2730]
      }
    ]
  };

  return (
    <div>
      <div className="page-header">
        <h2>财务管理</h2>
        <button className="btn btn-sm" onClick={handleExport}>📥 导出财务流水</button>
      </div>

      <div className="filter-bar">
        <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
        <span style={{ alignSelf: 'center' }}>至</span>
        <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
      </div>

      <div className="tabs">
        <div className={`tab ${activeTab === 'records' ? 'active' : ''}`} onClick={() => setActiveTab('records')}>财务流水</div>
        <div className={`tab ${activeTab === 'settlement' ? 'active' : ''}`} onClick={() => setActiveTab('settlement')}>骑手日结</div>
        <div className={`tab ${activeTab === 'claims' ? 'active' : ''}`} onClick={() => setActiveTab('claims')}>理赔管理</div>
      </div>

      {activeTab === 'records' && (
        <>
          {summary && (
            <div className="stats-grid">
              <div className="stat-card primary">
                <div className="label">交易笔数</div>
                <div className="value">{summary.total_count}</div>
              </div>
              <div className="stat-card success">
                <div className="label">商户充值(元)</div>
                <div className="value">{summary.total_recharge?.toFixed(2)}</div>
              </div>
              <div className="stat-card warning">
                <div className="label">骑手提成(元)</div>
                <div className="value">{summary.total_commission?.toFixed(2)}</div>
              </div>
              <div className="stat-card danger">
                <div className="label">总交易额(元)</div>
                <div className="value">{summary.total_amount?.toFixed(2)}</div>
              </div>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginBottom: '16px' }}>📊 周收支趋势</h3>
            <ReactECharts option={financeChartOption} style={{ height: '280px' }} />
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '16px' }}>流水明细</h3>
            <table>
              <thead>
                <tr>
                  <th>流水号</th>
                  <th>类型</th>
                  <th>订单号</th>
                  <th>骑手</th>
                  <th>商户</th>
                  <th>金额</th>
                  <th>描述</th>
                  <th>时间</th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id}>
                    <td>#{r.id}</td>
                    <td><span className="badge pending">{typeNames[r.type] || r.type}</span></td>
                    <td className="text-sm">{r.order_no || '-'}</td>
                    <td className="text-sm">{r.rider_name || '-'}</td>
                    <td className="text-sm">{r.merchant_name || '-'}</td>
                    <td style={{ color: r.type === 'recharge' ? '#2ed573' : '#ff4757', fontWeight: '500' }}>
                      {r.type === 'recharge' ? '+' : '-'}¥{r.amount.toFixed(2)}
                    </td>
                    <td className="text-sm text-muted">{r.description}</td>
                    <td className="text-sm text-muted">{new Date(r.created_at).toLocaleString('zh-CN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {activeTab === 'settlement' && settlement && (
        <>
          <div className="stats-grid">
            <div className="stat-card primary">
              <div className="label">结算日期</div>
              <div className="value" style={{ fontSize: '22px' }}>{settlement.date}</div>
            </div>
            <div className="stat-card success">
              <div className="label">结算骑手</div>
              <div className="value">{settlement.summary.totalRiders}</div>
            </div>
            <div className="stat-card warning">
              <div className="label">结算订单</div>
              <div className="value">{settlement.summary.totalOrders}</div>
            </div>
            <div className="stat-card danger">
              <div className="label">总提成(元)</div>
              <div className="value">{settlement.summary.totalAmount?.toFixed(2)}</div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '16px' }}>骑手结算明细</h3>
            {settlement.details.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>骑手</th>
                    <th>车型</th>
                    <th>订单数</th>
                    <th>总里程(km)</th>
                    <th>总重量(kg)</th>
                    <th>提成金额(元)</th>
                  </tr>
                </thead>
                <tbody>
                  {settlement.details.map(r => (
                    <tr key={r.rider_id}>
                      <td style={{ fontWeight: '500' }}>{r.rider_name}</td>
                      <td>{r.vehicle_type === 'motorcycle' ? '🏍️ 摩托车' : '🚐 厢式货车'}</td>
                      <td>{r.order_count}</td>
                      <td>{(r.total_distance || 0).toFixed(1)}</td>
                      <td>{(r.total_weight || 0).toFixed(1)}</td>
                      <td style={{ color: '#2ed573', fontWeight: 'bold' }}>¥{r.total_amount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty-state">
                <div className="icon">💰</div>
                <p>今日暂无结算</p>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'claims' && (
        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>理赔管理</h3>
          {claims.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th>理赔ID</th>
                  <th>订单号</th>
                  <th>商户</th>
                  <th>申请金额</th>
                  <th>原因</th>
                  <th>状态</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {claims.map(c => (
                  <tr key={c.id}>
                    <td>#{c.id}</td>
                    <td style={{ fontWeight: '500' }}>{c.order_no}</td>
                    <td>{c.merchant_name}</td>
                    <td style={{ color: '#ff4757' }}>¥{c.claim_amount.toFixed(2)}</td>
                    <td className="text-sm">{c.reason}</td>
                    <td>
                      <span className={`badge ${c.status === 'approved' ? 'delivered' : c.status === 'rejected' ? 'cancelled' : 'pending'}`}>
                        {c.status === 'pending' ? '待处理' : c.status === 'approved' ? '已赔付' : '已拒绝'}
                      </span>
                    </td>
                    <td className="text-sm text-muted">{new Date(c.created_at).toLocaleString('zh-CN')}</td>
                    <td>
                      {c.status === 'pending' && (
                        <>
                          <button className="btn btn-success btn-sm" onClick={() => handleClaimProcess(c.id, 'approved')}>赔付</button>
                          <button className="btn btn-danger btn-sm" style={{ marginLeft: '8px' }} onClick={() => handleClaimProcess(c.id, 'rejected')}>拒绝</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty-state">
              <div className="icon">📋</div>
              <p>暂无理赔申请</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
