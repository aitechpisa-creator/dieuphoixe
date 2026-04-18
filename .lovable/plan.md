

## Ứng dụng Ghép Xe Giáo Viên

### Tổng quan
Xây dựng ứng dụng ghép xe cho giáo viên với 3 giao diện: Giáo viên, Điều phối, Admin. Dữ liệu lưu trong localStorage, chọn vai trò không cần đăng nhập.

### Dữ liệu mẫu

**Tuyến đường:** Hạ Long → Cẩm Phả, Cẩm Phả → Hạ Long, Hạ Long → Bãi Cháy, Bãi Cháy → Hạ Long, Hạ Long → Uông Bí, Uông Bí → Hạ Long, Hạ Long → Bãi Cháy → Uông Bí, Uông Bí → Bãi Cháy → Hạ Long

**Giáo viên:** Huy, Lâm, Nhung, Vi, Hà, Sơn, Long, Hằng, Mai, Phong

**Xe & Tài xế:** BYD 7 chỗ (Chú Minh), Herio 5 chỗ (Chú Thư), VF 7 5 chỗ (Chú Đang)

### Cấu trúc file

1. **`src/data/initialData.ts`** - Dữ liệu mẫu ban đầu (GV, xe, tài xế, tuyến đường)
2. **`src/contexts/AppContext.tsx`** - Context quản lý state toàn app, đọc/ghi localStorage
3. **`src/pages/Index.tsx`** - Màn hình chọn vai trò (3 nút lớn)
4. **`src/pages/TeacherView.tsx`** - Giao diện giáo viên: chọn tên, tuyến đường, giờ, ghi chú, xem chuyến có sẵn & nút Tham Gia
5. **`src/pages/CoordinatorView.tsx`** - Giao diện điều phối: bảng danh sách đặt xe, gộp nhóm theo tuyến/thời gian, phân xe
6. **`src/pages/AdminView.tsx`** - Giao diện admin: CRUD giáo viên, tài xế, xe, tuyến đường
7. **`src/components/TripCard.tsx`** - Card hiển thị 1 chuyến xe (tuyến, thời gian, danh sách người, số chỗ trống)
8. **`src/components/BookingForm.tsx`** - Form đặt xe cho giáo viên
9. **`src/App.tsx`** - Thêm routes cho các trang

### Logic ghép xe
- Khi GV đặt xe, hệ thống tìm chuyến cùng tuyến + cùng khung giờ (trong 30 phút)
- Nếu có chuyến trống chỗ → hiển thị nút "Tham Gia"
- Nếu không → tạo chuyến mới
- Số người không vượt quá số chỗ ngồi (trừ tài xế)

### Giao diện
- Thiết kế modern với Tailwind, card-based layout
- Màu sắc phân biệt theo vai trò (xanh dương GV, cam điều phối, tím admin)
- Responsive, tiếng Việt toàn bộ
- Badge hiển thị số chỗ trống, trạng thái chuyến xe

