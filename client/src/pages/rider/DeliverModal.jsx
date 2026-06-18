import React, { useState } from 'react';
import api from '../../utils/api.js';

export default function DeliverModal({ order, onClose }) {
  const [mode, setMode] = useState('code');
  const [verifyCode, setVerifyCode] = useState('');
  const [isException, setIsException] = useState(false);
  const [exceptionType, setExceptionType] = useState('');
  const [exceptionPhotos, setExceptionPhotos] = useState([]);
  const [deliveryPhoto, setDeliveryPhoto] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCodeSubmit = async () => {
    if (verifyCode.length !== 6) {
      alert('请输入6位验证码');
      return;
    }
    setLoading(true);
    try {
      await api.post(`/orders/${order.id}/deliver`, {
        verificationCode: verifyCode,
        deliveryPhoto
      });
      alert('签收成功！');
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '验证码错误');
    } finally {
      setLoading(false);
    }
  };

  const handleFaceVerify = async () => {
    setLoading(true);
    try {
      await new Promise(r => setTimeout(r, 1500));
      await api.post(`/orders/${order.id}/deliver`, {
        faceVerified: true,
        deliveryPhoto
      });
      alert('人脸识别通过，签收成功！');
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '验证失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExceptionSubmit = async () => {
    if (!exceptionType) {
      alert('请选择异常类型');
      return;
    }
    if (exceptionPhotos.length === 0) {
      alert('请上传异常照片');
      return;
    }
    setLoading(true);
    try {
      await api.post(`/orders/${order.id}/deliver`, {
        isException: true,
        exceptionType,
        exceptionPhotos
      });
      alert('异常已上报，理赔流程已启动');
      onClose();
    } catch (err) {
      alert(err.response?.data?.error || '提交失败');
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files);
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await api.post('/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        if (isException) {
          setExceptionPhotos(prev => [...prev, res.data.url]);
        } else {
          setDeliveryPhoto(res.data.url);
        }
      } catch (err) {
        alert('上传失败');
      }
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>📦 确认签收 - {order.order_no}</h3>

        <div className="form-group">
          <label>
            <input type="checkbox" checked={isException} onChange={e => setIsException(e.target.checked)} />
            &nbsp; 异常签收（货物破损/丢失等）
          </label>
        </div>

        {isException ? (
          <>
            <div className="form-group">
              <label>异常类型</label>
              <select value={exceptionType} onChange={e => setExceptionType(e.target.value)}>
                <option value="">请选择</option>
                <option value="damaged">货物破损</option>
                <option value="lost">货物丢失</option>
                <option value="wrong_address">地址错误</option>
                <option value="rejected">客户拒收</option>
                <option value="other">其他</option>
              </select>
            </div>
            <div className="form-group">
              <label>上传异常照片</label>
              <div className="photo-upload" onClick={() => document.getElementById('exception-photo').click()}>
                <div style={{ fontSize: '36px' }}>📷</div>
                <p className="text-sm text-muted">点击上传异常照片</p>
              </div>
              <input
                id="exception-photo"
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={handlePhotoUpload}
              />
              {exceptionPhotos.length > 0 && (
                <div className="photo-preview">
                  {exceptionPhotos.map((p, i) => (
                    <img key={i} src={p} alt={`异常${i + 1}`} />
                  ))}
                </div>
              )}
            </div>
            <div className="flex mt-4" style={{ gap: '12px' }}>
              <button className="btn btn-secondary" onClick={onClose}>取消</button>
              <button className="btn btn-danger" onClick={handleExceptionSubmit} disabled={loading}>
                {loading ? '提交中...' : '提交异常'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="tabs" style={{ marginBottom: '16px' }}>
              <div
                className={`tab ${mode === 'code' ? 'active' : ''}`}
                onClick={() => setMode('code')}
              >验证码签收</div>
              <div
                className={`tab ${mode === 'face' ? 'active' : ''}`}
                onClick={() => setMode('face')}
              >人脸识别</div>
            </div>

            {mode === 'code' ? (
              <>
                <p className="text-muted text-sm mb-4">请向客户索取收货验证码</p>
                <div className="verification-box">
                  {[0, 1, 2, 3, 4, 5].map(i => (
                    <input
                      key={i}
                      type="text"
                      maxLength={1}
                      value={verifyCode[i] || ''}
                      onChange={e => {
                        const val = e.target.value.replace(/\D/g, '');
                        if (val) {
                          const newCode = verifyCode.split('');
                          newCode[i] = val;
                          setVerifyCode(newCode.join(''));
                          if (i < 5 && val) {
                            document.querySelector(`.verification-box input:nth-child(${i + 2})`)?.focus();
                          }
                        }
                      }}
                    />
                  ))}
                </div>
                <div className="form-group">
                  <label>上传签收凭证（可选）</label>
                  <div className="photo-upload" onClick={() => document.getElementById('delivery-photo').click()}>
                    {deliveryPhoto ? (
                      <img src={deliveryPhoto} alt="凭证" style={{ maxWidth: '100%', maxHeight: '150px' }} />
                    ) : (
                      <div>
                        <div style={{ fontSize: '36px' }}>📷</div>
                        <p className="text-sm text-muted">点击上传</p>
                      </div>
                    )}
                  </div>
                  <input id="delivery-photo" type="file" accept="image/*" style={{ display: 'none' }}
                    onChange={handlePhotoUpload} />
                </div>
                <div className="flex mt-4" style={{ gap: '12px' }}>
                  <button className="btn btn-secondary" onClick={onClose}>取消</button>
                  <button className="btn btn-success" onClick={handleCodeSubmit} disabled={loading}>
                    {loading ? '验证中...' : '确认签收'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-muted text-sm mb-4">请让客户对准摄像头进行人脸识别</p>
                <div style={{
                  width: '100%', height: '250px',
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  fontSize: '60px',
                  marginBottom: '16px'
                }}>
                  {loading ? '⏳ 识别中...' : '👤'}
                </div>
                <div className="flex mt-4" style={{ gap: '12px' }}>
                  <button className="btn btn-secondary" onClick={onClose}>取消</button>
                  <button className="btn btn-success" onClick={handleFaceVerify} disabled={loading}>
                    {loading ? '识别中...' : '开始识别'}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
