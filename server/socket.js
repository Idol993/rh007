const db = require('./database');

let ioInstance = null;

function initSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    console.log('客户端连接:', socket.id);

    socket.on('rider_update_location', (data) => {
      handleRiderLocationUpdate(data, socket);
    });

    socket.on('join_order', (orderId) => {
      socket.join(`order_${orderId}`);
    });

    socket.on('join_dispatcher', () => {
      socket.join('dispatchers');
    });

    socket.on('join_merchant', (merchantId) => {
      socket.join(`merchant_${merchantId}`);
    });

    socket.on('join_rider', (riderId) => {
      socket.join(`rider_${riderId}`);
    });

    socket.on('disconnect', () => {
      console.log('客户端断开:', socket.id);
    });
  });
}

function handleRiderLocationUpdate(data, socket) {
  const { riderId, lat, lng, speed, orderId } = data;

  db.prepare(`
    UPDATE riders SET current_lat = ?, current_lng = ? WHERE id = ?
  `).run(lat, lng, riderId);

  if (orderId) {
    db.prepare(`
      INSERT INTO order_tracking (order_id, rider_id, lat, lng, speed)
      VALUES (?, ?, ?, ?, ?)
    `).run(orderId, riderId, lat, lng, speed || 0);

    ioInstance.to(`order_${orderId}`).emit('order_tracking_update', {
      orderId,
      riderId,
      lat,
      lng,
      speed,
      timestamp: new Date().toISOString()
    });
  }

  ioInstance.to('dispatchers').emit('rider_location_update', {
    riderId,
    lat,
    lng,
    timestamp: new Date().toISOString()
  });
}

function notifyNewOrder(riderId, order) {
  if (ioInstance) {
    ioInstance.to(`rider_${riderId}`).emit('new_order', {
      order,
      timestamp: new Date().toISOString()
    });
  }
}

function notifyOrderStatusChange(orderId, status, extra = {}) {
  if (ioInstance) {
    ioInstance.to(`order_${orderId}`).emit('order_status_change', {
      orderId,
      status,
      ...extra,
      timestamp: new Date().toISOString()
    });

    const order = db.prepare('SELECT merchant_id FROM orders WHERE id = ?').get(orderId);
    if (order && order.merchant_id) {
      ioInstance.to(`merchant_${order.merchant_id}`).emit('merchant_order_update', {
        orderId,
        status,
        ...extra,
        timestamp: new Date().toISOString()
      });
    }

    ioInstance.to('dispatchers').emit('dispatch_order_update', {
      orderId,
      status,
      ...extra,
      timestamp: new Date().toISOString()
    });
  }
}

function notifyDashboardUpdate(stats) {
  if (ioInstance) {
    ioInstance.emit('dashboard_update', stats);
  }
}

function getIO() {
  return ioInstance;
}

module.exports = {
  initSocket,
  notifyNewOrder,
  notifyOrderStatusChange,
  notifyDashboardUpdate,
  getIO
};
