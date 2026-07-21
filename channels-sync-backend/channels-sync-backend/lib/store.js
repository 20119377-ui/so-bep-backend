// lib/store.js — lưu token/cấu hình ra 1 file JSON (đủ dùng cho 1 shop).
// Nếu cần dùng cho nhiều shop/nhiều người, thay bằng database thật.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data.json');

function readAll() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
  catch (e) { return {}; }
}
function writeAll(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}
function get(channel) {
  return readAll()[channel] || null;
}
function set(channel, value) {
  const all = readAll();
  all[channel] = value;
  writeAll(all);
}

module.exports = { get, set };
