# Từng mốc: đã làm gì, vì sao, và một phần để bạn tự viết

## (a) Lịch với hình mẫu

- **Đã làm:** lưới 42 ô luôn cố định ([dates.ts](../src/lib/dates.ts)), ngày lễ Mỹ và Việt Nam, hình nền tự đổi, tự động deploy.
- **Vì sao:** ngày được lưu dạng chữ `YYYY-MM-DD`, không dùng `Date`. `new Date("2026-12-21")` được hiểu theo giờ UTC, nên ở Mỹ sẽ hiện thành ngày 20.
- **Khái niệm:** *hàm thuần*. `monthGrid(2026, 12)` luôn cho cùng kết quả và không đụng gì bên ngoài, nên test rất dễ.
- **Tự viết:** thêm ngày sinh nhật người thân vào `holidaysOn`, có nhãn riêng, kèm một test.

## (b) Đăng nhập và đọc từ GitHub

- **Đã làm:** mã hóa token ([vault.ts](../src/lib/vault.ts)), đọc repo ([github.ts](../src/storage/github.ts)), lưu tạm có mã hóa trong IndexedDB ([cache.ts](../src/storage/cache.ts)).
- **Vì sao:** app đọc danh sách file của cả repo một lần, rồi tải từng file theo mã SHA. Mã này tính từ nội dung, nên bản lưu tạm không bao giờ cũ.
- **Khái niệm:** *khóa không xuất được*. Web Crypto tạo một khóa mà code JavaScript dùng được nhưng không đọc ra được. Token vì vậy không nằm dạng chữ thường trên máy. Nhưng ai mở được trình duyệt này thì vẫn mở được app: mã hóa không thay được mật khẩu.
- **Tự viết:** hiện ngày token hết hạn trong menu ⋯. Gợi ý: GitHub trả ngày này trong header `github-authentication-token-expiration`; thử xem trình duyệt có đọc được header đó không.

## (c) Thêm hình

- **Đã làm:** đọc EXIF của bốn định dạng ([exif.ts](../src/lib/exif.ts)), tạo hình nhỏ và mở HEIC ngay trong trình duyệt ([images.ts](../src/lib/images.ts)), lưu tất cả vào một commit.
- **Vì sao:** `id` của hình là mã băm của file, nên thêm trùng thì app nhận ra ngay.
- **Khái niệm:** *thao tác nguyên tử*. Hình được tải lên trước, nhưng nhánh `main` chỉ dời sang commit mới ở bước cuối. Rớt mạng giữa chừng thì lịch vẫn nguyên như cũ.
- **Tự viết:** cho phép đổi ngày của một hình đã lưu. Gợi ý: `save` nhận nhiều `DayEdit` cùng lúc.

## (d) Ghi chú, lời bình, sửa và xóa

- **Đã làm:** sửa mọi thứ trong khung ngày ([DayPane.tsx](../src/ui/DayPane.tsx)), gộp khi hai máy cùng sửa ([merge.ts](../src/lib/merge.ts)).
- **Vì sao:** GitHub từ chối dời nhánh nếu máy khác vừa lưu trước. Lúc đó app tải bản mới, gộp rồi lưu lại.
- **Khái niệm:** *gộp ba chiều*. So hai bản với bản gốc chung mới biết bên nào đã sửa, bên nào đã xóa. Nếu cả hai cùng sửa một ghi chú, app giữ cả hai đoạn.
- **Tự viết:** khi hai máy cùng đổi tiêu đề, hiện đang giữ tiêu đề của máy lưu sau. Thử viết cách khác, bắt đầu từ test.

## (e) Màn hình Năm, phím tắt, ZIP

- **Đã làm:** 12 tháng với hình đại diện, ←/→, T, Esc, xuất ZIP ([download.ts](../src/lib/download.ts)).
- **Vì sao:** ZIP không nén, vì JPEG và HEIC đã nén sẵn. Năm quá lớn thì tự chia thành nhiều file.
- **Khái niệm:** *xử lý theo luồng*. App đọc từng file rồi ghi ngay, không giữ cả năm trong bộ nhớ.
- **Tự viết:** thêm phím tắt `N` để mở cửa sổ thêm hình.

## (f) Điện thoại

- **Đã làm:** bố cục cho màn hình hẹp trong [styles.css](../src/styles.css), khung ngày mở toàn màn hình.
- **Khái niệm:** *container query unit*. Chiều cao ô tính từ bề rộng của khung lịch (`cqw`), không phải của cả màn hình.
- **Tự viết:** vuốt trái/phải để đổi tháng.
