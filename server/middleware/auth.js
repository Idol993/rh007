const jwt = require('jsonwebtoken');
const db = require('../database');

const SECRET_KEY = 'delivery-platform-secret-key-2024';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    SECRET_KEY,
    { expiresIn: '7d' }
  );
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未授权访问' });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, SECRET_KEY);
    const user = db.prepare('SELECT id, username, role, name, phone, status FROM users WHERE id = ?').get(decoded.id);
    
    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: '用户不存在或已禁用' });
    }
    
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token无效或已过期' });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足' });
    }
    next();
  };
}

module.exports = { generateToken, authenticate, requireRoles, SECRET_KEY };
