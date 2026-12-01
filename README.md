# Anti Sleep

Ứng dụng desktop cho macOS và Windows: giữ máy thức, gửi phím F20 theo chu kỳ tới ứng dụng bạn chọn, chạy ở khay hệ thống mà không đưa cửa sổ đích lên trước.

## Giới hạn quan trọng

**Không có cách phổ quát bảo đảm chống AFK cho mọi ứng dụng khi chúng ở nền.** Ngăn máy ngủ khác với gia hạn phiên hoặc tránh bộ đếm AFK của ứng dụng / máy chủ. Roblox và nhiều trò chơi dùng cơ chế nhận input hoặc bộ đếm phía máy chủ riêng; tín hiệu nền có thể bị bỏ qua. Bản này chưa xác minh chống AFK Roblox và không hứa tránh ngắt sau 20 phút.

- **Chống máy ngủ:** dùng Electron `powerSaveBlocker`, hoạt động khi phiên đang bật. Mặc định màn hình vẫn được tự tắt.
- **Tín hiệu ứng dụng (thử nghiệm):** gửi cặp nhấn/thả F20 chỉ tới tiến trình/cửa sổ đích. Không di chuột, click, chuyển tab, kích hoạt cửa sổ hoặc gửi phím toàn hệ thống. F20 có thể kích hoạt shortcut nếu ứng dụng đã gán.
- **Đã gửi** chỉ xác nhận API đã nhận yêu cầu (macOS không có xác nhận tiếp nhận từ ứng dụng); không chứng minh ứng dụng đã coi là tương tác. Kiểm tra thực tế riêng cho từng ứng dụng.
- Không thao tác được với một tab trình duyệt cụ thể. Chọn Chrome/Safari chỉ chọn ứng dụng trình duyệt; không ngăn đảm bảo tab bị đóng băng/discard hoặc phiên website hết hạn.
- Không vượt qua khóa màn hình, đóng nắp máy, ngủ do người dùng chủ động, quyền quản trị hay chính sách tổ chức. Khi có sự kiện khóa/ngủ, tạm dừng tín hiệu và nhả chống ngủ; khi mở khóa/thức dậy, đợi đủ một chu kỳ mới, không gửi dồn.

## Chạy từ mã nguồn

Cài Node.js LTS và npm. macOS cần Xcode Command Line Tools (`xcode-select --install`) để biên dịch module Objective-C Node-API. Windows sử dụng Windows PowerShell và Win32 có sẵn.

```sh
npm ci
npm start
```

1. Mở ứng dụng cần giữ hoạt động trước, sau đó bấm **Quét ứng dụng**.
2. Chọn ứng dụng → **Thêm**. Đặt chu kỳ riêng ở từng dòng (đơn vị phút; 0.5 = 30 giây). Giới hạn 10 giây–24 giờ. Mặc định 10 phút.
3. macOS: cấp **System Settings → Privacy & Security → Accessibility** cho **Anti Sleep**. Khi chạy mã nguồn, hệ thống có thể yêu cầu Electron. Nếu chưa có trong danh sách, dùng nút `+` để thêm ứng dụng thực thi. Khởi động lại Anti Sleep rồi **Kiểm tra lại**.
4. Bấm **Thử gửi**, xem nhật ký, và kiểm tra ứng dụng đích có thực sự nhận tương tác trong khi làm việc ở cửa sổ khác. Với Roblox, cần quan sát đủ ngưỡng AFK trong một phiên thử nghiệm. Nếu vẫn bị ngắt, chế độ nền này không tương thích với cơ chế đó.
5. Bấm **Bắt đầu giữ hoạt động** → **Ẩn xuống khay**. Đóng cửa sổ cũng chỉ ẩn. Mở menu biểu tượng khay để dừng hoặc **Thoát hoàn toàn**.

Các tùy chọn được lưu cục bộ, nhưng ứng dụng **không tự bật giữ hoạt động khi mở lại**. Không cần tài khoản hay dịch vụ mạng. Nhật ký chỉ giữ 100 dòng trong bộ nhớ, hiển thị 20 dòng gần nhất.

## Đóng gói

Thực hiện trên đúng hệ điều hành và kiến trúc muốn phát hành:

```sh
# macOS → dist/*.dmg
npm run dist:mac

# Windows → dist/*.exe
npm run dist:win

# Thư mục ứng dụng chưa tạo bộ cài
npm run pack
```

Bản đóng gói tại máy này chỉ dành cho thử nghiệm nội bộ. Phát hành macOS rộng rãi cần Developer ID và notarization; bản Windows phát hành nên ký mã. Module macOS được build cho kiến trúc máy đang dùng, không phải universal binary.

## Kiểm tra

```sh
npm test
npm run build:native
# Integration test macOS: chỉ gửi F20 tới app thử nghiệm vô hình do test tạo
node scripts/check-macos-background.js
# Smoke test trên desktop: mở UI, liệt kê app, kiểm tra quyền,
# bật/tắt power blocker, chụp giao diện rồi thoát; KHÔNG gửi F20.
# Chạy sau khi build native:
npx electron . --smoke-test
```

`smoke-test.png` là ảnh kiểm tra giao diện được tạo khi chạy lệnh cuối. Test đơn vị bao gồm chu kỳ riêng, không gửi sớm, không gửi dồn sau thời gian chờ dài, lỗi quyền, dừng/khởi động lại khi helper còn chạy.

Đã kiểm tra trên Mac Apple Silicon: 5 test đơn vị qua; smoke test tìm thấy 24 ứng dụng, bật/tắt chống ngủ và nhả power blocker thành công; app thử nghiệm nhận được F20 trong khi không active. Đây không phải bằng chứng Roblox hoặc tất cả ứng dụng tương thích. Bộ cài Windows được tạo từ Mac; chưa kiểm thử runtime trên Windows.

## Cấu trúc

- `src/main.js`: vòng đời ứng dụng, khay hệ thống, IPC giới hạn, cấu hình, nguồn điện, khóa/ngủ.
- `src/scheduler.js`: lịch từng ứng dụng, chống chồng tác vụ và gửi dồn.
- `src/backend.js`: macOS gọi module trong tiến trình chính; Windows gọi PowerShell bằng tham số, không ghép chuỗi shell.
- `native/macos.m`: module Node-API được nạp trong chính tiến trình Anti Sleep; kiểm tra `CGPreflightPostEventAccess`, định danh ứng dụng qua bundle ID và gửi `CGEventPostToPid`. Quyền được kiểm tra cùng tiến trình gửi tín hiệu.
- `native/windows.ps1`: liệt kê cửa sổ chính và đường dẫn exe, `PostMessage(WM_KEYDOWN/WM_KEYUP)`.
- `src/renderer.js`: giao diện cục bộ; không có quyền Node.js; CSP chặn kết nối mạng.

Windows chỉ liệt kê các ứng dụng có cửa sổ chính mà tiến trình hiện tại đọc được đường dẫn. Message có thể bị từ chối nếu ứng dụng đích chạy với quyền cao hơn, hoặc bị bỏ qua nếu dùng raw input/UWP. macOS có thể từ chối theo quyền Accessibility. Không dùng phương án đưa cửa sổ đích ra trước khi gặp lỗi.

## Tài liệu API

- [Electron powerSaveBlocker](https://www.electronjs.org/docs/latest/api/power-save-blocker)
- [Apple CGEvent](https://developer.apple.com/documentation/coregraphics/cgevent)
- [Microsoft PostMessageW — giới hạn UIPI và ý nghĩa kết quả trả về](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew)

## Sửa lỗi quyền trong 0.1.1

macOS nay kiểm tra quyền và gửi phím ngay trong tiến trình Anti Sleep thay vì helper riêng. Chỉ quyền gửi sự kiện thực tế (`CGPreflightPostEventAccess`) quyết định khả năng gửi; giao diện phân biệt quyền Trợ năng và quyền gửi sự kiện, tự kiểm tra lại khi quay về cửa sổ. Không tự sửa hoặc cấp quyền trong hệ thống. Bấm Mở cài đặt quyền để yêu cầu quyền bằng API macOS nếu cần.
