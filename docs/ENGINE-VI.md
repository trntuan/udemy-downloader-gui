# Hàng đợi tải Udemy trên macOS

> **Nhắc khi tải và kiểm tra** – Đếm đủ từng bài theo mục lục, kể cả bài đọc và thực hành. Bước kiểm tra tự động hiện chưa xác nhận đủ nội dung ngoài video. Hãy đối chiếu thêm trước khi báo hoàn tất.

## Dùng hằng ngày

Mở [Tải khóa học](/Users/dev/workspace-mac/udemy/Tải%20khóa%20học.command). Cửa sổ hàng đợi dùng danh sách khóa đã đồng bộ gần nhất.

1. Bấm **Mở Udeler** để đăng nhập nếu chưa có phiên. Khi cần cập nhật, bấm **Làm mới danh sách**. Việc đồng bộ cũng chạy theo lượt.
2. Chọn khóa có quyền lưu, chọn thời điểm sớm nhất để bắt đầu rồi bấm **Thêm vào hàng đợi**. Lặp lại nếu muốn xếp thêm khóa. Nếu có hai khóa trùng tên, kiểm tra ID với lệnh liệt kê trước khi tải.
3. Có thể đóng cửa sổ hàng đợi và chat. Khi chuyển dữ liệu, giữ Mac có mạng và không gập nắp. Nếu máy ngủ, tác vụ đến hạn có thể chạy muộn. Dịch vụ kiểm tra hàng đợi mỗi 30 giây và sau khi đăng nhập macOS.
4. **Tạm dừng** áp dụng cho hàng đợi. Tệp đang chuyển được xử lý xong trước khi dừng. Có thể hủy tác vụ đang chờ. **Tiếp tục** kích hoạt lại hàng đợi và các tác vụ đang chờ xác thực sau khi bạn đăng nhập lại.
5. **Kiểm tra Drive** đối chiếu biên nhận, kích thước, MD5 và liên kết. **Mở mục lục** mở trang tìm kiếm cục bộ. Dùng tài khoản Drive có quyền xem để mở video.

Các lượt cũ đã khởi chạy độc lập được hiển thị riêng theo báo cáo gần nhất. Chúng có thể tiếp tục chạy khi hàng đợi mới tạm dừng. Không xếp thêm cùng khóa đang chạy. Kiểm tra thời điểm cập nhật nếu cửa sổ cũ đã đóng bất thường.

## Từ dòng lệnh hoặc chat

Ví dụ dùng mã minh họa. Thay số bằng kết quả từ danh sách. Thêm `--json` để đọc dữ liệu máy xử lý được. Dùng `--org` và `--remote` nếu cần chọn tổ chức và kết nối khác. Biên nhận cục bộ dùng ID khóa, nên kiểm tra đích trước khi đổi Drive.

```zsh
udemy doctor
udemy ui
udemy sync
udemy status --json
udemy list --online
udemy list
udemy download --course 123 --delay 15
udemy pause
udemy resume
udemy cancel --job 6
udemy verify --course 123 --queue
udemy open --course 123
udemy analyze --course 123
udemy read --course 123 --lesson 456 --from 180 --to 300
```

- `sync` làm mới danh mục qua phiên Electron. `list --online` đọc bản đồng bộ đó. `list` đọc các khóa đã kiểm kê trên máy.
- `download` lưu yêu cầu xuống hàng đợi. Mã tác vụ trả về chỉ xác nhận đã xếp lịch. Kiểm tra kết quả bằng `status`. Thời gian chờ tính bằng phút. Không thêm một bản sao nếu cùng khóa đã chờ hoặc đang tải.
- `verify` chạy ngay nếu bỏ `--queue`. Một bài bị thiếu hoặc khác MD5 sẽ hiện trong danh sách sai lệch. Kiểm tra này không thay việc mở thử trình phát Drive.
- `analyze` kiểm kê nguồn có thể phân tích theo bài. `read` trích phụ đề VTT tối đa 600 giây mỗi lần. Chưa có chức năng tự chép lời, nhận diện slide hoặc gửi nội dung đi phân tích.

## Cài lại và xử lý sự cố

Dùng Node.js 24, Electron theo bản khóa của dự án và rclone đã kết nối Drive. Chỉ chạy npm ci trong bản cài mới hoặc sau khi ứng dụng và các lượt tải đã dừng.

```zsh
cd /Users/dev/workspace-mac/udemy/local/udemy-downloader-gui
npm ci
npm test
npm run engine:install
/Users/dev/.local/bin/udemy doctor
```

Trình cài tạo [lệnh udemy](/Users/dev/.local/bin/udemy) và [tác vụ đăng nhập macOS](/Users/dev/Library/LaunchAgents/local.udeler.queue.plist) cho tài khoản hiện tại. Nếu thay vị trí dự án hoặc phiên bản Node, chạy lại lệnh cài khi hàng đợi rảnh. Có thể gỡ bằng `npm run engine:remove` khi không có tác vụ chạy. Thao tác này giữ lại dữ liệu máy và Drive.

- [Trạng thái hàng đợi](/Users/dev/Library/Application%20Support/Udeler/engine) lưu riêng bằng SQLite. [Mục lục và biên nhận](/Users/dev/Library/Application%20Support/Udeler/direct) ở ngoài Git. Phiên xác thực do Electron quản lý.
- Sau gián đoạn, tác vụ được chạy lại và kiểm tra từng biên nhận. Tệp chưa hoàn tất được truyền lại từ đầu. Một số lỗi kết nối được thử lại sau 30, 60 và 120 giây. Nếu gặp trạng thái login, mở Udeler để xác thực rồi tiếp tục.
- Trạng thái partial báo còn mục cần đối chiếu. Video được bảo vệ hoặc thiếu nguồn phù hợp không được tính là tải thành công. Không xóa hay ghi đè bản khác checksum để giải quyết xung đột.
