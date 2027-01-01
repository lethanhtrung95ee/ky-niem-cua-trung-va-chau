# Kỷ niệm của Trung và Châu

Lịch kỷ niệm bằng hình: mỗi ngày là một ô, có hình, tiêu đề, nhật ký, bình luận và việc cần làm của từng người.

Mở app: <https://lethanhtrung95ee.github.io/ky-niem-cua-trung-va-chau/>

Repo này chỉ có code và vài hình nền tự vẽ. Hình thật nằm trong các repo **private** riêng, mỗi năm một repo: `memories-2026`, `memories-2027`…

## Bắt đầu dùng

1. Tạo repo private `memories-<năm>` cho năm cần lưu.
2. Tạo [fine-grained token](https://github.com/settings/personal-access-tokens/new?name=memories-calendar&expires_in=365&contents=write). Ở **Repository access** chọn **Only select repositories** rồi chọn các repo `memories-…` (không cần repo này). Quyền **Contents: Read and write**.
3. Mở trang và dán token. Từ lần sau, mở app là vào thẳng lịch.

Xóa hình trong app là xóa hẳn: hình biến mất khỏi mọi commit, và lịch sử của repo năm đó được gộp lại thành một commit. Không lấy lại được.

App không có mật khẩu: ai dùng được trình duyệt của bạn thì mở được lịch. Trên máy lạ, bấm **Cài đặt → Thoát khỏi trình duyệt này** khi xong.

Muốn thêm người dùng chung thì tạo cho mỗi người một token riêng, để có thể thu hồi từng token.

Sang năm mới: tạo repo của năm đó, rồi thêm nó vào token đang dùng.

## Muốn sửa gì thì sửa ở đâu

Sửa thẳng trên GitHub cũng được: mở file, bấm hình cây bút, sửa xong bấm **Commit changes**. Khoảng một phút sau trang tự cập nhật, rồi bấm Ctrl+F5 để thấy bản mới. Nếu test báo lỗi thì trang vẫn giữ bản cũ.

| Muốn đổi | File |
|---|---|
| Chữ trong app: mỗi câu viết hai thứ tiếng, `t("English", "Tiếng Việt")` | ngay tại chỗ dùng, trong `src/ui` |
| Châm ngôn mỗi ngày (thêm, bớt, sửa câu) | `src/lib/quotes.ts` |
| Tên app | `APP_NAME` trong `src/lib/lang.ts` và `<title>` trong `index.html` |
| Ngày lễ Mỹ và Việt Nam | `src/lib/holidays.ts` |
| Ngày riêng của hai đứa, lặp lại mỗi năm | file `special-days.json` trong repo private `memories-<năm>` (xem mẫu bên dưới) |
| Danh sách nền có sẵn, cảnh vẽ của từng tháng | `src/lib/settings.ts` |
| Nét vẽ của các cảnh | `src/lib/scenes.ts` |
| Tốc độ dải hình trôi | `SPEED` trong `src/ui/PhotoRail.tsx` |
| Màu sắc, cỡ chữ, khoảng cách | `src/styles.css` (các màu chính nằm ở đầu file) |
| Khung bên phải của tháng | `src/ui/MonthPane.tsx` |
| Việc trong ngày của hai người | `src/ui/Plans.tsx`, đổi giờ hai nước ở `src/lib/plans.ts`, chọn giờ Mỹ hay Việt Nam ở `src/lib/clock.ts` |
| Trang Workout | `src/ui/WorkoutPage.tsx`, cách đọc file và trọng lượng thanh đòn ban đầu ở `src/lib/workouts.ts` |
| Cách tính xu hướng, số set mục tiêu, số ngày nghỉ | `src/lib/progress.ts` |
| Bài nào tính cho cơ nào | `RULES` trong `src/lib/muscles.ts`, hoặc đổi ngay trong trang **Cơ thể** |
| Khung xem hình của một ngày | `src/ui/DayViewer.tsx` |

Mẫu `special-days.json`, thêm ngày nào thì thêm một dòng. `date` là tháng-ngày. `since` là năm bắt đầu, có thì app đếm số năm, không có thì bỏ ra. App đọc file ở năm mới nhất có nó, nên không cần chép sang repo năm sau.

```json
[
  { "date": "06-01", "en": "Our day", "vi": "Ngày của hai đứa", "since": 2020 }
]
```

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
plans.json               việc cần làm của hai người trong năm
12/index.json            tóm tắt tháng 12
12/21/day.json           tiêu đề, hình, nhật ký, bình luận
12/21/originals/         ảnh gốc, giữ nguyên
12/21/previews/          bản xem khoảng 2.000 px cho ảnh lớn và HEIC
12/21/thumbs/            hình nhỏ cho lịch
```

**Dùng tên miền riêng:** sửa `base` thành `"/"` trong `site.config.ts`, thêm file `public/CNAME` chứa tên miền.

Giải thích từng mốc và bài tự luyện: [docs/bai-hoc.md](docs/bai-hoc.md). Giấy phép của các thư viện: [public/licenses.txt](public/licenses.txt).

## Nhật ký cập nhật

Mỗi lần đổi gì thì ghi thêm một dòng ở trên cùng. Bản đầy đủ: [danh sách commit](https://github.com/lethanhtrung95ee/ky-niem-cua-trung-va-chau/commits/main).

**01/01/2027**

- Trang **Cơ thể** có thêm **Xu hướng** (từng nhóm cơ mạnh lên hay yếu đi trong 4 tuần) và **Nên tập gì** (cơ nào mới tập cần nghỉ, cơ nào chưa đủ set trong 7 ngày, buổi nào hợp nhất lúc này; số set mục tiêu đổi được).
- Nút **Cơ thể** trong trang Workout: hình 3D mặt trước và mặt sau, bấm vào nhóm cơ để xem set nặng nhất, mức tạ trung bình mỗi set trong 7 ngày qua và lần tập gần nhất. Hình làm từ [human-muscle-rig](https://github.com/robin38n/human-muscle-rig) (CC BY 4.0).
- Trang **Workout** (chỉ hiện khi trình duyệt chọn Trung): đọc file export MacroFactor trong repo private `fitness-data/inbox`, gộp các file trùng ngày và lấy file mới nhất. Có lịch tập theo tuần, từng set của mỗi bài, số set mỗi nhóm cơ, đường tiến bộ, đổi kg/lb và sửa trọng lượng thanh đòn. Token cần thêm quyền đọc repo `fitness-data`.
- Bé mèo đi dạo ở cuối màn hình: có 7 bé, chọn hoặc tắt trong Cài đặt, kéo đi chỗ khác được. Hình của [emptyboat](https://emptyboat.itch.io/fantasy-tavern-catgirl-maid-npc-pack-7-characters-4-directions), để trong repo riêng tư (`pets/`) vì tác giả không cho chia sẻ lại file rời.
- Nút chuông "Có gì mới": người kia thêm hình, viết nhật ký, đặt tiêu đề hay bình luận thì hiện số, danh sách để bấm vào xem, và chữ "Mới" trên ngày đó. Xem rồi thì tự hết.
- Sửa lỗi mở hình của tháng có nhiều hình thì hình bị dời ra khỏi màn hình.
- Đầu trang xếp như thiệp cưới: tên hai đứa ở giữa, dưới là số ngày từ ngày đầu, mỗi bên là hình của một người với giờ ở nơi người đó. Tháng và năm nằm một dòng trên lịch; hai đầu hàng tháng là năm trước và năm sau. Chọn lịch theo giờ nước nào ở ngay trên các thứ. Dưới hình chỉ còn tiêu đề và ngày của chính hình đó; câu của ngày dời sang cột phải. Các nút không còn hộp nền, nền trang giữ màu thật của hình.
- Giao diện mới kiểu lịch treo tường: hình của tháng đứng riêng bên trái, tên tháng và câu của ngày nằm dưới hình, lịch không còn đè lên mặt người trong hình. Màu nền lấy từ chính tấm hình. Tháng chưa có hình thì nhìn lại tháng gần nhất có hình, thay cho cảnh vẽ. Chữ thường đổi sang Alegreya Sans.
- Chọn xem lịch theo giờ Mỹ hay giờ Việt Nam ở góc trên. Hôm nay, ngày và giờ của mọi việc đổi theo, tính cả daylight saving. Việc cả ngày cũng dời một ngày. Khi ghi việc thì chọn luôn giờ đó là giờ nước nào. Việc kéo qua nửa đêm hiện ở cả hai ngày.

**30/12/2026**

- Lịch trong ngày: bấm vào một ngày để thấy hai cột Trung và Châu theo giờ, bấm vào ô giờ trống để thêm việc, kéo khối việc để đổi giờ, kéo mép dưới để đổi giờ kết thúc. Mục này đóng mở được. Khung bên phải có lịch sắp tới theo từng ngày, gồm cả lễ và việc. Giờ hiện theo cả hai nơi. Chọn xem việc của cả hai hay một người ở góc trên lịch.
- Mỗi người có hình đại diện riêng, tự đưa lên. Chọn "Bạn là ai?" một lần, trình duyệt nhớ luôn, đổi lại trong **Cài đặt**. Hình nằm ở `avatars/` trong repo riêng tư `memories-2026`.

**26/12/2026**

- Ngày riêng của hai đứa hiện trên lịch mỗi năm, có trái tim hồng.
- Giao diện mới: chữ kiểu cuốn album, tên viết tay, lịch bớt viền, bấm vào hình thì hình phóng ra từ chính ô đó.

**25/12/2026**

- Chọn nhiều hình để xóa một lần. Hình biến mất ngay, việc xóa trên GitHub chạy ngầm.

**22/12/2026**

- Chuyển một hình, hoặc hết hình của một ngày, sang ngày khác.
- Tên mới: Kỷ niệm của Trung và Châu, repo và link app đổi theo. Icon mới kiểu chibi (`public/icon.svg`).
- App có tiếng Anh và tiếng Việt, đổi trong **Cài đặt**. Font tiêu đề mới, các khung thành kính mờ.
- Viết tiêu đề và nhật ký ngay lúc thêm hình. Xóa hết hình của một ngày. Chọn lại nhanh những nơi đã dùng.
- Khung bên phải giống nhau ở mọi tháng, thêm châm ngôn mỗi ngày.
- Bỏ chế độ sáng/tối. Hàng tháng thành ô hình, tháng chưa có hình có cảnh vẽ riêng, gộp các nút phụ vào **Cài đặt**.
- Dải hình trôi ngang ở tháng và năm. Ngày lễ đếm ngược.
- Ngày âm lịch trong ô, lễ lớn của Mỹ và Việt Nam.
- Tiêu đề, nhật ký, bình luận dùng chung cho cả ngày. Tìm địa điểm trên toàn thế giới.
- Bản đầu tiên: lịch tháng, thêm hình, lưu vào repo private, xuất ZIP.
