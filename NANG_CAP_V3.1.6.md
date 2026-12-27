# Smart Timetable V3.1.6 – Nâng cấp nhận diện giáo viên buổi chiều

## Nguyên nhân đã xác định
V3.1.5 chỉ tự điền tên khi tìm được duy nhất giáo viên theo lớp + mã môn trong TKB giáo viên buổi sáng. Các ô TKB chiều chỉ có tên môn nhưng không có cặp lớp + môn tương ứng trong TKB sáng sẽ bị để trống. Bộ tách tên viết tắt cũng chưa hiểu một số dạng như “Thuỷ T”.

## Nâng cấp
- Mở rộng nhận diện tên viết tắt có chữ cái đầu không có dấu chấm: “Thuỷ T” có thể khớp “Trần Thị Thanh Thuỷ” khi ngữ cảnh môn/lớp xác nhận duy nhất.
- Đối chiếu theo thứ tự an toàn: lớp + môn; nếu không có, khối + môn khi chỉ có một giáo viên trong khối; cuối cùng toàn trường + môn khi chỉ có một giáo viên duy nhất.
- Không tự chọn khi có nhiều giáo viên cùng phù hợp. Tránh gán nhầm giáo viên.
- Các tiết chưa thể xác định (kể cả ô chiều chỉ ghi môn học) được đưa vào Cài Đặt → Gán tên giáo viên buổi chiều để quản trị viên chọn giáo viên.
- Quy tắc gán thủ công cho từng lớp + môn được lưu cả trong cấu hình `teacherAlias` và trong `sources.afternoon.teacherAliases` của dữ liệu tuần. Vì vậy quy tắc đi theo gói tuần khi xuất/công bố và có thể áp dụng trên thiết bị khác.
- Giữ phân biệt các hồ sơ trùng tên: Nguyễn Thị Minh NguyệtNN → Tiếng Trung (NN2); Nguyễn Thị Nhung → Lịch sử; Nguyễn Thị Nhung NN → Tiếng Anh. Không bỏ hậu tố NN khỏi tên định danh.
- Nâng APP_VERSION và Service Worker cache lên 3.1.6.

## Kiểm thử dữ liệu tuần 17
Đã chạy parser trên `tkb-giao-vien-T17.xlsx`, `tkb-lop-sang-T17.xls`, `TKB-Lop-Chieu-T17.xlsx`:
- 339 bản ghi TKB giáo viên; 700 bản ghi TKB lớp sáng; 510 ô/bản ghi TKB chiều được phân tích.
- Trong 280 tiết chiều không phải hoạt động chung, phiên bản trước nhận diện 164 giáo viên (58,6%).
- Sau nâng cấp, nhận diện tự động 194 tiết (69,3%); 86 tiết còn lại không có căn cứ duy nhất từ dữ liệu TKB giáo viên buổi sáng nên được đưa vào danh sách gán thủ công, không tự đoán.
- Đã kiểm tra `Thuỷ T` → `Trần Thị Thanh Thuỷ`; `NguyệtNN` + NN2 → `Nguyễn Thị Minh NguyệtNN`; môn Lịch sử của `Nguyễn Thị Nhung` và Tiếng Anh của `Nguyễn Thị Nhung NN` không bị gộp.
- Đã kiểm tra quy tắc gán thủ công `class:10A4|TOAN` có thể điền tên giáo viên đã chọn cho các tiết cùng lớp + môn.

## Cách sử dụng
1. Sao lưu bản hiện tại, giải nén V3.1.6 và thay mã nguồn dự án.
2. Triển khai lại, tải lại bằng Ctrl + F5; PWA cần mở lại khi có mạng để nhận Service Worker mới.
3. Nạp đủ ba nguồn của cùng tuần: TKB giáo viên sáng, TKB lớp sáng và TKB lớp chiều.
4. Mở Cài Đặt → Gán tên giáo viên buổi chiều. Với mỗi dòng “Chưa có tên GV · [lớp]”, chọn giáo viên đúng cho môn tương ứng rồi bấm “Lưu cách gán”.
5. Các quy tắc được lưu trực tiếp trong dữ liệu tuần, đồng thời lưu trong cấu hình quản trị. Khi công bố tuần, xuất gói tuần và triển khai theo quy trình hiện hành; quy tắc gán sẽ đi cùng gói tuần.

## Giới hạn cần hiểu đúng
Nếu TKB giáo viên buổi sáng không chứa bất kỳ tiết nào của một lớp + môn cụ thể, và nhiều giáo viên cùng dạy môn đó trong khối/toàn trường, không thể suy ra đúng người chỉ từ hai bảng dữ liệu hiện có. V3.1.6 đưa trường hợp đó ra để quản trị viên xác nhận thay vì tự gán sai.
