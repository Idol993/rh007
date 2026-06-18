import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [role, setRole] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [form, setForm] = useState({ username: '', password: '', role: 'rider', name: '', phone: '' });

  useEffect(() => { loadUsers(); }, [page, role]);

  const loadUsers = async () => {
    try {
      const params = { page, pageSize };
      if (role) params.role = role;
      const res = await api.get('/admin/users', { params });
      setUsers(res.data.users);
      setTotal(res.data.total);
    } catch (err) { console.error(err); }
  };

  const roleNames = { admin: '管理员', dispatcher: '调度员', merchant: '商户', rider: '骑手' };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editUser) {
        await api.put(`/admin/users/${editUser.id}`, { name: form.name, phone: form.phone, role: form.role, status: form.status });
      } else {
        await api.post('/admin/users', form);
      }
      setShowModal(false);
      setForm({ username: '', password: '', role: 'rider', name: '', phone: '' });
      setEditUser(null);
      loadUsers();
    } catch (err) {
      alert(err.response?.data?.error || '操作失败');
    }
  };

  const handleResetPassword = async (userId) => {
    const newPwd = prompt('请输入新密码（至少6位）:');
    if (!newPwd || newPwd.length < 6) return;
    try {
      await api.post(`/admin/users/${userId}/reset-password`, { password: newPwd });
      alert('密码重置成功');
    } catch (err) {
      alert(err.response?.data?.error || '操作失败');
    }
  };

  const handleEdit = (user) => {
    setEditUser(user);
    setForm({ ...user });
    setShowModal(true);
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <div className="page-header">
        <h2>用户管理</h2>
        <button className="btn btn-sm" onClick={() => { setEditUser(null); setForm({ username: '', password: '', role: 'rider', name: '', phone: '' }); setShowModal(true); }}>
          ➕ 新增用户
        </button>
      </div>

      <div className="filter-bar">
        <select className="select" value={role} onChange={e => { setRole(e.target.value); setPage(1); }}>
          <option value="">全部角色</option>
          <option value="admin">管理员</option>
          <option value="dispatcher">调度员</option>
          <option value="merchant">商户</option>
          <option value="rider">骑手</option>
        </select>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>用户名</th>
              <th>姓名</th>
              <th>手机</th>
              <th>角色</th>
              <th>状态</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td style={{ fontWeight: '500' }}>{u.username}</td>
                <td>{u.name || '-'}</td>
                <td>{u.phone || '-'}</td>
                <td><span className="badge pending">{roleNames[u.role]}</span></td>
                <td><span className={`badge ${u.status === 'active' ? 'online' : 'offline'}`}>
                  {u.status === 'active' ? '正常' : '禁用'}
                </span></td>
                <td className="text-sm text-muted">{new Date(u.created_at).toLocaleString('zh-CN')}</td>
                <td>
                  <button className="btn btn-secondary btn-sm" onClick={() => handleEdit(u)}>编辑</button>
                  <button className="btn btn-sm" style={{ marginLeft: '8px' }} onClick={() => handleResetPassword(u.id)}>
                    重置密码
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="pagination">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>上一页</button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(p => (
              <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
            ))}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>下一页</button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>{editUser ? '编辑用户' : '新增用户'}</h3>
            <form onSubmit={handleSubmit}>
              {!editUser && (
                <>
                  <div className="form-group">
                    <label>用户名</label>
                    <input required value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label>初始密码</label>
                    <input type="password" required value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                  </div>
                </>
              )}
              <div className="form-group">
                <label>姓名</label>
                <input value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>手机号</label>
                <input value={form.phone || ''} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>角色</label>
                <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                  <option value="rider">骑手</option>
                  <option value="merchant">商户</option>
                  <option value="dispatcher">调度员</option>
                  <option value="admin">管理员</option>
                </select>
              </div>
              {editUser && (
                <div className="form-group">
                  <label>状态</label>
                  <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                    <option value="active">正常</option>
                    <option value="disabled">禁用</option>
                  </select>
                </div>
              )}
              <div className="flex mt-4" style={{ gap: '12px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>取消</button>
                <button type="submit" className="btn">{editUser ? '保存' : '创建'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
