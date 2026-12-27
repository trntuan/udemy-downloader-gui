# Tải một khóa lên Google Drive và mở lại để học

> **Nhắc khi tải và kiểm tra** – Đếm đủ từng bài theo mục lục, kể cả bài đọc và thực hành. Bước kiểm tra tự động hiện chưa xác nhận đủ nội dung ngoài video. Hãy đối chiếu thêm trước khi báo hoàn tất.

Hướng dẫn cho macOS. Các đường dẫn dưới đây dùng vị trí cài đặt trên máy đã thử. Nếu chuyển máy, thay thư mục dự án và thư mục dữ liệu người dùng tương ứng.

**Dùng hằng ngày** · Mở [Tải khóa học](/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/Tải%20khóa%20học.command) trong Finder. Khi đã cài [engine chạy nền](/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/docs/ENGINE-VI.md), lối mở này vào hàng đợi. Bấm **Mở Udeler** để dùng giao diện tải trực tiếp từng bài. Có thể tạo alias trong Finder nếu muốn mở từ màn hình chính. Nếu ứng dụng đang chuyển dữ liệu, chờ lượt đó hoàn tất trước khi đổi khóa.

## 1. Chuẩn bị

- Git, Node.js 24, npm, rclone và mạng ổn định. Đã thử với Node.js 24.13.1 và rclone 1.76.1. Electron được cài theo phiên bản khóa trong dự án.
- Tài khoản Udemy có quyền học và lưu học liệu, tên khóa chính xác, tên tổ chức nếu dùng Udemy Business. Kiểm tra quyền lưu riêng trước khi tải. Nguồn phát MP4 không tự xác nhận quyền sao lưu.
- Một kết nối Google Drive riêng trong rclone. Khi mở từ Finder, tên kết nối mặc định là `udemypro`. Nếu dùng tên khác, đặt GDRIVE_REMOTE trong Terminal và mở bằng lệnh ở dưới. Nếu chưa có, chạy `rclone config`, chọn Google Drive và đăng nhập bằng trình duyệt. Chọn đúng tài khoản, tạo thư mục Udemy rồi tạo Courses bên trong. Đặt tên kết nối bằng biến GDRIVE_REMOTE. Kiểm tra dung lượng trước khi chạy.
- Chỉ cần cài phụ thuộc lần đầu hoặc khi thay đổi phiên bản. Lệnh npm ci thay thế các phụ thuộc đã cài nên chạy khi ứng dụng đã đóng.

```zsh
cd /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui
node --version
rclone version
npm ci
npm test
rclone listremotes
export GDRIVE_REMOTE="udemypro"
rclone about "${GDRIVE_REMOTE}:"
rclone lsd "${GDRIVE_REMOTE}:Udemy/Courses"
```

## 2. Chọn cách chạy

**Một video.** Mở [Udeler Drive](/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/Udeler%20Drive.command). Đăng nhập, chọn **Chọn một video**. Đóng hộp chọn để chỉ kiểm kê hoặc chọn một bài và kiểm tra thông tin trước khi tải. Khi thử nguồn mới, nên mở lại bài đầu trên Drive và tua tới giữa video.

**Cả khóa từ danh sách.** Mở [Udeler Drive](/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/Udeler%20Drive.command) rồi bấm **Tải cả khóa lên Drive** trên thẻ khóa học. Chọn tải ngay hoặc sau 5 hay 15 phút. Có thể chọn **Hủy hẹn** hoặc **Tải ngay** khi đồng hồ đang đếm ngược. Lịch hẹn chỉ tồn tại trong lúc ứng dụng đang mở. Giữ cửa sổ mở, máy có mạng và không gập nắp. Sau hai tệp đã xác minh trong mỗi phần, ứng dụng ước tính thời gian còn lại theo tốc độ trung bình của phần đó. Khi xong, bấm **Mở mục lục học** hoặc **Về danh sách khóa**.

**Cả khóa bằng lệnh riêng.** Thoát phiên Electron đang rảnh trước khi đổi khóa. Nếu còn một phiên đang chạy, lệnh mở lần hai chỉ đưa cửa sổ cũ lên trước. Trong cửa sổ dòng lệnh đã chọn kết nối Drive, chạy đoạn dưới. Thay tên khóa và tên tổ chức bằng thông tin thực tế. Với tài khoản cá nhân dùng www. Lệnh bắt đầu chuyển ngay sau khi xác thực.

```zsh
UDELER_ORGANIZATION="ten-to-chuc" \
UDELER_COURSE_TITLE="Tên đầy đủ của khóa học" \
"/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/Udeler Drive.command"
```

Có thể lưu lệnh riêng bên ngoài Git để mở lại từ Finder. UDELER_COURSE_FOLDER là mã thư mục tùy chọn cho nút mở Drive. Biến này chỉ tạo liên kết, không quyết định nơi ghi. Phiên đăng nhập lưu riêng theo tổ chức. Đăng xuất sẽ xóa phiên đang dùng.

Giữ máy thức và cửa sổ mở trong lúc tải. Dữ liệu đi qua RAM và dùng cả đường truyền tải xuống lẫn tải lên. Không cần đặt thư mục video tạm trên Mac, cài Whisper hay cấu hình dịch vụ phân tích để chuyển tệp.

## 3. Kiểm tra kết quả

1. Xem riêng số video, phụ đề, tài liệu và lỗi. Mốc 100% của một video vẫn còn bước xác minh. Tệp hoàn tất khi kích thước và MD5 khớp trên Drive.
2. Tìm trên Drive theo tên khóa → Chương → Bài. Số bài tính cả bài đọc và thực hành. Ví dụ video thứ hai có thể là Bài 04. Các bài chỉ xem trực tuyến không nhất thiết có thư mục riêng.
3. Mở [thư mục mục lục cá nhân](/Users/dev/Library/Application%20Support/Udeler/direct) trong Finder. Chọn trang HTML bắt đầu bằng “Mục lục”, gõ từ khóa không dấu, bấm **Xem video**. Tải lại trang sau khi có thêm bài. Cần mạng và tài khoản Drive có quyền xem.
4. Chạy lệnh list để tìm mã thực tế, rồi thay các mã ví dụ bên dưới. Dùng cùng GDRIVE_REMOTE với lúc tải. Lệnh verify chỉ đọc, so ID, kích thước, MD5 và liên kết video, tài liệu với biên nhận. Lệnh trả mã thoát khác 0 khi không khớp. Kiểm tra này không thử phát video. Mở thử bài đầu, giữa và cuối để kiểm tra phát và tua.

```zsh
cd /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui
node /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/study.js list
node /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/study.js show C123
node /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/study.js verify C123
```

Nếu có phụ đề VTT đã xác minh, dùng `node /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/study.js read C123-L456 180 300` trong cùng thư mục để đọc đoạn từ giây 180 tới 300. Mỗi lần tối đa 600 giây. Không có phụ đề thì ghi rõ trạng thái, chưa có bước tự chép lời.

## 4. Khi gặp lỗi

| Dấu hiệu | Cách kiểm tra |
|---|---|
| Đăng nhập thành công nhưng tìm khóa báo HTTP 500 | Kiểm tra từ khóa đứng trước số kết quả trong fetchSearchCourses. Khi tìm kiếm lỗi máy chủ, ứng dụng thử 25 khóa gần đây. Đối chiếu tên chính xác và tài khoản nếu không có kết quả duy nhất. |
| Có mục lục nhưng không thấy video | Phân biệt download_urls với stream_urls và media_sources. Kiểm tra MP4 ngay cả khi danh sách tải trống. HLS, DRM và nguồn bị đánh dấu không cho tải không được chuyển bằng luồng MP4 này. |
| Đứt mạng hoặc liên kết hết hạn | Chọn Thử lại hoặc chạy lại cùng khóa. Ứng dụng đối chiếu biên nhận và bỏ qua tệp còn khớp. Bài dở truyền lại từ đầu. Kiểm tra khi có lỗi 401 hoặc 403 kéo dài. |
| Xung đột hoặc sai MD5 | Giữ bản đang có. So sánh ID, tên, dung lượng và phiên bản nguồn trước khi đổi tên hoặc thay thế. Tránh đổi tên thư mục giữa lượt tải. |
| Thay máy hoặc thay tên bài | Giữ bản sao riêng của mục lục, bảng tên và biên nhận. Đổi tên trên Drive cần đồng bộ bảng tên rồi kiểm tra lại ID và MD5. Tránh đưa dữ liệu này vào Git. |

## 5. Bàn giao

Ghi số chương, video đã xác minh trên tổng số, tệp đính kèm, phụ đề, dung lượng, mục chỉ xem trực tuyến và lỗi còn lại. Đợt thử trên Mac có 8 chương, 27 video 720p, 8 tệp đính kèm và 2.732.198.306 byte. Không có phụ đề. Tám bài đọc và một bài thực hành được liệt kê riêng. Đây là số đo của lần thử, không phải giới hạn cho khóa mới.

Trước khi commit, chạy kiểm thử, kiểm tra thay đổi đã chọn và loại trừ video, phụ đề, dữ liệu phiên, cấu hình rclone, liên kết tạm, ID tài khoản và biên nhận riêng.
