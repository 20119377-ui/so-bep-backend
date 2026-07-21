// lib/tiktok.js — OAuth + gọi API TikTok Shop
const crypto = require('crypto');
const store = require('./store');

const APP_KEY = process.env.TTS_APP_KEY;
const APP_SECRET = process.env.TTS_APP_SECRET;
const REDIRECT_URI = process.env.TTS_REDIRECT_URI;
const AUTH_BASE = process.env.TTS_AUTH_BASE || 'https://auth.tiktok-shops.com';
const API_BASE = process.env.TTS_API_BASE || 'https://open-api.tiktokglobalshop.com';

// LƯU Ý: đối chiếu với "API Testing Tool" trong Partner Center nếu gặp lỗi "sign invalid".
function signRequest(pathname, queryParams, bodyObj) {
  const keys = Object.keys(queryParams).filter(k => k !== 'sign' && k !== 'access_token').sort();
  let base = pathname;
  for (const k of keys) base += `${k}${queryParams[k]}`;
  if (bodyObj) base += JSON.stringify(bodyObj);
  const wrapped = APP_SECRET + base + APP_SECRET;
  return crypto.createHmac('sha256', APP_SECRET).update(wrapped).digest('hex');
}

async function call(method, pathname, { query = {}, body = null, accessToken = null } = {}) {
  const params = { app_key: APP_KEY, timestamp: Math.floor(Date.now() / 1000), ...query };
  params.sign = signRequest(pathname, params, body);
  const qs = new URLSearchParams(params).toString();
  const headers = { 'content-type': 'application/json' };
  if (accessToken) headers['x-tts-access-token'] = accessToken;
  const res = await fetch(`${API_BASE}${pathname}?${qs}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json();
  if (json.code && json.code !== 0) throw new Error(`TikTok API lỗi [${pathname}]: ${json.message || JSON.stringify(json)}`);
  return json;
}

function getAuthorizeUrl() {
  return `${AUTH_BASE}/oauth/authorize?app_key=${APP_KEY}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=sobep`;
}

async function handleCallback(code) {
  const result = await call('GET', '/authorization/202309/token/get', { query: { auth_code: code, grant_type: 'authorized_code' } });
  const data = result.data;
  const shop = (data.shops || data.shop_list || [])[0];
  store.set('tiktok', {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    access_token_expire_in: data.access_token_expire_in,
    shop_cipher: shop ? shop.cipher : null,
    obtained_at: Date.now(),
  });
}

async function ensureFreshToken() {
  let tokens = store.get('tiktok');
  if (!tokens) throw new Error('Chưa kết nối TikTok Shop. Vào Cài đặt bấm "Kết nối TikTok Shop".');
  const ageSec = (Date.now() - tokens.obtained_at) / 1000;
  if (ageSec < tokens.access_token_expire_in - 300) return tokens;
  const result = await call('GET', '/authorization/202309/token/refresh', { query: { refresh_token: tokens.refresh_token, grant_type: 'refresh_token' } });
  const data = result.data;
  tokens = { ...tokens, access_token: data.access_token, refresh_token: data.refresh_token, access_token_expire_in: data.access_token_expire_in, obtained_at: Date.now() };
  store.set('tiktok', tokens);
  return tokens;
}

async function syncOrders(days) {
  const tokens = await ensureFreshToken();
  const createGe = Math.floor(Date.now() / 1000) - days * 86400;
  let pageToken = '';
  const items = [];
  do {
    const result = await call('POST', '/order/202309/orders/search', {
      query: { shop_cipher: tokens.shop_cipher, page_size: 50, sort_field: 'create_time', sort_order: 'ASC', ...(pageToken ? { page_token: pageToken } : {}) },
      body: { create_time_ge: createGe },
      accessToken: tokens.access_token,
    });
    const orders = (result.data && result.data.orders) || [];
    for (const o of orders) {
      const dateStr = new Date(Number(o.create_time) * 1000).toISOString().slice(0, 10);
      for (const line of (o.line_items || [])) {
        items.push({
          id: 'tt-' + o.id + '-' + line.id,
          date: dateStr,
          product: line.product_name || 'Sản phẩm TikTok Shop',
          category: line.sku_name || line.seller_sku || 'Chưa phân loại',
          qty: 1,
          price: Number(line.sale_price || line.original_price || 0),
          cost: 0,
          source: 'api',
        });
      }
    }
    pageToken = (result.data && result.data.next_page_token) || '';
  } while (pageToken);
  return items;
}

function isConnected() { return !!store.get('tiktok'); }

module.exports = { getAuthorizeUrl, handleCallback, syncOrders, isConnected };
