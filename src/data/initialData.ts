import teachersSeed from './teachersSeed.json';

export interface Teacher {
  id: string;
  name: string;
  phone: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
}

export interface Vehicle {
  id: string;
  name: string;
  seats: number; // excluding driver
  driverId: string;
}

export interface Route {
  id: string;
  name: string;
}

export interface Booking {
  id: string;
  teacherId: string;
  routeId: string;
  timeSlot: string;
  note: string;
  createdAt: string;
  /** YYYY-MM-DD — ngày vận hành (giờ VN), dùng lọc GV đã đặt xe theo ngày */
  scheduleDate: string;
}

export interface Trip {
  id: string;
  routeId: string;
  timeSlot: string;
  vehicleId: string | null;
  driverId: string | null;
  /** Gán qua cột "Xe ngoài" (không dùng xe nội bộ). */
  isExternalDispatch?: boolean;
  /** Tuyến nhiều điểm: điểm trả của từng GV (khớp tên điểm trên tuyến). */
  passengerDropoffs?: Record<string, string>;
  passengerIds: string[];
  status: 'pending' | 'assigned' | 'completed';
  createdAt: string;
}

/** Danh sách chuẩn — đồng bộ với `supabase/seed_teachers_pisa.sql` (nguồn: Excel PISA). */
export const initialTeachers: Teacher[] = teachersSeed as Teacher[];

export const initialDrivers: Driver[] = [
  { id: 'd1', name: 'Chú Minh', phone: '0911234501' },
  { id: 'd2', name: 'Chú Thư', phone: '0911234502' },
  { id: 'd3', name: 'Chú Đang', phone: '0911234503' },
];

export const initialVehicles: Vehicle[] = [
  { id: 'v1', name: 'BYD', seats: 7, driverId: 'd1' },
  { id: 'v2', name: 'Herio', seats: 5, driverId: 'd2' },
  { id: 'v3', name: 'VF 7', seats: 5, driverId: 'd3' },
];

export const initialRoutes: Route[] = [
  { id: 'r1', name: 'Hạ Long → Cẩm Phả' },
  { id: 'r2', name: 'Cẩm Phả → Hạ Long' },
  { id: 'r3', name: 'Hạ Long → Bãi Cháy' },
  { id: 'r4', name: 'Bãi Cháy → Hạ Long' },
  { id: 'r5', name: 'Hạ Long → Uông Bí' },
  { id: 'r6', name: 'Uông Bí → Hạ Long' },
  { id: 'r7', name: 'Hạ Long → Bãi Cháy → Uông Bí' },
  { id: 'r8', name: 'Uông Bí → Bãi Cháy → Hạ Long' },
  { id: 'r9', name: 'Bãi Cháy → Uông Bí' },
];
