const Tesseract = require('tesseract.js');

async function recognizeWaybill(imagePath) {
  try {
    const result = await Tesseract.recognize(
      imagePath,
      'chi_sim+eng',
      {
        logger: m => console.log(m)
      }
    );

    const text = result.data.text;
    
    const patterns = {
      orderNo: text.match(/[DC]\w{10,}/)?.[0] || '',
      phone: text.match(/1[3-9]\d{9}/)?.[0] || '',
      address: text.match(/[\u4e00-\u9fa5]{2,}[路街道巷].*/)?.[0] || '',
      name: text.match(/收件人[:：\s]*([\u4e00-\u9fa5]{2,4})/)?.[1] || ''
    };

    return {
      rawText: text,
      extracted: patterns,
      confidence: result.data.confidence
    };
  } catch (error) {
    console.error('OCR识别失败:', error);
    return {
      rawText: '',
      extracted: { orderNo: '', phone: '', address: '', name: '' },
      confidence: 0,
      error: error.message
    };
  }
}

function verifyWaybill(ocrResult, orderData) {
  const { extracted } = ocrResult;
  let matched = 0;
  let total = 0;
  const details = {};

  if (orderData.order_no) {
    total++;
    const orderMatch = extracted.orderNo && 
      (extracted.orderNo.includes(orderData.order_no) || orderData.order_no.includes(extracted.orderNo));
    details.orderNo = orderMatch;
    if (orderMatch) matched++;
  }

  if (orderData.delivery_address && extracted.address) {
    total++;
    const addrMatch = extracted.address && orderData.delivery_address.includes(extracted.address.substring(0, 5));
    details.address = addrMatch;
    if (addrMatch) matched++;
  }

  return {
    matchRate: total > 0 ? matched / total : 0,
    matched,
    total,
    details,
    verified: matched >= Math.ceil(total * 0.6)
  };
}

module.exports = { recognizeWaybill, verifyWaybill };
