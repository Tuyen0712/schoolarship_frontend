# Đăng nhập và tài khoản

Mọi lệnh chạy trong thư mục `backend`.

## Lấy lại hồ sơ cũ

Hồ sơ dùng trước khi có đăng nhập vẫn còn trong database nhưng chưa thuộc về ai. Đăng ký tài khoản trên website trước, rồi chạy:

```powershell
.\.venv\Scripts\python.exe -m app.accounts claim email-cua-ban@gmail.com
```

## Đặt lại mật khẩu cho người quên

```powershell
.\.venv\Scripts\python.exe -m app.accounts reset-password email@gmail.com
.\.venv\Scripts\python.exe -m app.accounts list
```

## Bật đăng nhập bằng Google (Gmail)

1. Mở https://console.cloud.google.com và tạo một project.
2. Vào **Google Auth Platform**, điền tên ứng dụng và email. Chọn đối tượng **External**.
3. Khi ứng dụng còn ở trạng thái **Testing**, chỉ các Gmail có trong danh sách **Test users** mới đăng nhập được (tối đa 100). Thêm Gmail của bạn và giảng viên vào đó.
4. Vào **Clients**, bấm **Create client**, chọn **Web application**. Ở **Authorized redirect URIs** thêm đúng dòng này:
   `http://localhost:5173/api/v1/auth/google/callback`
5. Chép Client ID và Client secret vào `backend/.env`. Secret chỉ hiện lúc tạo.

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

## Bật đăng nhập bằng Facebook

1. Mở https://developers.facebook.com/apps và tạo ứng dụng có **Facebook Login**.
2. Bật quyền **email** và **public_profile** cho ứng dụng.
3. Nếu chạy trên tên miền thật, vào cài đặt Facebook Login, thêm vào **Valid OAuth Redirect URIs**:
   `https://ten-mien-cua-ban/api/v1/auth/facebook/callback`
4. Khi ứng dụng còn ở chế độ phát triển, chỉ người có vai trò trong ứng dụng mới đăng nhập được.
5. Chép App ID và App secret (trong cài đặt cơ bản của ứng dụng) vào `backend/.env`:

```
FACEBOOK_APP_ID=...
FACEBOOK_APP_SECRET=...
```

Sửa `.env` xong thì tắt backend và chạy lại.

## Lưu ý

- Không gửi Client secret, App secret hay file `.env` cho ai, và không đưa lên GitHub.
- Đăng nhập Google và Facebook quay về `http://localhost:5173`. Nếu website chạy ở địa chỉ khác, thêm `PUBLIC_URL=https://dia-chi-cua-ban` vào `backend/.env` và sửa link callback cho khớp.
- Một email chỉ thuộc một cách đăng ký. Đã đăng ký bằng mật khẩu thì không vào bằng Google với cùng email đó được, để người khác không chiếm được tài khoản bằng cách đăng ký trước email của bạn.
