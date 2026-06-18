const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const path = require('path');

const db = require('./database');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const riderRoutes = require('./routes/riders');
const merchantRoutes = require('./routes/merchants');
const dispatchRoutes = require('./routes/dispatch');
const financeRoutes = require('./routes/finance');
const adminRoutes = require('./routes/admin');
const uploadRoutes = require('./routes/upload');
const { initSocket } = require('./socket');
const { startRiskMonitoring } = require('./services/riskMonitor');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/riders', riderRoutes);
app.use('/api/merchants', merchantRoutes);
app.use('/api/dispatch', dispatchRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

initSocket(io);
startRiskMonitoring(io);

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`服务器运行在端口 ${PORT}`);
});
