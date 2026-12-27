# Nâng cấp nhận diện TKB lớp buổi chiều – v3.1.2

## Phạm vi
- Sửa bộ phân tích TKB buổi chiều trong `js/data-loader.js`.
- Đồng bộ giáo viên cho tiết chính khóa buổi chiều bằng bảng TKB giáo viên.
- Hiển thị dấu hiệu phân biệt giáo viên được đối chiếu tự động trên trang TKB lớp.
- Cập nhật dữ liệu tuần 17 đã phân tích trong `assets/data/weeks/2026-2027_HK1_T17.json`.
- Tăng phiên bản ứng dụng và cache Service Worker lên `3.1.2`.

## Logic mới
1. Các tên môn chính khóa như `Hoa hoc`, `Vat ly`, `Tin hoc`, `GD Thể chất`, `HĐ TNHN` được giữ nguyên là tên môn; không tách từ cuối thành tên giáo viên.
2. Các ô có tên giáo viên tường minh như `HSG QG Toan - Thuỷ T`, `GDĐP Hường`, `Hóa CK Hồng` vẫn được phân tích theo cấu trúc riêng.
3. Các nội dung `HỌC BÙ CHÍNH KHÓA`, `HỌC TẠI PHÒNG TH...`, `NGHỈ LỄ...`, lịch thi và sinh hoạt được nhận diện là hoạt động/sự kiện, không tính nhầm thành môn học.
4. Với tiết chính khóa buổi chiều không ghi tên giáo viên, hệ thống tra trong TKB giáo viên theo cặp **lớp + mã môn**. Chỉ tự điền khi tìm được đúng một giáo viên; nếu không có hoặc có nhiều ứng viên thì để trống, không đoán.
5. Giáo viên được suy ra theo cặp lớp + môn có thuộc tính `teacherInferred` và được chú thích “Đối chiếu TKB giáo viên” trong TKB lớp.

## Kiểm thử với dữ liệu tuần 17
- Đọc được 3 nguồn: TKB giáo viên, TKB lớp buổi sáng, TKB lớp buổi chiều.
- Tổng bản ghi sau chuẩn hóa: 1.210.
- Số tiết giảng dạy sau khi loại sự kiện: 630.
- Bản ghi buổi chiều: 510; trong đó 280 tiết môn học và 230 bản ghi hoạt động/sự kiện.
- Trong 280 tiết môn học buổi chiều, 164 tiết có giáo viên (156 tiết được đối chiếu duy nhất từ TKB giáo viên, 8 tiết có tên giáo viên ghi trực tiếp trong TKB chiều); 114 tiết chưa có dữ liệu giáo viên tương ứng nên để trống; 2 tiết còn lại giữ nguyên tên viết tắt trong file chiều vì chưa khớp được họ tên đầy đủ.
- Đã kiểm tra cú pháp 18 tệp JavaScript, không phát hiện lỗi.

## Cập nhật lên máy chủ
1. Sao lưu phiên bản đang chạy.
2. Giải nén gói nâng cấp, thay thế toàn bộ thư mục dự án hiện tại bằng thư mục `tkblqd2026-main` trong gói.
3. Đẩy toàn bộ thay đổi lên máy chủ/GitHub như quy trình triển khai hiện tại.
4. Mở lại ứng dụng, tải cứng trang (Ctrl + F5). Service Worker đã tăng cache version nên trình duyệt sẽ tạo cache mới.
5. Chọn tuần 17 và kiểm tra trang TKB một số lớp có tiết chiều. Nếu máy đang lưu tuần 17 cũ trong bộ nhớ cục bộ, nạp lại 3 file TKB tuần 17 để thay dữ liệu cũ bằng dữ liệu đã phân tích mới.

## Lưu ý về dữ liệu giáo viên
File `tkb-giao-vien-T17.xlsx` được cung cấp chỉ có sheet “SÁNG”. Vì vậy hệ thống chỉ có thể đối chiếu giáo viên buổi chiều khi cùng lớp và cùng môn đã xuất hiện trong bảng giáo viên. Các trường hợp không có dữ liệu tương ứng vẫn để “Chưa có GV”; không suy diễn từ giáo viên dạy lớp khác.
