# Smart Timetable V3.1.3 – Đối chiếu giáo viên liên buổi

## Nội dung nâng cấp
- Giữ nguyên bộ sửa TKB chiều của V3.1.2: nhận diện tên môn nguyên vẹn, hoạt động chung và đối chiếu giáo viên theo lớp + môn.
- Hỗ trợ hai hồ sơ giáo viên trùng tên gốc nhưng khác hậu tố `NN`:
  - `Nguyễn Thị Nhung` → Lịch sử (`SU`).
  - `Nguyễn Thị Nhung NN` → Tiếng Anh (`NN`).
  - `Nguyễn Thị Minh Nguyệt` → Sinh học (`SINH`).
  - `Nguyễn Thị Minh NguyệtNN` → Tiếng Trung (`NN2`).
- Hậu tố `NN` chỉ được bỏ qua trong phép so khớp tên viết tắt; tên định danh gốc vẫn được giữ nguyên trong hồ sơ và giao diện.
- Khi TKB chiều ghi `NhungNN` hoặc `NguyệtNN`, ưu tiên đúng hồ sơ giáo viên có hậu tố `NN`.
- Mở rộng gợi ý môn `NN` để bao gồm cả `NN` và `NN2`, không gộp hai mã môn.

## Kiểm thử
- Đã kiểm thử tình huống hai giáo viên Nguyễn Thị Nhung: `ANH - NhungNN` khớp `Nguyễn Thị Nhung NN`; `SU - Nhung` khớp `Nguyễn Thị Nhung`.
- Đã kiểm thử `TRUNG - NguyệtNN` khớp `Nguyễn Thị Minh NguyệtNN`.
- Đã chạy lại dữ liệu tuần 17 được đóng gói: các tiết Tiếng Anh, Lịch sử, Tiếng Trung có tên viết tắt liên quan được đối chiếu đúng theo mã môn và danh tính.
- Phiên bản ứng dụng và Service Worker được nâng lên `3.1.3` để làm mới cache.

## Triển khai
Sao lưu bản đang chạy, giải nén gói này, thay toàn bộ mã nguồn dự án, triển khai lại lên máy chủ và tải lại trang bằng `Ctrl + F5`. Nếu cài PWA, mở ứng dụng khi có mạng để Service Worker mới cập nhật.
