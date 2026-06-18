import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import OrderDetailModal from '../OrderDetailModal.jsx';

export default function MerchantOrders() {
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [status, setStatus] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => { loadOrders(); }, [page, status]);

  const loadOrders = async () => {
    try {
      const params = { page, pageSize };
      if (status) params.status = status;
      const res = await api.get('/orders', { params });
      setOrders(res.data.orders);
      setTotal(res.data.total);
    } catch (err) { console.error(err); }
  };

  const getStatusText = (s) => {
    const map = {
      pending: '待分配', assigned: '已派单', picked_up: '已取货',
      in_transit: '配送中', delivered: '已完成', exception: '异常', cancelled: '已取消'
    };
    return map[s] || s;
  };

  const statusOptions = [
    { value: '', label: '全部' },
    { value: 'pending', label: '待分配' },
    { value: 'assigned', label: '已派单' },
    { value: 'picked_up', label: '已取货' },
    { value: 'in_transit', label: '配送中' },
    { value: 'delivered', label: '已完成' },
    { value: 'exception', label: '异常' },
    { value: 'cancelled', label: '已取消' }
  ];

  const totalPages = Math.ceil(total / pageSize);

  const handleCancel = async (orderId) => {
    if (!confirm('确定要取消这个订单吗？')) return;
    try {
      await api.post(`/orders/${orderId}/cancel`);
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.error || '取消失败');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>订单列表</h2>
      </div>

      <div className="filter-bar">
        <select className="select" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      <div className="card">
        {orders.length > 0 ? (
          <>
            <table>
              <thead>
                <tr>
                  <th>订单号</th>
                  <th>取货地址</th>
                  <th>配送地址</th>
                  <th>骑手</th>
                  <th>费用</th>
                  <th>状态</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id}>
                    <td style={{ fontWeight: '500' }}>{o.order_no}</td>
                    <td className="text-sm text-muted">{o.pickup_address}</td>
                    <td className="text-sm text-muted">{o.delivery_address}</td>
                    <td className="text-sm">{o.rider_name || '-'}</td>
                    <td>¥{o.freight_fee}</td>
                    <td><span className={`badge ${o.status}`}>{getStatusText(o.status)}</span></td>
                    <td className="text-sm text-muted">{new Date(o.created_at).toLocaleString('zh-CN')}</td>
                    <td>
                      <button className="btn btn-secondary btn-sm" onClick={() => setSelectedOrder(o)}>
                        详情
                      </button>
                      {['pending', 'assigned'].includes(o.status) && (
                        <button className="btn btn-danger btn-sm" style={{ marginLeft: '8px' }}
                          onClick={() => handleCancel(o.id)}>
                          取消
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="pagination">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>上一页</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
                ))}
                <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>下一页</button>
              </div>
            )}
          </>
        ) : (
          <div className="empty-state">
            <div className="icon">📦</div>
            <p>暂无订单</p>
          </div>
        )}
      </div>

      {selectedOrder && (
        <OrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} onRefresh={loadOrders} />
      )}
    </div>
  );
}
