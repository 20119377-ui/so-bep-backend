// server.js — backend hợp nhất đồng bộ đơn hàng TikTok Shop / Shopee / Facebook
// cho app "Sổ Bếp". Giữ mọi App Secret / Partner Key / Access Token an toàn ở đây,
// app web (chạy trên trình duyệt) chỉ gọi sang các endpoint /api/sync/*.

const express = require('express');
const cors = require('cors');
require('dotenv').config();

const tiktok = require('./lib/tiktok');
const shopee = require('./lib/shopee');
const facebook = require('./lib/facebook');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ---------- TikTok Shop ----------
app.get('/auth/tiktok/start', (req, res) => res.redirect(tiktok.getAuthorizeUrl()));
app.get('/auth/tiktok/callback', async (req, res) => {
  try {
    await tiktok.handleCallback(req.query.code);
    res.send('✅ Đã kết nối TikTok Shop thành công! Quay lại app Sổ Bếp và bấm "Kiểm tra kết nối".');
  } catch (err) { res.status(500).send('Lỗi xác thực TikTok Shop: ' + err.message); }
});

// ---------- Shopee ----------
app.get('/auth/shopee/start', (req, res) => res.redirect(shopee.getAuthorizeUrl()));
app.get('/auth/shopee/callback', async (req, res) => {
  try {
    const { code, shop_id } = req.query;
    await shopee.handleCallback(code, shop_id);
    res.send('✅ Đã kết nối Shopee thành công! Quay lại app Sổ Bếp và bấm "Kiểm tra kết nối".');
  } catch (err) { res.status(500).send('Lỗi xác thực Shopee: ' + err.message); }
});

// ---------- Facebook ----------
app.post('/api/facebook/config', (req, res) => {
  try {
    const { pageId, accessToken } = req.body;
    if (!pageId || !accessToken) throw new Error('Thiếu pageId hoặc accessToken');
    facebook.setConfig(pageId, accessToken);
    res.json({ ok: true });
  } catch (err) { res.status(400).json({ ok: false, error: err.message }); }
});

// ---------- Đồng bộ chung ----------
const CHANNEL_MODULES = { tiktok, shopee, facebook };

app.get('/api/sync/:channel', async (req, res) => {
  const mod = CHANNEL_MODULES[req.params.channel];
  if (!mod) return res.status(400).json({ ok: false, error: 'Kênh không hợp lệ' });
  try {
    const days = Math.min(Number(req.query.days) || 30, 90);
    const items = await mod.syncOrders(days);
    res.json({ ok: true, count: items.length, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    connected: {
      tiktok: tiktok.isConnected(),
      shopee: shopee.isConnected(),
      facebook: facebook.isConnected(),
    },
  });
});

app.listen(PORT, () => console.log(`Sổ Bếp — backend đồng bộ đa kênh đang chạy ở cổng ${PORT}`));
