# Frontend — Sơn Tùng Portal (Expo / React Native / Web)

Ứng dụng **Sơn Tùng Portal** xây dựng bằng **Expo Router**, **React Native** và **React 19**, hỗ trợ chạy đồng thời trên **Web**, **Android** và **iOS**.

---

## 1. Cài đặt

```powershell
npm install
```

Nếu cần kết nối tới server Backend riêng (không chạy cùng máy), tạo file `.env` từ mẫu:

```powershell
Copy-Item .env.example .env
```

Sau đó bỏ comment và điền `EXPO_PUBLIC_API_URL=https://<domain-backend>/api` trong `.env`.

---

## 2. Chạy phát triển (Dev)

```powershell
# Chạy trên trình duyệt Web
npm run web

# Mở Expo CLI (QR Expo Go / máy ảo)
npm start

# Mở Expo qua Tunnel (cho điện thoại quét QR từ mạng 4G/ngoài LAN)
npx expo start --tunnel

# Chạy trực tiếp trên Android / iOS
npm run android
npm run ios
```

---

## 3. Cơ chế kết nối Backend API

Thứ tự ưu tiên xác định địa chỉ API (trong `src/core/api/config.ts`):

1. **URL tùy chỉnh** do người dùng nhập trong màn hình Đăng nhập / Cài đặt (nếu có).
2. Biến môi trường **`EXPO_PUBLIC_API_URL`** trong `.env` (khuyên dùng khi deploy Backend online).
3. **Metro Proxy (`/api/*`)** khi chạy dev cùng máy: [metro.config.js](./metro.config.js) tự chuyển tiếp mọi request `/api/*` sang `BACKEND_ORIGIN` (mặc định `http://127.0.0.1:4000`).

---

## 4. Kiểm tra chất lượng & Build Web

```powershell
# Kiểm tra ESLint
npm run lint

# Kiểm tra TypeScript
npx tsc --noEmit

# Build tĩnh cho Web (xuất ra thư mục dist/)
npx expo export -p web
```
