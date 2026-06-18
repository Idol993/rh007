import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import Login from './pages/Login.jsx';
import MerchantDashboard from './pages/merchant/Dashboard.jsx';
import MerchantOrders from './pages/merchant/Orders.jsx';
import MerchantCreateOrder from './pages/merchant/CreateOrder.jsx';
import RiderDashboard from './pages/rider/Dashboard.jsx';
import RiderOrders from './pages/rider/Orders.jsx';
import RiderEarnings from './pages/rider/Earnings.jsx';
import DispatcherDashboard from './pages/dispatcher/Dashboard.jsx';
import DispatcherOrders from './pages/dispatcher/Orders.jsx';
import DispatcherAlerts from './pages/dispatcher/Alerts.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminFinance from './pages/admin/Finance.jsx';
import AdminBigScreen from './pages/admin/BigScreen.jsx';
import OrderTracking from './pages/OrderTracking.jsx';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userData = localStorage.getItem('user');
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
    setLoading(false);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    navigate('/login');
  };

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={(u, t) => {
          localStorage.setItem('token', t);
          localStorage.setItem('user', JSON.stringify(u));
          setUser(u);
          navigate(getHomeRoute(u.role));
        }} />} />
        <Route path="/track/:orderId" element={<OrderTracking />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div className="layout">
      <Sidebar user={user} onLogout={handleLogout} />
      <div className="main">
        <Routes>
          <Route path="/" element={<Navigate to={getHomeRoute(user.role)} replace />} />
          {user.role === 'merchant' && (
            <>
              <Route path="/merchant" element={<MerchantDashboard />} />
              <Route path="/merchant/orders" element={<MerchantOrders />} />
              <Route path="/merchant/create" element={<MerchantCreateOrder />} />
            </>
          )}
          {user.role === 'rider' && (
            <>
              <Route path="/rider" element={<RiderDashboard />} />
              <Route path="/rider/orders" element={<RiderOrders />} />
              <Route path="/rider/earnings" element={<RiderEarnings />} />
            </>
          )}
          {user.role === 'dispatcher' && (
            <>
              <Route path="/dispatcher" element={<DispatcherDashboard />} />
              <Route path="/dispatcher/orders" element={<DispatcherOrders />} />
              <Route path="/dispatcher/alerts" element={<DispatcherAlerts />} />
            </>
          )}
          {user.role === 'admin' && (
            <>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/users" element={<AdminUsers />} />
              <Route path="/admin/finance" element={<AdminFinance />} />
              <Route path="/admin/bigscreen" element={<AdminBigScreen />} />
            </>
          )}
          <Route path="/track/:orderId" element={<OrderTracking />} />
          <Route path="*" element={<Navigate to={getHomeRoute(user.role)} replace />} />
        </Routes>
      </div>
    </div>
  );
}

function getHomeRoute(role) {
  const routes = {
    merchant: '/merchant',
    rider: '/rider',
    dispatcher: '/dispatcher',
    admin: '/admin'
  };
  return routes[role] || '/login';
}

function Sidebar({ user, onLogout }) {
  const location = useLocation();

  const menuItems = {
    merchant: [
      { path: '/merchant', label: '工作台', icon: '🏠' },
      { path: '/merchant/orders', label: '我的订单', icon: '📦' },
      { path: '/merchant/create', label: '创建订单', icon: '➕' }
    ],
    rider: [
      { path: '/rider', label: '工作台', icon: '🏠' },
      { path: '/rider/orders', label: '订单列表', icon: '📦' },
      { path: '/rider/earnings', label: '我的收入', icon: '💰' }
    ],
    dispatcher: [
      { path: '/dispatcher', label: '调度中心', icon: '🏠' },
      { path: '/dispatcher/orders', label: '订单管理', icon: '📦' },
      { path: '/dispatcher/alerts', label: '风控预警', icon: '⚠️' }
    ],
    admin: [
      { path: '/admin', label: '数据概览', icon: '🏠' },
      { path: '/admin/bigscreen', label: '运营大屏', icon: '📊' },
      { path: '/admin/users', label: '用户管理', icon: '👥' },
      { path: '/admin/finance', label: '财务管理', icon: '💰' }
    ]
  };

  const roleNames = {
    merchant: '商户',
    rider: '骑手',
    dispatcher: '调度员',
    admin: '管理员'
  };

  return (
    <aside className="sidebar">
      <div className="logo">🚚 同城配送平台</div>
      <div className="user-info">
        <div className="name">{user.name}</div>
        <div className="role">{roleNames[user.role]}</div>
      </div>
      <nav>
        {(menuItems[user.role] || []).map(item => (
          <Link
            key={item.path}
            to={item.path}
            className={location.pathname === item.path ? 'active' : ''}
          >
            {item.icon} {item.label}
          </Link>
        ))}
        <div className="nav-item" onClick={onLogout} style={{ marginTop: '20px' }}>
          🚪 退出登录
        </div>
      </nav>
    </aside>
  );
}

export default App;
