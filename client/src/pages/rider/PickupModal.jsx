import React, { useState } from 'react';
import api from '../../utils/api.js';

export default function PickupModal({ order, onClose }) {
  const [photo, setPhoto] = useState(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setPhoto(file);
    const reader = new FileReader();
    reader.onload = (e) => setPhotoUrl(e.target.result);
    reader.readAsDataURL(file);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setPhotoUrl(res.data.url);
    } catch (err) {
      alert('上传失败');
    }
  };

  const handleSubmit = async () => {
    if (!photoUrl) {
      alert('请先上传面单照片');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post(`/orders/${order.id}/pickup`, { pickupPhoto: photoUrl });
      setOcrResult(res.data.ocrResult);
      alert(res.data.ocrResult?.verification?.verified
        ? '取货成功！OCR核对通过'
        : '取货成功！OCR核对有差异，请留意');
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '取货失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>📸 拍照取货 - {order.order_no}</h3>

        <div className="tracking-route-info mb-4">
          <div className="addr-from">
            <span className="addr-dot"></span>
            <span>{order.pickup_address}</span>
          </div>
          <div className="line-between"></div>
          <div className="addr-to">
            <span className="addr-dot to"></span>
            <span>{order.delivery_address}</span>
          </div>
        </div>

        <div className="form-group">
          <label>上传面单照片</label>
          <div className="photo-upload" onClick={() => document.getElementById('photo-input').click()}>
            {photoUrl ? (
              <img src={photoUrl} alt="面单" style={{ maxWidth: '100%', maxHeight: '200px' }} />
            ) : (
              <div>
                <div style={{ fontSize: '48px' }}>📷</div>
                <p className="text-muted mt-4">点击上传或拍摄面单照片</p>
                <p className="text-sm text-muted">系统将自动识别面单信息核对</p>
              </div>
            )}
          </div>
          <input
            id="photo-input"
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>

        <div className="flex mt-4" style={{ gap: '12px' }}>
          <button className="btn btn-secondary" onClick={onClose}>取消</button>
          <button className="btn btn-success" onClick={handleSubmit} disabled={loading || !photoUrl}>
            {loading ? '识别中...' : '确认取货'}
          </button>
        </div>
      </div>
    </div>
  );
}
