const { v4: uuidv4 } = require('uuid');

const PRICING_CONFIG = {
  motorcycle: {
    baseFee: 8,
    perKm: 2,
    perKg: 0.5,
    maxWeight: 20,
    maxVolume: 0.05,
    maxDistance: 15
  },
  van: {
    baseFee: 30,
    perKm: 5,
    perKg: 1,
    maxWeight: 500,
    maxVolume: 5,
    maxDistance: 50
  }
};

function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function matchVehicle(weight, volume, distance) {
  const moto = PRICING_CONFIG.motorcycle;
  const van = PRICING_CONFIG.van;

  if (weight <= moto.maxWeight && volume <= moto.maxVolume && distance <= moto.maxDistance) {
    return 'motorcycle';
  }
  if (weight <= van.maxWeight && volume <= van.maxVolume && distance <= van.maxDistance) {
    return 'van';
  }
  return null;
}

function calculateFreight(vehicleType, distance, weight) {
  const config = PRICING_CONFIG[vehicleType];
  if (!config) return null;

  const roundedDistance = Math.ceil(distance);
  const baseFee = config.baseFee;
  const distanceFee = roundedDistance > 3 ? (roundedDistance - 3) * config.perKm : 0;
  const weightFee = weight > 5 ? Math.ceil((weight - 5) / 5) * config.perKg : 0;

  const total = baseFee + distanceFee + weightFee;
  const commission = Math.round(total * 0.7 * 100) / 100;

  return {
    freightFee: Math.round(total * 100) / 100,
    riderCommission: commission,
    breakdown: {
      baseFee,
      distanceFee,
      weightFee
    }
  };
}

function generateOrderNo() {
  const now = new Date();
  const dateStr = now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0');
  const random = Math.floor(100000 + Math.random() * 900000);
  return `DC${dateStr}${random}`;
}

function generateVerificationCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

module.exports = {
  calculateDistance,
  matchVehicle,
  calculateFreight,
  generateOrderNo,
  generateVerificationCode,
  PRICING_CONFIG
};
