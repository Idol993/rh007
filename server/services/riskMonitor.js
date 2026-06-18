const db = require('../database');
const { calculateDistance } = require('./pricing');

const MAX_DEVIATION = 0.5;
const MAX_STOP_TIME = 10;

let riderStopTimes = {};

function startRiskMonitoring(io) {
  setInterval(() => {
    checkRisks(io);
  }, 30000);
}

function checkRisks(io) {
  const inTransitOrders = db.prepare(`
    SELECT o.*, r.current_lat, r.current_lng
    FROM orders o
    JOIN riders r ON o.rider_id = r.id
    WHERE o.status IN ('in_transit', 'picked_up')
  `).all();

  inTransitOrders.forEach(order => {
    checkRouteDeviation(order, io);
    checkStopTimeout(order, io);
  });
}

function checkRouteDeviation(order, io) {
  if (!order.current_lat || !order.current_lng) return;

  const directDistance = calculateDistance(
    order.pickup_lat, order.pickup_lng,
    order.delivery_lat, order.delivery_lng
  );

  const actualToDelivery = calculateDistance(
    order.current_lat, order.current_lng,
    order.delivery_lat, order.delivery_lng
  );

  const pickupToActual = calculateDistance(
    order.pickup_lat, order.pickup_lng,
    order.current_lat, order.current_lng
  );

  const progress = pickupToActual / (directDistance || 1);
  const expectedPosition = Math.min(Math.max(progress, 0), 1);
  const expectedDistance = directDistance * (1 - expectedPosition);
  const deviation = Math.abs(actualToDelivery - expectedDistance);

  if (deviation > MAX_DEVIATION) {
    const existingAlert = db.prepare(`
      SELECT * FROM risk_alerts 
      WHERE order_id = ? AND alert_type = 'route_deviation' AND resolved = 0
    `).get(order.id);

    if (!existingAlert) {
      db.prepare(`
        INSERT INTO risk_alerts (order_id, rider_id, alert_type, alert_message, alert_level)
        VALUES (?, ?, 'route_deviation', ?, 'warning')
      `).run(order.id, order.rider_id, `订单${order.order_no}骑手偏离预定路线${deviation.toFixed(2)}公里`);

      io.emit('risk_alert', {
        type: 'route_deviation',
        orderId: order.id,
        orderNo: order.order_no,
        riderId: order.rider_id,
        deviation: deviation.toFixed(2),
        timestamp: new Date().toISOString()
      });
    }
  }
}

function checkStopTimeout(order, io) {
  const lastTracking = db.prepare(`
    SELECT * FROM order_tracking 
    WHERE order_id = ? 
    ORDER BY timestamp DESC 
    LIMIT 1
  `).get(order.id);

  if (!lastTracking) return;

  const key = `rider_${order.rider_id}_order_${order.id}`;

  if (!riderStopTimes[key]) {
    riderStopTimes[key] = {
      lat: lastTracking.lat,
      lng: lastTracking.lng,
      startTime: new Date(lastTracking.timestamp)
    };
    return;
  }

  const stopInfo = riderStopTimes[key];
  const positionChange = calculateDistance(
    stopInfo.lat, stopInfo.lng,
    lastTracking.lat, lastTracking.lng
  );

  if (positionChange < 0.05) {
    const stopDuration = (new Date() - stopInfo.startTime) / 60000;

    if (stopDuration > MAX_STOP_TIME) {
      const existingAlert = db.prepare(`
        SELECT * FROM risk_alerts 
        WHERE order_id = ? AND alert_type = 'stop_timeout' AND resolved = 0
      `).get(order.id);

      if (!existingAlert) {
        db.prepare(`
          INSERT INTO risk_alerts (order_id, rider_id, alert_type, alert_message, alert_level)
          VALUES (?, ?, 'stop_timeout', ?, 'high')
        `).run(order.id, order.rider_id, `订单${order.order_no}骑手停留超时${stopDuration.toFixed(0)}分钟`);

        io.emit('risk_alert', {
          type: 'stop_timeout',
          orderId: order.id,
          orderNo: order.order_no,
          riderId: order.rider_id,
          duration: stopDuration.toFixed(0),
          timestamp: new Date().toISOString()
        });
      }
    }
  } else {
    riderStopTimes[key] = {
      lat: lastTracking.lat,
      lng: lastTracking.lng,
      startTime: new Date()
    };
  }
}

module.exports = { startRiskMonitoring, checkRisks };
