// lib/shopee.js — OAuth + gọi API Shopee Open Platform v2
const crypto = require('crypto');
const store = require('./store');

const PARTNER_ID = process.env.SHOPEE_PARTNER_ID;
const PARTNER_KEY = process.env.SHOPEE_PARTNER_KEY;
const REDIRECT_URI = process.env.SHOPEE_REDIRECT_URI;
// Đổi sang https://partner.test-stable.shopeemobile.com nếu dùng môi trường sandbox/UAT
const API_BASE = process.env.SHOPEE_API_BASE || 'https://partner.shopeemobile.com';

function sign(pathname, timestamp, accessToken = '', shopId = '') {
  const base = `${PARTNER_ID}${pathname}${timestamp}${accessToken}${shopId}`;
  return crypto.createHmac('sha256', PARTNER_KEY).update(base).digest('hex');
}

function getAuthorizeUrl() {
  const pathname = '/api/v2/shop/auth_partner';
  const timestamp = Math.floor(Date.now() / 1000);
  const s = sign(pathname, timestamp);
  return `${API_BASE}${pathname}?partner_id=${PARTNER_ID}&timestamp=${timestamp}&sign=${s}&redirect=${encodeURIComponent(REDIRECT_URI)}`;
}

async function handleCallback(code, shopId) {
  const pathname = '/api/v2/auth/token/get';
  const timestamp = Math.floor(Date.now() / 1000);
  const s = sign(pathname, timestamp);
  const res = await fetch(`${API_BASE}${pathname}?partner_id=${PARTNER_ID}&timestamp=${timestamp}&sign=${s}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, shop_id: Number(shopId), partner_id: Number(PARTNER_ID) }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.message || data.error);
  store.set('shopee', {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    shop_id: shopId,
    expire_in: data.expire_in,
    obtained_at: Date.now(),
  });
}

async function ensureFreshToken() {
  let tokens = store.get('shopee');
  if (!tokens) throw new Error('Chưa kết nối Shopee. Vào Cài đặt bấm "Kết nối Shopee".');
  const ageSec = (Date.now() - tokens.obtained_at) / 1000;
  if (ageSec < tokens.expire_in - 300) return tokens;

  const pathname = '/api/v2/auth/access_token/get';
  const timestamp = Math.floor(Date.now() / 1000);
  const s = sign(pathname, timestamp);
  const res = await fetch(`${API_BASE}${pathname}?partner_id=${PARTNER_ID}&timestamp=${timestamp}&sign=${s}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: tokens.refresh_token, shop_id: Number(tokens.shop_id), partner_id: Number(PARTNER_ID) }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.message || data.error);
  tokens = { ...tokens, access_token: data.access_token, refresh_token: data.refresh_token, expire_in: data.expire_in, obtained_at: Date.now() };
  store.set('shopee', tokens);
  return tokens;
}

async function shopCall(pathname, params = {}, method = 'GET') {
  const tokens = await ensureFreshToken();
  const timestamp = Math.floor(Date.now() / 1000);
  const s = sign(pathname, timestamp, tokens.access_token, tokens.shop_id);
  const qs = new URLSearchParams({ partner_id: PARTNER_ID, timestamp, sign: s, access_token: tokens.access_token, shop_id: tokens.shop_id, ...params }).toString();
  const res = await fetch(`${API_BASE}${pathname}?${qs}`, { method });
  const data = await res.json();
  if (data.error) throw new Error(`Shopee API lỗi [${pathname}]: ${data.message || data.error}`);
  return data;
}

async function syncOrders(days) {
  const timeFrom = Math.floor(Date.now() / 1000) - days * 86400;
  const timeTo = Math.floor(Date.now() / 1000);
  let cursor = '';
  const orderSns = [];
  do {
    const data = await shopCall('/api/v2/order/get_order_list', {
      time_range_field: 'create_time', time_from: timeFrom, time_to: timeTo,
      page_size: 50, cursor,
    });
    const list = (data.response && data.response.order_list) || [];
    list.forEach(o => orderSns.push(o.order_sn));
    cursor = (data.response && data.response.more) ? data.response.next_cursor : '';
  } while (cursor);

  const items = [];
  // Shopee giới hạn tối đa 50 order_sn mỗi lần gọi get_order_detail
  for (let i = 0; i < orderSns.length; i += 50) {
    const batch = orderSns.slice(i, i + 50);
    const data = await shopCall('/api/v2/order/get_order_detail', {
      order_sn_list: batch.join(','),
      response_optional_fields: 'item_list,create_time',
    });
    const list = (data.response && data.response.order_list) || [];
    for (const o of list) {
      const dateStr = new Date(Number(o.create_time) * 1000).toISOString().slice(0, 10);
      for (const line of (o.item_list || [])) {
        items.push({
          id: 'sp-' + o.order_sn + '-' + line.item_id + '-' + (line.model_id || 0),
          date: dateStr,
          product: line.item_name || 'Sản phẩm Shopee',
          category: line.model_name || 'Chưa phân loại',
          qty: Number(line.model_quantity_purchased || 1),
          price: Number(line.model_discounted_price || line.model_original_price || 0),
          cost: 0,
          source: 'api',
        });
      }
    }
  }
  return items;
}

function isConnected() { return !!store.get('shopee'); }

module.exports = { getAuthorizeUrl, handleCallback, syncOrders, isConnected };
