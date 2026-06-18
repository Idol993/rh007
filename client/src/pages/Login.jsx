import React, { useState } from 'react';
import api from '../utils/api.js';

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const demoAccounts = [
    { user: 'admin', pwd: '123456', role: '管理员' },
    { user: 'dispatcher', pwd: '123456', role: '调度员' },
    { user: 'merchant', pwd: '123456', role: '商户' },
    { user: 'rider1', pwd: '123456', role: '骑手' },
    { user: 'rider2', pwd: '123456', role: '骑手(厢货)' }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await api.post('/auth/login', { username, password });
      onLogin(res.data.user, res.data.token);
    } catch (err) {
      setError(err.response?.data?.error || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (u) => {
    setUsername(u.user);
    setPassword(u.pwd);
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h1>🚚 同城即时配送平台</h1>
        <p className="subtitle">即时配送 · 智能调度 · 安全可靠</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          {error && <div style={{ color: '#ff4757', marginBottom: '16px', fontSize: '14px' }}>{error}</div>}
          <button type="submit" className="btn" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div style={{ marginTop: '24px' }}>
          <p className="text-sm text-muted" style={{ marginBottom: '12px' }}>测试账号（点击快速填充）：</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {demoAccounts.map(u => (
              <button
                key={u.user}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo(u)}
                style={{ flex: '1', minWidth: '100px' }}
              >
                {u.role}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
