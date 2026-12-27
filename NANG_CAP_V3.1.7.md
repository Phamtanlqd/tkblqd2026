# Smart Timetable V3.1.7 – Teacher Identity Engine & Cross-week Matching

## Mục tiêu
Nâng cấp nhận diện giáo viên cho các tiết chính khóa buổi chiều không ghi tên giáo viên, bằng cách kết hợp TKB giáo viên của tuần đang tra cứu với lịch sử phân công ổn định từ các tuần 13–16.

## Dữ liệu lịch sử đã tích hợp
Nguồn: `tkb-giao-vien-T13.xlsx`, `tkb-giao-vien-T14m.xlsx`, `tkb-giao-vien-T15m.xlsx`, `tkb-giao-vien-T16.xlsx`.

- Đã chuẩn hóa 385 cặp lớp–môn từng xuất hiện trong bốn tuần.
- Chỉ đưa vào danh mục tự động 362 cặp lớp–môn có cùng một giáo viên nhất quán qua ít nhất hai tuần và không có xung đột trong dữ liệu tuần.
- 23 cặp còn lại không đủ ổn định hoặc có xung đột nên không được dùng để tự gán.
- Có 2 quy tắc khối–môn đủ điều kiện duy nhất; đây chỉ là lớp dự phòng sau đối chiếu lớp–môn.
- Danh sách hồ sơ giáo viên kèm môn/lớp đã dạy cũng được tích hợp để hỗ trợ phân giải tên viết tắt.

## Logic nhận diện mới
Thứ tự ưu tiên:
1. Quy tắc gán thủ công của quản trị viên.
2. TKB giáo viên của tuần hiện tại: đúng lớp + mã môn.
3. Lịch sử ổn định tuần 13–16: đúng lớp + mã môn, chỉ khi tuần hiện tại không có cặp này.
4. TKB giáo viên tuần hiện tại: cùng khối + mã môn nếu duy nhất.
5. Lịch sử ổn định: cùng khối + mã môn nếu duy nhất.
6. TKB giáo viên tuần hiện tại: toàn trường + mã môn nếu duy nhất.
7. Nếu không đủ căn cứ duy nhất thì để trống và yêu cầu quản trị viên xác nhận.

Dữ liệu tuần hiện tại luôn có quyền ưu tiên. Lịch sử không ghi đè một cặp lớp–môn đã được phân công khác trong tuần hiện tại. Không suy đoán khi có nhiều ứng viên.

## Teacher Identity
- Bổ sung `teacherIdentityId` theo cấu trúc `tên_chuẩn|mã_môn` cho các tiết chiều đã nhận diện.
- Không dùng riêng họ tên làm khóa duy nhất.
- Không xóa hậu tố `NN`/`NN2` khỏi hồ sơ; Tiếng Anh (`NN`) và Tiếng Trung (`NN2`) vẫn là hai mã môn khác nhau.
- Các tên trùng nhau được phân giải bằng mã môn, lớp và lịch sử phân công; tên hiển thị vẫn theo dữ liệu nguồn.

## Hiển thị
Các tiết được nhận diện từ lịch sử có chú thích riêng:
- “Đối chiếu lịch sử ổn định: cùng lớp + môn (tuần 13–16)”
- “Đối chiếu lịch sử ổn định: cùng khối + môn (tuần 13–16)”

## Triển khai
1. Sao lưu toàn bộ bản đang chạy và dữ liệu tuần.
2. Giải nén gói V3.1.7, thay toàn bộ thư mục dự án bằng thư mục `tkblqd2026-main`.
3. Push/deploy như quy trình hiện tại.
4. Tải lại bằng `Ctrl + F5`; PWA cần mở lại khi có mạng để nhận Service Worker mới.
5. Nạp lại TKB giáo viên, TKB lớp sáng và TKB lớp chiều của tuần cần tra cứu để áp dụng thuật toán mới.
6. Kiểm tra các tiết có nhãn “Đối chiếu lịch sử ổn định”; những trường hợp còn thiếu hoặc mâu thuẫn tiếp tục nằm trong Cài đặt → Gán tên giáo viên buổi chiều.

## Kiểm thử kỹ thuật
- Đã kiểm tra cú pháp JavaScript cho toàn bộ mã nguồn.
- Đã kiểm tra cấu trúc danh mục lịch sử: 362 cặp lớp–môn ổn định, 25 cặp không đủ căn cứ được loại khỏi tự động gán.
- Chưa thể khẳng định tỷ lệ nhận diện mới trên tuần 17 nếu chưa chạy lại bộ ba tệp TKB tuần 17 qua bản V3.1.7 trong môi trường ứng dụng hoàn chỉnh.
