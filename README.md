# Memories Calendar

Lịch kỷ niệm bằng hình: mỗi ngày là một ô, có hình, tiêu đề, nhật ký và bình luận.

Mở app: <https://lethanhtrung95ee.github.io/memories-calendar/>

Repo này chỉ có code và vài hình nền tự vẽ. Hình thật nằm trong các repo **private** riêng, mỗi năm một repo: `memories-2026`, `memories-2027`…

## Bắt đầu dùng

1. Tạo repo private `memories-<năm>` cho năm cần lưu.
2. Tạo [fine-grained token](https://github.com/settings/personal-access-tokens/new?name=memories-calendar&expires_in=365&contents=write). Ở **Repository access** chọn **Only select repositories** rồi chọn các repo `memories-…` (không cần repo này). Quyền **Contents: Read and write**.
3. Mở trang và dán token. Từ lần sau, mở app là vào thẳng lịch.

Xóa hình trong app là xóa hẳn: hình biến mất khỏi mọi commit, và lịch sử của repo năm đó được gộp lại thành một commit. Không lấy lại được.

App không có mật khẩu: ai dùng được trình duyệt của bạn thì mở được lịch. Trên máy lạ, bấm **Cài đặt → Thoát trên máy này** khi xong.

Muốn thêm người dùng chung thì tạo cho mỗi người một token riêng, để có thể thu hồi từng token.

Sang năm mới: tạo repo của năm đó, rồi thêm nó vào token đang dùng.

## Chạy trên máy

```
npm install
npm run dev
npm test
```

Mỗi lần push lên `main`, GitHub Actions chạy test, build và đưa lên Pages.

## Cách tổ chức

| Thư mục | Nội dung |
|---|---|
| `src/lib` | Ngày tháng, ngày lễ, âm lịch, EXIF, gộp xung đột, mã hóa |
| `src/storage` | `StorageProvider` và bản lưu trên GitHub |
| `src/ui` | Giao diện React |
| `tests` | Test, kèm một GitHub giả lập (`fake-github.ts`) |

Dữ liệu trong mỗi repo năm:

```
12/index.json            tóm tắt tháng 12
12/21/day.json           tiêu đề, hình, nhật ký, bình luận
12/21/originals/         ảnh gốc, giữ nguyên
12/21/previews/          bản xem khoảng 2.000 px cho ảnh lớn và HEIC
12/21/thumbs/            hình nhỏ cho lịch
```

**Dùng tên miền riêng:** sửa `base` thành `"/"` trong `site.config.ts`, thêm file `public/CNAME` chứa tên miền.

Giải thích từng mốc và bài tự luyện: [docs/bai-hoc.md](docs/bai-hoc.md). Giấy phép của các thư viện: [public/licenses.txt](public/licenses.txt).
