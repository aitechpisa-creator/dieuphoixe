# Kế hoạch triển khai (mục 1–4)

Tài liệu này mô tả thứ tự công việc, file liên quan và tiêu chí hoàn thành cho các yêu cầu: luồng giáo viên / điều phối, màn đặt xe, lịch xe sau publish, và giáo viên không có trong quản trị vẫn đặt xe + đồng bộ Supabase.

---

## Điều kiện tiên quyết

| Việc | Ghi chú |
|------|---------|
| `.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (đã có mẫu trong `.env.example`). |
| SQL | Chạy `supabase/schema.sql` trên project Supabase. |
| Khởi động lại dev server | Sau khi sửa env: `npm run dev`. |

---

## Mục 1 — Mặc định vào giáo viên: tên + SĐT → đặt xe; từ khóa → chỉ điều phối; ẩn điều phối với GV

### Mục tiêu

- Route mặc định (`/` hoặc `/teacher`) hiển thị **bước nhập** (tên + SĐT) trước khi vào UI đặt xe.
- Nếu nhập **từ khóa điều phối** (ví dụ chuỗi cố định `admin` hoặc `dieu-phoi`, cần chốt trong code/constants) → `setCurrentRole('coordinator')` → điều hướng **`/coordinator`** (không cần `/admin`).
- Người dùng thường (GV): sau khi nhập hợp lệ → lưu session GV (xem mục 4) → vào màn đặt xe.
- **Không** hiển thị nút “Chuyển vai trò” / link tới `/select-role` cho GV; chỉ điều phối vào được qua từ khóa (và có thể giữ route `/coordinator` được bảo vệ bằng role như hiện tại).

### File / chỗ chạm

- `src/App.tsx` — điều chỉnh redirect `/` → màn gate thay vì thẳng `TeacherView` nếu chưa có session.
- `src/lib/role.ts` — có thể thêm helper: `getCoordinatorGateSecret()` hoặc hằng số trong `src/config/app.ts` (mới).
- Form nhập tên/SĐT nhúng trong `TeacherView` (không còn màn gate toàn trang); nút Điều phối + mật khẩu.
- `src/pages/Index.tsx` — thu hẹp: chỉ dùng nội bộ / ẩn khỏi GV, hoặc xóa link công khai.

### Tiêu chí xong

- [x] Vào app lần đầu thấy form tên + SĐT (điều phối không thấy nếu không biết từ khóa).
- [x] Nhập đúng từ khóa → vào `/coordinator`, `localStorage` role = coordinator.
- [x] GV sau khi nhập → vào đặt xe, không thấy lối tắt sang điều phối.

---

## Mục 2 — Màn đặt xe: xem chuyến đã tạo, tham gia hoặc đặt mới

### Mục tiêu

- GV thấy **các chuyến trong ngày đang chọn** (đã có logic `dayTrips` / `otherPeoplesTrips` trong `TeacherView.tsx`).
- Có thể **tham gia** chuyến có chỗ / **tạo đặt mới** (booking → tạo/ghép trip theo logic `AppContext` hiện có).
- Dữ liệu đến từ **state đã đồng bộ Supabase** (mục 5 kỹ thuật bên dưới).

### File / chỗ chạm

- `src/pages/TeacherView.tsx` — sau gate, đảm bảo `selectedTeacherId` gắn với GV vừa nhập; copy rõ nhãn “Chuyến có thể tham gia” / “Đặt chuyến mới”.
- `src/contexts/AppContext.tsx` — `addBooking`, `joinTrip` giữ nguyên hành vi; kiểm tra sync sau mỗi thay đổi.

### Tiêu chí xong

- [x] Đổi ngày → lọc đúng chuyến/booking theo ngày (timezone VN nhất quán).
- [ ] Hai tab/máy khác nhau (cùng Supabase) thấy cùng chuyến sau vài giây (sau debounce sync / F5) — kiểm tra thực tế.

---

## Mục 3 — Cửa sổ “Lịch xe” (GV), **sau khi publish**

### Mục tiêu

- Tab hoặc route ví dụ `/teacher/lich` hoặc section trong `TeacherView`: đọc **`fetchLatestPublishedSchedule(dateKey)`** từ `src/integrations/supabase/publishSchedule.ts`.
- Hiển thị nội dung từ `PublishedSchedulePayloadV1` (chuyến trong ngày, booking, v.v.) — **read-only**.
- Nếu chưa có bản publish cho ngày → thông báo rõ: “Điều phối chưa gửi lịch”.

### File / chỗ chạm

- `src/integrations/supabase/publishSchedule.ts` — đã có `fetchLatestPublishedSchedule`; có thể thêm loading/error UI.
- `src/pages/CoordinatorView.tsx` — đảm bảo có hành động **Publish** gọi `publishScheduleToSupabase` với `dateKey` đúng (đã có thì chỉ cần khớp `dateKey` với ngày GV chọn).

### Tiêu chí xong

- [ ] Sau khi điều phối publish ngày X, GV mở “Lịch xe” ngày X thấy đúng snapshot — kiểm tra thực tế.
- [x] Trước publish → không hiển thị dữ liệu “như điều phối” (hoặc chỉ empty state).

---

## Mục 4 — GV không có trong quản trị: vẫn đặt xe; tên + SĐT hiện ở điều phối

### Mục tiêu

- Khi GV nhập **tên + SĐT** lần đầu: **tìm** `teachers` theo SĐT (chuẩn hóa số) hoặc tạo bản ghi mới `{ id: uuid, name, phone }`.
- Booking luôn dùng `teacher_id` trỏ tới bản ghi đó → FK `bookings.teacher_id` thỏa schema hiện tại.
- Điều phối thấy tên/SĐT qua danh sách giáo viên / booking như GV trong admin.

### File / chỗ chạm

- `src/data/initialData.ts` — không bắt buộc sửa seed; ưu tiên dữ liệu từ Supabase sau bootstrap.
- `src/contexts/AppContext.tsx` hoặc helper mới `src/lib/teacherSession.ts`:
  - `resolveOrCreateTeacher({ name, phone })` → cập nhật `state.teachers` + rely `syncSnapshot` để upsert bảng `teachers`.
- Lưu session: `localStorage` key ví dụ `carpoolTeacherSession` → `{ teacherId, name, phone }` để F5 không nhập lại (tùy chọn; user đã nói “nhập tên là đủ” cho identity — có thể chỉ lưu session trong phiên để giảm ma sát).

### Tiêu chí xong

- [x] GV mới (không có trong seed admin) đặt xe thành công (luồng `ensureTeacherProfile`).
- [ ] Trên Supabase: bảng `teachers` có hàng mới; `bookings` có `teacher_id` đúng — xác nhận trên Dashboard.
- [ ] Coordinator thấy tên/SĐT trong UI tương ứng.

---

## Mục 5 — Kỹ thuật: dữ liệu không mất; đồng bộ theo ngày (Supabase)

### Vấn đề thường gặp

- Chưa có `.env.local` hoặc chưa restart Vite → không gọi được Supabase.
- Debounce 500ms: đóng tab quá nhanh có thể chưa sync — có thể bổ sung `beforeunload` flush hoặc giảm debounce / sync từng mutation (tăng dần).
- `replaceTable` trong `repository.ts`: hai client cùng sửa có thể ghi đè — sau này có thể dùng realtime hoặc chỉ upsert từng entity.

### Việc nên làm theo thứ tự

1. Xác nhận trên Dashboard: sau thao tác trên app, bảng `bookings` / `trips` / `teachers` có dữ liệu.
2. Nếu thiếu: mở DevTools → Network/Console lỗi Supabase; kiểm tra RLS (schema hiện cho phép anon full — đủ cho giai đoạn này).
3. (Tùy chọn) Thêm cột **`trip_date`** (date) cho `trips` nếu nghiệp vụ “chuyến thuộc ngày X” khác `created_at` — migration SQL + map trong `repository.ts` và lọc `TeacherView`.

### Tiêu chí xong

- [ ] Restart trình duyệt / máy: dữ liệu vẫn có sau khi load lại (từ Supabase bootstrap).
- [ ] Booking có `schedule_date` đúng ngày vận hành (VN).

---

## Thứ tự triển khai đề xuất (sprint)

| Thứ tự | Nội dung | Phụ thuộc |
|--------|----------|-----------|
| A | Mục 5 tối thiểu: xác nhận env + bootstrap + một luồng tạo booking kiểm tra DB | — |
| B | Mục 4: `resolveOrCreateTeacher` + gate tên/SĐT | A |
| C | Mục 1: từ khóa điều phối + ẩn chuyển vai trò cho GV | B |
| D | Mục 2: chỉnh `TeacherView` gắn session + copy UX | B |
| E | Mục 3: UI “Lịch xe” + kiểm tra publish end-to-end | A, publish từ coordinator |

---

## Kiểm thử nhanh (checklist)

- [ ] `.env.local` tồn tại; `npm run dev` không báo thiếu env.
- [ ] Table Editor: có dòng mới sau khi đặt xe.
- [ ] GV: không thấy link điều phối; từ khóa → vào coordinator.
- [ ] Lịch xe: có dữ liệu chỉ sau publish; trước đó empty state đúng.

---

*Tài liệu này có thể cập nhật khi từng mục được merge.*
