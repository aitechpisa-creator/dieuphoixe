export type Locale = 'vi' | 'en';

const translations = {
  vi: {
    // Header
    appTitle: 'Đặt xe — Giáo viên',
    tripsToday: (n: number) => `${n} chuyến trong ngày`,
    btnDispatch: 'Điều phối',
    btnSwitchUser: 'Đổi người',

    // Coordinator dialog
    coordDialogTitle: 'Vào màn điều phối',
    coordDialogDesc: 'Nhập mật khẩu được cấp cho điều phối viên.',
    coordPasswordLabel: 'Mật khẩu',
    coordPasswordPlaceholder: '••••••••',
    btnCancel: 'Hủy',
    btnEnterCoord: 'Vào điều phối',

    // Main section
    bookByDateTitle: 'Đặt xe theo ngày',
    cardDateAccountTitle: 'Ngày đi & tài khoản',
    dateLabelHint: 'Ngày (dd/MM/yyyy)',
    dateSelected: (d: string) => `Đang chọn: ${d}`,

    // Teacher picker
    teacherPickerLabel: 'Giáo viên đặt xe',
    teacherPickerAdminHint: 'Danh sách do Quản trị cấu hình (đồng bộ khi đã bật máy chủ).',
    teacherPickerPlaceholder: 'Chọn họ tên trong danh sách…',
    teacherPickerSearchPlaceholder: 'Gõ tên hoặc vài số SĐT…',
    teacherPickerEmpty: 'Không tìm thấy. Thử tên không dấu hoặc dùng "Không có trong danh sách" bên dưới.',
    teacherPickerListHeading: (n: number) => `Danh sách (${n})`,
    btnNotInList: 'Không có trong danh sách — nhập họ tên & SĐT',
    btnBackToList: '← Quay lại chọn từ danh sách',
    noTeachersYet: 'Chưa có giáo viên trong hệ thống. Hãy nhập họ tên và SĐT bên dưới (hoặc nhờ quản trị thêm trong mục Quản trị).',
    namePlaceholder: 'Họ và tên',
    phonePlaceholder: 'Số điện thoại',
    btnConfirmContinue: 'Xác nhận & tiếp tục',
    syncing: 'Đang đồng bộ…',
    switchUserHint: 'Dùng "Đổi người" để chọn giáo viên khác hoặc nhập mới.',

    // Tabs
    tabBook: 'Đặt xe',
    tabSchedule: 'Lịch xe',

    // No teacher selected prompts
    promptSelectFromAdmin: 'Chọn họ tên trong danh sách do quản trị quản lý — hoặc bấm nhập tay nếu bạn chưa có trong danh sách.',
    promptEnterManual: 'Nhập họ tên và số điện thoại ở khối phía trên (giáo viên chưa được thêm trong Quản trị).',
    promptCompleteAbove: 'Hoàn tất bước chọn giáo viên phía trên để đặt xe.',
    promptAfterSelect: 'Sau khi xác nhận, form đặt xe bên trái — chuyến đồng nghiệp bên phải (cùng ngày đã chọn).',

    // Server status
    serverConnected: 'Đã kết nối máy chủ — chuyến trong ngày được chia sẻ giữa mọi người (sau vài giây đồng bộ).',
    serverDisconnected: 'Chưa kết nối máy chủ — chỉ thấy chuyến trên thiết bị này.',

    // My trips card
    myTripsTitle: 'Chuyến của tôi',
    myTripsDateHint: (d: string) => `Theo ${d} (đồng bộ với ngày ở khối phía trên).`,
    noMyTrips: 'Bạn chưa có chuyến nào trong ngày này.',

    // Peers trips card
    peersDateLabel: 'Ngày xem chuyến đồng nghiệp',
    peersTripsTitle: 'Chuyến do đồng nghiệp đặt',
    peersTripsHint: 'Trong ngày đã chọn; bấm Tham gia khi còn chỗ — không cần đặt lại từ form.',
    noPeersTrips: 'Chưa có chuyến nào của người khác trong ngày này.',

    // Schedule panel hint
    schedulePanelHint:
      'Cùng dữ liệu với bảng điều phối: mọi chuyến trong ngày (giờ, tuyến, GV, xe, tài xế, trạng thái), lọc xe/tài xế — realtime.',

    // BookingForm
    bookingFormTitle: 'Đặt xe mới',
    bookingFormSubtitle: 'Chọn điểm đi, điểm đến và giờ — cùng giao diện với màn điều phối.',
    labelOrigin: 'Điểm đi',
    placeholderOrigin: 'Chọn nơi xuất phát...',
    labelDestination: 'Điểm đến',
    placeholderDestination: 'Chọn điểm đến...',
    routeHint: 'Tuyến xe được chọn theo điểm đi và điểm đến (tên tuyến thể hiện hướng A → B).',
    labelDepartureTime: 'Giờ khởi hành',
    directionHint: 'Hướng di chuyển thể hiện qua tuyến (điểm đầu → điểm cuối).',
    labelNote: 'Ghi chú',
    btnHideNote: 'Ẩn ghi chú',
    notePlaceholder: 'Ghi chú thêm (không bắt buộc)...',
    btnAddNote: '+ Thêm ghi chú (không bắt buộc)',
    btnSending: 'Đang gửi…',
    btnConfirmBooking: 'Xác nhận đặt chuyến',
    toastMissingInfo: 'Thiếu thông tin',
    toastMissingInfoDesc: 'Vui lòng chọn điểm đi, điểm đến và giờ.',
    toastBookingSuccess: 'Đặt xe thành công!',
    toastBookingSuccessDesc: 'Đã đồng bộ lên máy chủ.',
    toastNoServer: 'Chưa cấu hình máy chủ',
    toastNoServerDesc: 'Thêm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY khi build (Netlify), rồi deploy lại.',
    toastSyncFail: 'Chưa đồng bộ được máy chủ',
    toastSyncFailDesc: 'Kiểm tra mạng rồi thử đặt lại. Nếu vẫn lỗi, báo điều phối.',
    toastNoServerShort: 'Chưa cấu hình máy chủ',
    toastNoServerShortDesc: 'Thêm biến VITE_SUPABASE_* khi build rồi deploy lại.',
    toastSyncFailShort: 'Chưa đồng bộ được máy chủ',
    toastSyncFailShortDesc: 'Kiểm tra mạng và thử xác nhận lại trong hộp thoại.',

    // Merge dialog
    mergeDialogTitle: 'Có chuyến phù hợp với bạn',
    mergeDialogSameTime: (t: string) => `đúng giờ ${t}`,
    mergeDialogNearTime: (t: string) => `gần giờ (${t})`,
    mergeDialogIntro: (hint: string) => `Đã có chuyến cùng buổi, ${hint}, có thể ghép chung xe (cùng điểm xuất phát).`,
    mergeDialogRouteHint: (name: string) =>
      `Xe sẽ chạy theo tuyến ${name} — đón tại Hạ Long, qua Bãi Cháy trước, sau đó trả đúng điểm đến bạn đã chọn (Bãi Cháy hoặc Uông Bí).`,
    mergeDialogQuestion: 'Bạn có muốn tham gia chuyến này không?',
    btnDeclineMerge: 'Không, tách chuyến',
    btnAcceptMerge: 'Đồng ý tham gia',
    toastMergeAccepted: 'Đã tham gia chuyến hiện có',
    toastMergeAcceptedDesc: 'Bạn đã đồng ý ghép chuyến; đã đồng bộ lên máy chủ.',
    toastMergeDeclined: 'Đã tạo chuyến riêng',
    toastMergeDeclinedDesc: 'Bạn từ chối ghép chuyến. Điều phối viên sẽ thấy trạng thái này.',

    // TripCard
    statusAssigned: 'Đã phân xe',
    statusPending: 'Chờ phân xe',
    seatsFull: 'Đầy',
    seatsLeft: (n: number) => `Còn ${n} chỗ`,
    vehicleDirection: (d: string) => `Chiều xe: ${d}`,
    totalPassengers: (n: number) => `Tổng: ${n}`,
    noPassengersYet: 'Chưa có ai',
    btnJoin: 'Tham gia',
    btnLeave: 'Rời Chuyến',

    // TeacherSchedulePanel
    schedulePanelTitle: 'Bảng tổng quan chuyến realtime',
    filterByVehicle: 'Lọc theo xe',
    filterByDriver: 'Lọc theo tài xế',
    allVehicles: 'Tất cả xe',
    externalVehicle: 'Xe ngoài',
    allDrivers: 'Tất cả tài xế',
    noDriverAssigned: 'Chưa gán tài xế',
    badgeTripsTotal: (n: number) => `${n} chuyến trong ngày`,
    badgeTripsFiltered: (n: number) => `${n} chuyến sau lọc`,
    colTime: 'Giờ',
    colRoute: 'Tuyến',
    colTeachers: 'Giáo viên',
    colVehicle: 'Xe',
    colDriver: 'Tài xế',
    colStatus: 'Trạng thái',
    noTripsFiltered: 'Không có chuyến nào khớp bộ lọc trong ngày đã chọn.',
    statusCompleted: 'Hoàn thành',
    statusHasVehicle: 'Đã gán xe',
    statusNoVehicle: 'Chưa gán xe',

    // TripVehicleInfoBlock
    externalVehicleLabel: 'Xe ngoài',
    seats: (n: number) => `${n} chỗ`,
    noDriverYet: 'Chưa gán tài xế',

    // Toast on teacher select
    teacherSelected: (name: string) => `Đã chọn: ${name}`,
    teacherSaved: 'Đã lưu thông tin giáo viên.',
    saveError: 'Không lưu được thông tin.',
    wrongPassword: 'Mật khẩu không đúng.',

    // Language toggle
    langToggleLabel: 'English',

    // Push notification strip (header)
    notificationStripTitle: 'Thông báo đẩy',
    notificationStripHint:
      'Bật để nhận tin đặt/hủy xe, gán xe, lịch chốt. Xem tổng quan ở tab «Lịch xe».',
  },

  en: {
    // Header
    appTitle: 'Book a Ride — Teacher',
    tripsToday: (n: number) => `${n} trip${n !== 1 ? 's' : ''} today`,
    btnDispatch: 'Dispatch',
    btnSwitchUser: 'Switch user',

    // Coordinator dialog
    coordDialogTitle: 'Enter dispatch screen',
    coordDialogDesc: 'Enter the password provided to coordinators.',
    coordPasswordLabel: 'Password',
    coordPasswordPlaceholder: '••••••••',
    btnCancel: 'Cancel',
    btnEnterCoord: 'Enter dispatch',

    // Main section
    bookByDateTitle: 'Book by date',
    cardDateAccountTitle: 'Date & account',
    dateLabelHint: 'Date (dd/MM/yyyy)',
    dateSelected: (d: string) => `Selected: ${d}`,

    // Teacher picker
    teacherPickerLabel: 'Teacher booking',
    teacherPickerAdminHint: 'List configured by Admin (synced when server is enabled).',
    teacherPickerPlaceholder: 'Select name from list…',
    teacherPickerSearchPlaceholder: 'Type name or phone digits…',
    teacherPickerEmpty: 'Not found. Try without accents or use "Not in list" below.',
    teacherPickerListHeading: (n: number) => `List (${n})`,
    btnNotInList: 'Not in list — enter name & phone',
    btnBackToList: '← Back to list',
    noTeachersYet: 'No teachers in the system yet. Enter your name and phone below (or ask admin to add you).',
    namePlaceholder: 'Full name',
    phonePlaceholder: 'Phone number',
    btnConfirmContinue: 'Confirm & continue',
    syncing: 'Syncing…',
    switchUserHint: 'Use "Switch user" to select a different teacher or enter a new one.',

    // Tabs
    tabBook: 'Book',
    tabSchedule: 'Schedule',

    // No teacher selected prompts
    promptSelectFromAdmin: 'Select your name from the admin-managed list — or tap enter manually if you are not in the list.',
    promptEnterManual: 'Enter your name and phone number in the section above (teacher not yet added in Admin).',
    promptCompleteAbove: 'Complete the teacher selection above to book a ride.',
    promptAfterSelect: 'After confirming, the booking form is on the left — colleagues\' trips on the right (for the selected date).',

    // Server status
    serverConnected: 'Server connected — today\'s trips are shared in real time (syncs within a few seconds).',
    serverDisconnected: 'No server connection — only trips on this device are visible.',

    // My trips card
    myTripsTitle: 'My trips',
    myTripsDateHint: (d: string) => `For ${d} (linked to the date picker above).`,
    noMyTrips: 'You have no trips on this date.',

    // Peers trips card
    peersDateLabel: 'Date to view colleagues\' trips',
    peersTripsTitle: 'Colleagues\' trips',
    peersTripsHint: 'For the selected date; tap Join when seats are available — no need to book again.',
    noPeersTrips: 'No trips from others on this date.',

    // Schedule panel hint
    schedulePanelHint:
      'Same data as the coordinator board: all trips for the day (time, route, teachers, vehicle, driver, status), filters — realtime.',

    // BookingForm
    bookingFormTitle: 'New booking',
    bookingFormSubtitle: 'Select origin, destination and time — same interface as the dispatch screen.',
    labelOrigin: 'Origin',
    placeholderOrigin: 'Select departure point...',
    labelDestination: 'Destination',
    placeholderDestination: 'Select destination...',
    routeHint: 'Route is selected based on origin and destination (route name shows direction A → B).',
    labelDepartureTime: 'Departure time',
    directionHint: 'Direction shown via route (first stop → last stop).',
    labelNote: 'Note',
    btnHideNote: 'Hide note',
    notePlaceholder: 'Optional note...',
    btnAddNote: '+ Add note (optional)',
    btnSending: 'Sending…',
    btnConfirmBooking: 'Confirm booking',
    toastMissingInfo: 'Missing information',
    toastMissingInfoDesc: 'Please select origin, destination and time.',
    toastBookingSuccess: 'Booking confirmed!',
    toastBookingSuccessDesc: 'Synced to server.',
    toastNoServer: 'Server not configured',
    toastNoServerDesc: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time (Netlify), then redeploy.',
    toastSyncFail: 'Failed to sync with server',
    toastSyncFailDesc: 'Check your connection and try again. If the issue persists, contact dispatch.',
    toastNoServerShort: 'Server not configured',
    toastNoServerShortDesc: 'Add VITE_SUPABASE_* variables at build time and redeploy.',
    toastSyncFailShort: 'Failed to sync with server',
    toastSyncFailShortDesc: 'Check your connection and try confirming again in the dialog.',

    // Merge dialog
    mergeDialogTitle: 'A matching trip is available',
    mergeDialogSameTime: (t: string) => `at exactly ${t}`,
    mergeDialogNearTime: (t: string) => `around ${t}`,
    mergeDialogIntro: (hint: string) => `There is a trip this session, ${hint}, that can be shared (same departure point).`,
    mergeDialogRouteHint: (name: string) =>
      `The vehicle will follow route ${name} — picks up at Ha Long, stops at Bai Chay first, then drops off at your chosen destination (Bai Chay or Uong Bi).`,
    mergeDialogQuestion: 'Would you like to join this trip?',
    btnDeclineMerge: 'No, separate trip',
    btnAcceptMerge: 'Yes, join trip',
    toastMergeAccepted: 'Joined existing trip',
    toastMergeAcceptedDesc: 'You agreed to share a trip; synced to server.',
    toastMergeDeclined: 'Separate trip created',
    toastMergeDeclinedDesc: 'You declined to share. The coordinator will see this status.',

    // TripCard
    statusAssigned: 'Vehicle assigned',
    statusPending: 'Pending vehicle',
    seatsFull: 'Full',
    seatsLeft: (n: number) => `${n} seat${n !== 1 ? 's' : ''} left`,
    vehicleDirection: (d: string) => `Vehicle direction: ${d}`,
    totalPassengers: (n: number) => `Total: ${n}`,
    noPassengersYet: 'No passengers yet',
    btnJoin: 'Join',
    btnLeave: 'Leave trip',

    // TeacherSchedulePanel
    schedulePanelTitle: 'Real-time trip overview',
    filterByVehicle: 'Filter by vehicle',
    filterByDriver: 'Filter by driver',
    allVehicles: 'All vehicles',
    externalVehicle: 'External vehicle',
    allDrivers: 'All drivers',
    noDriverAssigned: 'No driver assigned',
    badgeTripsTotal: (n: number) => `${n} trip${n !== 1 ? 's' : ''} today`,
    badgeTripsFiltered: (n: number) => `${n} trip${n !== 1 ? 's' : ''} after filter`,
    colTime: 'Time',
    colRoute: 'Route',
    colTeachers: 'Teachers',
    colVehicle: 'Vehicle',
    colDriver: 'Driver',
    colStatus: 'Status',
    noTripsFiltered: 'No trips match the current filter for the selected date.',
    statusCompleted: 'Completed',
    statusHasVehicle: 'Vehicle assigned',
    statusNoVehicle: 'No vehicle',

    // TripVehicleInfoBlock
    externalVehicleLabel: 'External vehicle',
    seats: (n: number) => `${n} seat${n !== 1 ? 's' : ''}`,
    noDriverYet: 'No driver assigned',

    // Toast on teacher select
    teacherSelected: (name: string) => `Selected: ${name}`,
    teacherSaved: 'Teacher info saved.',
    saveError: 'Could not save information.',
    wrongPassword: 'Incorrect password.',

    // Language toggle
    langToggleLabel: 'Tiếng Việt',

    // Push notification strip (header)
    notificationStripTitle: 'Push notifications',
    notificationStripHint:
      'Turn on for booking, cancellations, vehicle assignment, published schedule. Overview in the «Schedule» tab.',
  },
} as const;

export type TranslationKey = keyof typeof translations.vi;
export type Translations = typeof translations.vi;

export function getTranslations(locale: Locale): Translations {
  return translations[locale] as unknown as Translations;
}
