# Smart Timetable V3.1.5 – Sửa lưu chỉnh sửa sau đăng xuất

## Sửa lỗi
- Mỗi thao tác sửa/xóa tiết được đánh dấu `manualEdited` trong bản tuần IndexedDB.
- Khi đăng xuất, hệ thống không tự ghi đè giao diện bằng bản công bố cũ nếu tuần hiện tại có bản chỉnh sửa đã lưu trên thiết bị.
- Khi mở lại tuần, bản chỉnh sửa cục bộ tiếp tục được ưu tiên trên chính thiết bị đó, kể cả sau khi đăng xuất/đăng nhập lại.
- Bản gốc đã công bố trên máy chủ không bị tự ý thay đổi.
- Tăng APP_VERSION và Service Worker cache lên 3.1.5.

## Cách chia sẻ thay đổi cho mọi người
1. Đăng nhập quản trị và mở **Lịch Sử & So Sánh**.
2. Chọn tuần đã chỉnh sửa (bản này sẽ hiện là có trên máy và đã công bố nếu trùng tuần).
3. Bấm **Xuất gói công bố (.zip)**.
4. Giải nén gói; chép thư mục `weeks` vào `assets/data/` của dự án, ghi đè các file tuần tương ứng.
5. Push/deploy dự án lên GitHub Pages hoặc máy chủ đang dùng.

Lưu ý: IndexedDB chỉ lưu trên trình duyệt/thiết bị hiện tại. V3.1.5 giữ thay đổi qua thao tác đăng xuất trên cùng thiết bị; muốn các thiết bị khác nhận thay đổi thì vẫn phải xuất gói và triển khai dữ liệu công bố.
