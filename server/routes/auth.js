const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database');
const { generateToken, authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  if (user.status !== 'active') {
    return res.status(401).json({ error: '账号已被禁用' });
  }

  const validPassword = bcrypt.compareSync(password, user.password);
  if (!validPassword) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = generateToken(user);

  let profile = {
    id: user.id,
    username: user.username,
    role: user.role,
    name: user.name,
    phone: user.phone,
    avatar: user.avatar
  };

  if (user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(user.id);
    profile = { ...profile, ...rider };
  } else if (user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(user.id);
    profile = { ...profile, ...merchant };
  }

  res.json({ token, user: profile });
});

router.get('/profile', authenticate, (req, res) => {
  let profile = { ...req.user };

  if (req.user.role === 'rider') {
    const rider = db.prepare('SELECT * FROM riders WHERE user_id = ?').get(req.user.id);
    profile = { ...profile, ...rider };
  } else if (req.user.role === 'merchant') {
    const merchant = db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(req.user.id);
    profile = { ...profile, ...merchant };
  }

  res.json({ user: profile });
});

router.post('/change-password', authenticate, (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: '密码不能为空且新密码至少6位' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(oldPassword, user.password)) {
    return res.status(400).json({ error: '原密码错误' });
  }

  const hashedPassword = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashedPassword, req.user.id);

  res.json({ message: '密码修改成功' });
});

module.exports = router;
