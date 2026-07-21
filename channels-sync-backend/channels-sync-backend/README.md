# Sổ Bếp — Backend đồng bộ đa kênh (TikTok Shop / Shopee / Facebook)

## Deploy lên Render (miễn phí)

1. Đưa toàn bộ thư mục này lên 1 repo GitHub mới.
2. Trên **render.com**: New → Web Service → chọn repo.
   - Build Command: `npm install`
   - Start Command: `node server.js`
3. Tab Environment, thêm các biến trong `.env.example` với giá trị thật.
4. Deploy xong bạn có URL dạng `https://ten-app.onrender.com`.
5. Quay lại từng Partner Center (TikTok, Shopee), cập nhật Redirect URL đúng bằng
   `TTS_REDIRECT_URI` / `SHOPEE_REDIRECT_URI` tương ứng.

## Kết nối từng kênh

- **TikTok Shop / Shopee**: mở app Sổ Bếp → Cài đặt → dán URL backend → bấm nút
  "Kết nối TikTok Shop" / "Kết nối Shopee" → đăng nhập shop → xác nhận cấp quyền.
- **Facebook**: vào Meta Business Suite → tạo System User → cấp quyền
  `manage_pages` cho Page bán hàng của bạn (có Commerce/Shop) → tạo Access Token
  loại System User (không hết hạn) → lấy Page ID → dán cả hai vào app Sổ Bếp
  → Cài đặt → mục Facebook → Lưu cấu hình.

## Đăng ký Shopee Partner (lấy Partner ID/Key)

1. Vào **open.shopee.com** → đăng ký tài khoản Developer.
2. Tạo ứng dụng mới, chọn loại phù hợp cho shop của chính bạn.
3. Sau khi tạo, lấy **Partner ID** và **Partner Key** ở trang quản lý app.
4. Khai báo Redirect URL đúng bằng `SHOPEE_REDIRECT_URI`.

## Lưu ý

- Mỗi sàn chỉ trả về giá bán/số lượng, không có giá vốn — app tự áp giá vốn mặc
  định theo danh mục (đặt ở Cài đặt) cho dữ liệu đồng bộ tự động.
- File `data.json` sinh ra sau khi kết nối chứa access/refresh token của cả 3 kênh —
  giữ kín, không public repo.
- Nếu Shopee báo lỗi "wrong sign", kiểm tra lại đúng region API (`SHOPEE_API_BASE`)
  và đối chiếu với tài liệu Shopee Open Platform mới nhất.
- Nếu TikTok báo lỗi "sign invalid", đối chiếu với mục API Testing Tool trong
  Partner Center.
- Facebook Commerce Orders chỉ khả dụng nếu Page của bạn đã bật Shop/Commerce
  trong Meta Business Suite.
