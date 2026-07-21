// lib/facebook.js — đọc đơn hàng qua Facebook Commerce (Graph API)
// Không cần OAuth callback: dùng System User Access Token tạo sẵn trong Meta Business Suite
// (loại token này không hết hạn, phù hợp cho việc chạy nền tự động).
const store = require('./store');

const GRAPH_BASE = process.env.FB_GRAPH_BASE || 'https://graph.facebook.com/v21.0';

function setConfig(pageId, accessToken) {
  store.set('facebook', { pageId, accessToken, obtained_at: Date.now() });
}

async function syncOrders(days) {
  const cfg = store.get('facebook');
  if (!cfg) throw new Error('Chưa cấu hình Facebook. Vào Cài đặt nhập Page ID và Access Token.');
  const updatedAfter = Math.floor(Date.now() / 1000) - days * 86400;

  const items = [];
  let url = `${GRAPH_BASE}/${cfg.pageId}/commerce_orders?fields=id,created,items{product_name,quantity,price_per_unit,retailer_id}&updated_after=${updatedAfter}&access_token=${cfg.accessToken}&limit=50`;

  while (url) {
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(`Facebook API lỗi: ${data.error.message}`);
    for (const o of (data.data || [])) {
      const dateStr = (o.created || new Date().toISOString()).slice(0, 10);
      const lineItems = (o.items && o.items.data) || [];
      for (const line of lineItems) {
        items.push({
          id: 'fb-' + o.id + '-' + (line.retailer_id || line.product_name),
          date: dateStr,
          product: line.product_name || 'Sản phẩm Facebook',
          category: 'Chưa phân loại',
          qty: Number(line.quantity || 1),
          price: Number((line.price_per_unit && line.price_per_unit.amount) || 0),
          cost: 0,
          source: 'api',
        });
      }
    }
    url = data.paging && data.paging.next ? data.paging.next : null;
  }
  return items;
}

function isConnected() { return !!store.get('facebook'); }

module.exports = { setConfig, syncOrders, isConnected };
