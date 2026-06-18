import React, { useState, useEffect } from 'react';
import api from '../../utils/api.js';
import { useNavigate } from 'react-router-dom';

export default function MerchantCreateOrder() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    pickupAddress: '北京市朝阳区建国路88号',
    pickupLat: 39.9087,
    pickupLng: 116.4476,
    deliveryAddress: '',
    deliveryLat: 39.9200,
    deliveryLng: 116.4600,
    cargoWeight: 2,
    cargoVolume: 0.01,
    cargoDesc: ''
  });
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const generateRandomCoords = (baseLat, baseLng) => {
    return {
      lat: baseLat + (Math.random() - 0.5) * 0.05,
      lng: baseLng + (Math.random() - 0.5) * 0.05
    };
  };

  useEffect(() => {
    if (form.deliveryAddress && form.cargoWeight && form.cargoVolume) {
      handleQuote();
    }
  }, [form.deliveryAddress, form.cargoWeight, form.cargoVolume]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(f => {
      const newForm = { ...f, [name]: value };
      if (name === 'deliveryAddress' && value) {
        const coords = generateRandomCoords(form.pickupLat, form.pickupLng);
        newForm.deliveryLat = coords.lat;
        newForm.deliveryLng = coords.lng;
      }
      return newForm;
    });
  };

  const handleQuote = async () => {
    if (!form.deliveryAddress || !form.cargoWeight || !form.cargoVolume) return;
    setLoading(true);
    try {
      const res = await api.post('/orders/quote', {
        pickupLat: form.pickupLat,
        pickupLng: form.pickupLng,
        deliveryLat: form.deliveryLat,
        deliveryLng: form.deliveryLng,
        weight: form.cargoWeight,
        volume: form.cargoVolume
      });
      setQuote(res.data);
    } catch (err) {
      setQuote(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.deliveryAddress || !form.cargoWeight || !form.cargoVolume) {
      alert('请填写完整信息');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/orders', form);
      alert(`订单创建成功！\n订单号：${res.data.order.order_no}`);
      navigate('/merchant/orders');
    } catch (err) {
      alert(err.response?.data?.error || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>创建配送订单</h2>
      </div>

      <div className="grid-2">
        <div className="card">
          <form className="order-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>📤 取货地址</label>
              <input
                type="text"
                name="pickupAddress"
                value={form.pickupAddress}
                onChange={handleChange}
                placeholder="请输入取货地址"
                required
              />
            </div>

            <div className="form-group">
              <label>📍 送货地址</label>
              <input
                type="text"
                name="deliveryAddress"
                value={form.deliveryAddress}
                onChange={handleChange}
                placeholder="请输入送货地址"
                required
              />
            </div>

            <div className="grid-2" style={{ gap: '12px' }}>
              <div className="form-group">
                <label>⚖️ 货物重量 (kg)</label>
                <input
                  type="number"
                  name="cargoWeight"
                  min="0.1"
                  step="0.1"
                  value={form.cargoWeight}
                  onChange={handleChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>📦 货物体积 (m³)</label>
                <input
                  type="number"
                  name="cargoVolume"
                  min="0.001"
                  step="0.001"
                  value={form.cargoVolume}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>📝 货物描述 (选填)</label>
              <textarea
                name="cargoDesc"
                value={form.cargoDesc}
                onChange={handleChange}
                rows="3"
                placeholder="请简单描述货物内容"
              />
            </div>

            <button type="submit" className="btn" disabled={submitting || !quote}>
              {submitting ? '提交中...' : '确认下单'}
            </button>
          </form>
        </div>

        <div>
          <div className="card">
            <h3 style={{ marginBottom: '16px' }}>费用预估</h3>
            {loading ? (
              <p className="text-muted">正在计算...</p>
            ) : quote ? (
              <div>
                <div className="quote-preview">
                  <div className="text-sm" style={{ opacity: 0.9 }}>预估运费</div>
                  <div className="price">¥{quote.freightFee}</div>
                  <div className="text-sm" style={{ marginTop: '8px', opacity: 0.9 }}>
                    配送距离约 {quote.distance} 公里 · 预计 {quote.estimatedDuration} 分钟
                  </div>
                </div>
                <div style={{ marginTop: '20px' }}>
                  <div className="flex justify-between mb-2">
                    <span className="text-muted">推荐车型</span>
                    <span style={{ fontWeight: '500' }}>
                      {quote.vehicleName}
                      {quote.vehicleType === 'motorcycle' ? ' 🏍️' : ' 🚐'}
                    </span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span className="text-muted">基础费用</span>
                    <span>¥{quote.breakdown.baseFee}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span className="text-muted">里程费用</span>
                    <span>¥{quote.breakdown.distanceFee}</span>
                  </div>
                  <div className="flex justify-between mb-2">
                    <span className="text-muted">重量费用</span>
                    <span>¥{quote.breakdown.weightFee}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-muted">请填写配送信息以查看预估费用</p>
            )}
          </div>

          <div className="card">
            <h4 style={{ marginBottom: '12px' }}>📋 配送说明</h4>
            <ul className="text-sm text-muted" style={{ paddingLeft: '20px', lineHeight: '1.8' }}>
              <li>摩托车可配送20kg以内、0.05m³以内货物</li>
              <li>厢式货车可配送500kg以内、5m³以内货物</li>
              <li>取货后预计15-60分钟送达</li>
              <li>签收时需提供验证码或人脸识别</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
