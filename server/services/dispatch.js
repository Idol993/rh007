const db = require('../database');
const { calculateDistance } = require('./pricing');

function findBestRider(newOrder) {
  const onlineRiders = db.prepare(`
    SELECT r.*, u.name as rider_name, u.phone
    FROM riders r
    JOIN users u ON r.user_id = u.id
    WHERE r.online_status = 1 
      AND r.order_count < r.max_orders
      AND r.vehicle_type = ?
      AND u.status = 'active'
  `).all(newOrder.vehicle_type);

  if (onlineRiders.length === 0) return null;

  const scoredRiders = onlineRiders.map(rider => {
    const distanceToPickup = calculateDistance(
      rider.current_lat, rider.current_lng,
      newOrder.pickup_lat, newOrder.pickup_lng
    );

    let detourScore = 0;
    const activeOrders = db.prepare(`
      SELECT * FROM orders 
      WHERE rider_id = ? AND status IN ('assigned', 'picked_up', 'in_transit')
      ORDER BY created_at
    `).all(rider.id);

    if (activeOrders.length > 0) {
      let totalDetour = 0;
      activeOrders.forEach(order => {
        const deliveryDistance = calculateDistance(
          newOrder.pickup_lat, newOrder.pickup_lng,
          order.delivery_lat, order.delivery_lng
        );
        const directDistance = calculateDistance(
          newOrder.pickup_lat, newOrder.pickup_lng,
          newOrder.delivery_lat, newOrder.delivery_lng
        );
        totalDetour += Math.abs(deliveryDistance - directDistance);
      });
      detourScore = totalDetour / activeOrders.length;
    }

    const orderLoadPenalty = rider.order_count * 0.5;
    const ratingBonus = (5 - rider.rating) * 2;
    
    const totalScore = distanceToPickup * 2 + detourScore + orderLoadPenalty + ratingBonus;

    return {
      rider,
      distanceToPickup,
      orderCount: rider.order_count,
      detourScore,
      score: totalScore
    };
  });

  scoredRiders.sort((a, b) => a.score - b.score);

  return scoredRiders.length > 0 ? scoredRiders[0].rider : null;
}

function planRoute(orders) {
  if (orders.length === 0) return [];

  const waypoints = [];
  orders.forEach(order => {
    waypoints.push({
      orderId: order.id,
      orderNo: order.order_no,
      type: 'pickup',
      address: order.pickup_address,
      lat: order.pickup_lat,
      lng: order.pickup_lng
    });
    waypoints.push({
      orderId: order.id,
      orderNo: order.order_no,
      type: 'delivery',
      address: order.delivery_address,
      lat: order.delivery_lat,
      lng: order.delivery_lng
    });
  });

  return waypoints;
}

function canMergeOrders(order1, order2, rider) {
  if (order1.vehicle_type !== order2.vehicle_type) return false;
  if (rider.order_count >= rider.max_orders - 1) return false;

  const pickupDist = calculateDistance(
    order1.pickup_lat, order1.pickup_lng,
    order2.pickup_lat, order2.pickup_lng
  );
  const deliveryDist = calculateDistance(
    order1.delivery_lat, order1.delivery_lng,
    order2.delivery_lat, order2.delivery_lng
  );

  return pickupDist <= 2 && deliveryDist <= 3;
}

module.exports = {
  findBestRider,
  planRoute,
  canMergeOrders
};
