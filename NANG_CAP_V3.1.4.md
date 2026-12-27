# Smart Timetable V3.1.4 – Quản trị và hiệu chỉnh TKB

## Nâng cấp
- Giữ nguyên toàn bộ chức năng và sửa lỗi nhận diện/đối chiếu giáo viên của V3.1.3.
- Trong trang TKB Lớp, quản trị viên có thể sửa môn/giáo viên của một tiết ngay trên giao diện.
- Xóa một tiết riêng lẻ hoặc xóa toàn bộ lịch của một lớp trong một ngày.
- Khi xóa tiết, hệ thống xóa bản ghi lớp và chỉ xóa bản ghi TKB giáo viên có cùng lớp + thứ + tiết + mã môn tương ứng; dữ liệu buổi chiều cũng được xử lý theo lớp/tiết tương ứng.
- Khi xóa cả ngày của một lớp, hệ thống chỉ tác động đến đúng lớp và ngày đó trong cả ba nguồn.
- Có chức năng Hoàn tác lần chỉnh sửa gần nhất; lưu tối đa 10 trạng thái trước chỉnh sửa cho mỗi tuần trong IndexedDB.
- Chỉnh sửa được lưu vào dữ liệu tuần trên thiết bị quản trị, không ghi đè file Excel gốc.
- Nâng phiên bản ứng dụng và Service Worker lên 3.1.4 để làm mới cache.

## Cách dùng
1. Đăng nhập bằng tài khoản quản trị.
2. Mở TKB Lớp và chọn lớp/tuần cần xử lý.
3. Dùng biểu tượng bút ở từng tiết để sửa mã môn và họ tên giáo viên.
4. Dùng biểu tượng thùng rác để xóa riêng tiết; nút “Xóa TKB một ngày” để xóa cả ngày của lớp.
5. Dùng “Hoàn tác” để khôi phục thao tác gần nhất nếu cần.

Lưu ý:
- Khi sửa môn, nhập mã môn hợp lệ đang được hệ thống sử dụng (ví dụ TOAN, HOA, SU, ANH, TIN, NN2).
- Thao tác chỉnh sửa lưu cục bộ trên thiết bị quản trị. Muốn người xem trên các thiết bị khác nhận dữ liệu mới, cần xuất gói tuần đã chỉnh sửa trong “Lịch Sử & So Sánh” và cập nhật thư mục weeks trên máy chủ/GitHub theo quy trình công bố.
- Trước khi nâng cấp, sao lưu thư mục dự án và dữ liệu tuần. Không dùng “Xóa toàn bộ dữ liệu” để xử lý một tiết sai.
- TKB giáo viên chỉ bị xóa khi khớp đúng lớp, ngày, tiết và môn; hệ thống không xóa các tiết khác của giáo viên.
