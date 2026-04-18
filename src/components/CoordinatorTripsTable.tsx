import { useCallback, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { ArrowDown, ArrowUp, MapPin, Pencil, Plus, Trash2, Truck, UserCircle } from 'lucide-react';
import type { Trip } from '@/data/initialData';
import { useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/hooks/use-toast';
import { getJourneyDirectedFromPairs, buildRoutePairsFromRoutes } from '@/lib/routePairs';
import { alightingStops, defaultDropoffStop, groupPassengersByDropoff, isMultiStopRoute } from '@/lib/routeStops';
import { isDispatchRouteCompatible } from '@/lib/dispatchRouteCompat';
import { validateDayDispatchState } from '@/lib/coordinatorDriverSchedule';
import { suggestAutoAssignDrivers, suggestAutoAssignVehicles } from '@/lib/autoAssignDispatch';
import { buildCorridorToneMapByRouteId, CORRIDOR_PALETTE } from '@/lib/routeCorridorStyle';
import { getTripSeatLimit } from '@/lib/tripCapacity';

export type TableSortKey =
  | 'time'
  | 'route'
  | 'teachers'
  | 'vehicle'
  | 'driver'
  | 'note'
  | 'status';

type SortState = { key: TableSortKey; dir: 'asc' | 'desc' };

type CoordinatorTripsTableProps = {
  trips: Trip[];
  selectedDate: Date;
  getTripNote: (tripId: string) => string;
  needsActionOnly: boolean;
  onNeedsActionOnlyChange: (value: boolean) => void;
};

function SortButton({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: 'asc' | 'desc';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 font-semibold hover:text-orange-700 ${
        active ? 'text-orange-700' : 'text-foreground'
      }`}
    >
      {label}
      {active ? (dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />) : null}
    </button>
  );
}

export function CoordinatorTripsTable({
  trips,
  selectedDate,
  getTripNote,
  needsActionOnly,
  onNeedsActionOnlyChange,
}: CoordinatorTripsTableProps) {
  const {
    routes,
    vehicles,
    drivers,
    teachers,
    updateTrip,
    assignVehicle,
    assignVehiclesBatch,
    assignDriversBatch,
    assignDriver,
    unassignTrip,
    joinTrip,
    leaveTrip,
    createTrip,
    deleteTrip,
  } = useApp();

  const [sort, setSort] = useState<SortState>({ key: 'time', dir: 'asc' });
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [timeDraft, setTimeDraft] = useState<Record<string, string>>({});
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newRouteId, setNewRouteId] = useState('');
  const [newTimeSlot, setNewTimeSlot] = useState('07:00');
  const [newTeacherId, setNewTeacherId] = useState('');

  const routePairs = useMemo(() => buildRoutePairsFromRoutes(routes), [routes]);
  const routeMap = useMemo(() => new Map(routes.map((r) => [r.id, r.name])), [routes]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const teacherNameById = useMemo(() => new Map(teachers.map((t) => [t.id, t.name] as const)), [teachers]);
  const routeToneMap = useMemo(() => buildCorridorToneMapByRouteId(routes), [routes]);

  /** Chỉ điểm đi → điểm đến (không lặp cặp tuyến ↔). */
  const routeShortLabel = useCallback(
    (routeId: string) => {
      const { directed } = getJourneyDirectedFromPairs(routeId, routes, routePairs);
      return directed;
    },
    [routes, routePairs],
  );

  const getTeacherNamesPlain = useCallback(
    (tripRow: Trip) =>
      tripRow.passengerIds.map((id) => teacherMap.get(id)?.name).filter(Boolean).join(', '),
    [teacherMap],
  );

  const renderPassengerCellView = useCallback(
    (trip: Trip) => {
      const name = routeMap.get(trip.routeId) ?? '';
      if (!name || !isMultiStopRoute(name)) {
        return <span className="text-slate-800">{getTeacherNamesPlain(trip) || '—'}</span>;
      }
      const groups = groupPassengersByDropoff(trip.passengerIds, trip.passengerDropoffs, name, teacherNameById);
      return (
        <div className="space-y-0.5 text-slate-800">
          {groups.map(({ stop, names }) => (
            <div key={stop} className="leading-snug text-xs">
              <span className="font-semibold text-slate-900">{stop}:</span> {names.join(', ') || '—'}
            </div>
          ))}
        </div>
      );
    },
    [getTeacherNamesPlain, routeMap, teacherNameById],
  );

  const handleAssignDriver = useCallback(
    (tripId: string, driverId: string | null) => {
      if (!driverId) {
        assignDriver(tripId, null);
        return;
      }
      const hyp = trips.map((t) => (t.id === tripId ? { ...t, driverId } : t));
      const check = validateDayDispatchState(hyp, routeMap, routeShortLabel);
      if (!check.ok) {
        toast({
          title: 'Không thể gán tài xế',
          description: check.reason,
          variant: 'destructive',
        });
        return;
      }
      assignDriver(tripId, driverId);
    },
    [assignDriver, trips, routeMap, routeShortLabel],
  );

  const applyRouteChange = useCallback(
    (trip: Trip, newRouteId: string) => {
      if (!isDispatchRouteCompatible(trip.routeId, newRouteId, routeMap)) {
        toast({
          title: 'Không thể đổi tuyến',
          description: `Chỉ cho phép tuyến tương thích cùng điểm đón với ${routeShortLabel(trip.routeId)}.`,
          variant: 'destructive',
        });
        return;
      }
      const routeName = routes.find((r) => r.id === newRouteId)?.name ?? '';
      const last = defaultDropoffStop(routeName);
      const validSet = new Set(alightingStops(routeName));
      const cleaned: Record<string, string> = {};
      for (const id of trip.passengerIds) {
        let d = trip.passengerDropoffs?.[id] ?? last;
        if (!validSet.has(d)) d = last;
        cleaned[id] = d;
      }
      const hyp = trips.map((t) =>
        t.id === trip.id ? { ...t, routeId: newRouteId, passengerDropoffs: cleaned } : t,
      );
      const check = validateDayDispatchState(hyp, routeMap, routeShortLabel);
      if (!check.ok) {
        toast({
          title: 'Không thể đổi tuyến',
          description: check.reason,
          variant: 'destructive',
        });
        return;
      }
      updateTrip(trip.id, { routeId: newRouteId, passengerDropoffs: cleaned });
    },
    [routeMap, routes, routeShortLabel, trips, updateTrip],
  );

  const commitTime = useCallback(
    (trip: Trip, raw: string) => {
      const t = raw.trim();
      if (!/^\d{2}:\d{2}$/.test(t)) {
        toast({ title: 'Giờ không hợp lệ', description: 'Dùng HH:mm.', variant: 'destructive' });
        setTimeDraft((d) => ({ ...d, [trip.id]: trip.timeSlot }));
        return;
      }
      const hyp = trips.map((row) => (row.id === trip.id ? { ...row, timeSlot: t } : row));
      const check = validateDayDispatchState(hyp, routeMap, routeShortLabel);
      if (!check.ok) {
        toast({
          title: 'Không thể đổi giờ',
          description: check.reason,
          variant: 'destructive',
        });
        setTimeDraft((d) => ({ ...d, [trip.id]: trip.timeSlot }));
        return;
      }
      updateTrip(trip.id, { timeSlot: t });
      setTimeDraft((d) => {
        const { [trip.id]: _, ...rest } = d;
        return rest;
      });
    },
    [routeMap, routeShortLabel, trips, updateTrip],
  );

  const handleVehicleValue = useCallback(
    (trip: Trip, value: string) => {
      if (value === 'none') {
        unassignTrip(trip.id);
        return;
      }
      if (value === 'ext') {
        const hyp = trips.map((row) =>
          row.id === trip.id
            ? {
                ...row,
                vehicleId: null,
                driverId: null,
                isExternalDispatch: true,
                status: 'assigned' as const,
              }
            : row,
        );
        const check = validateDayDispatchState(hyp, routeMap, routeShortLabel);
        if (!check.ok) {
          toast({
            title: 'Không thể chọn xe ngoài',
            description: check.reason,
            variant: 'destructive',
          });
          return;
        }
        updateTrip(trip.id, {
          vehicleId: null,
          driverId: null,
          isExternalDispatch: true,
          status: 'assigned',
        });
        return;
      }
      const vehicle = vehicles.find((v) => v.id === value);
      if (!vehicle) return;
      const hyp = trips.map((row) =>
        row.id === trip.id
          ? {
              ...row,
              vehicleId: vehicle.id,
              driverId: vehicle.driverId,
              isExternalDispatch: false,
              status: 'assigned' as const,
            }
          : row,
      );
      const check = validateDayDispatchState(hyp, routeMap, routeShortLabel);
      if (!check.ok) {
        toast({
          title: 'Không thể gán xe / tài xế',
          description: check.reason,
          variant: 'destructive',
        });
        return;
      }
      assignVehicle(trip.id, vehicle.id, vehicle.driverId);
    },
    [assignVehicle, routeMap, routeShortLabel, trips, unassignTrip, updateTrip, vehicles],
  );

  const handleAutoAssignVehicles = useCallback(() => {
    const result = suggestAutoAssignVehicles(trips, vehicles, routeMap, routeShortLabel);
    if (!result.ok) {
      toast({
        title: 'Tự động gán xe thất bại',
        description: result.reason,
        variant: 'destructive',
      });
      return;
    }
    if (result.assignments.length === 0) {
      toast({
        title: 'Không có chuyến cần gán xe',
        description: 'Các chuyến đã có xe nội bộ hoặc không còn chỗ trống hợp lệ.',
      });
      return;
    }
    assignVehiclesBatch(result.assignments);
    toast({
      title: 'Đã tự động gán xe',
      description: `${result.assignments.length} chuyến (kèm tài xế mặc định của xe; đã kiểm tra lịch đi+về).`,
    });
  }, [assignVehiclesBatch, routeMap, routeShortLabel, trips, vehicles]);

  const handleAutoAssignDrivers = useCallback(() => {
    const result = suggestAutoAssignDrivers(trips, vehicles, routeMap, routeShortLabel);
    if (!result.ok) {
      toast({
        title: 'Tự động gán tài xế thất bại',
        description: result.reason,
        variant: 'destructive',
      });
      return;
    }
    if (result.updates.length === 0) {
      toast({
        title: 'Không có chuyến cần gán tài xế',
        description: 'Chỉ áp dụng khi đã có xe nhưng chưa chọn tài xế.',
      });
      return;
    }
    assignDriversBatch(result.updates);
    toast({
      title: 'Đã tự động gán tài xế',
      description: `${result.updates.length} chuyến (theo tài xế mặc định của xe đã gán; đã kiểm tra lịch đi+về).`,
    });
  }, [assignDriversBatch, routeMap, routeShortLabel, trips, vehicles]);

  const vehicleSelectValue = (trip: Trip) => {
    if (trip.isExternalDispatch) return 'ext';
    if (!trip.vehicleId) return 'none';
    return trip.vehicleId;
  };

  const sortedTrips = useMemo(() => {
    const list = [...trips];
    const { key, dir } = sort;
    const mul = dir === 'asc' ? 1 : -1;

    const vehicleName = (t: Trip) =>
      t.isExternalDispatch ? 'zzzz_xe_ngoài' : (vehicles.find((v) => v.id === t.vehicleId)?.name ?? '');
    const driverName = (t: Trip) => drivers.find((d) => d.id === t.driverId)?.name ?? '';
    const statusRank = (t: Trip) => {
      if (t.status === 'completed') return 2;
      if (t.vehicleId || t.isExternalDispatch) return 1;
      return 0;
    };

    list.sort((a, b) => {
      let cmp = 0;
      switch (key) {
        case 'time':
          cmp = a.timeSlot.localeCompare(b.timeSlot);
          break;
        case 'route':
          cmp = routeShortLabel(a.routeId).localeCompare(routeShortLabel(b.routeId), 'vi');
          break;
        case 'teachers':
          cmp = getTeacherNamesPlain(a).localeCompare(getTeacherNamesPlain(b), 'vi');
          break;
        case 'vehicle':
          cmp = vehicleName(a).localeCompare(vehicleName(b), 'vi');
          break;
        case 'driver':
          cmp = driverName(a).localeCompare(driverName(b), 'vi');
          break;
        case 'note':
          cmp = getTripNote(a.id).localeCompare(getTripNote(b.id), 'vi');
          break;
        case 'status':
          cmp = statusRank(a) - statusRank(b);
          if (cmp === 0) cmp = a.timeSlot.localeCompare(b.timeSlot);
          break;
        default:
          cmp = 0;
      }
      return cmp * mul;
    });
    return list;
  }, [trips, sort, vehicles, drivers, getTripNote, routeShortLabel, getTeacherNamesPlain]);

  const toggleSort = (key: TableSortKey) => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    );
  };

  const dateHeading = format(selectedDate, 'EEEE, dd/MM/yyyy', { locale: vi });

  const openAddDialog = useCallback(() => {
    setNewRouteId(routes[0]?.id ?? '');
    setNewTimeSlot('07:00');
    setNewTeacherId('');
    setAddOpen(true);
  }, [routes]);

  const submitNewTrip = () => {
    if (!newRouteId || !newTeacherId) {
      toast({ title: 'Thiếu thông tin', description: 'Chọn tuyến và ít nhất một giáo viên.', variant: 'destructive' });
      return;
    }
    const t = newTimeSlot.trim();
    if (!/^\d{2}:\d{2}$/.test(t)) {
      toast({ title: 'Giờ không hợp lệ', description: 'Dùng HH:mm.', variant: 'destructive' });
      return;
    }
    const routeName = routes.find((r) => r.id === newRouteId)?.name ?? '';
    const drop = defaultDropoffStop(routeName);
    createTrip({
      routeId: newRouteId,
      timeSlot: t,
      vehicleId: null,
      driverId: null,
      passengerIds: [newTeacherId],
      passengerDropoffs: { [newTeacherId]: drop },
      status: 'pending',
      isExternalDispatch: false,
    });
    toast({ title: 'Đã thêm chuyến' });
    setAddOpen(false);
  };

  const dropoffPopover = (trip: Trip) => {
    const name = routeMap.get(trip.routeId) ?? '';
    if (!name || !isMultiStopRoute(name)) return null;
    const alight = alightingStops(name);
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Điểm trả">
            <MapPin className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-2" align="start">
          <div className="text-sm font-medium">Điểm trả theo người</div>
          <div className="space-y-2 max-h-56 overflow-auto">
            {trip.passengerIds.map((pid) => (
              <div key={pid} className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{teacherNameById.get(pid) ?? pid}</span>
                <Select
                  value={trip.passengerDropoffs?.[pid] ?? defaultDropoffStop(name)}
                  onValueChange={(v) =>
                    updateTrip(trip.id, {
                      passengerDropoffs: { ...(trip.passengerDropoffs ?? {}), [pid]: v },
                    })
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {alight.map((stop) => (
                      <SelectItem key={stop} value={stop}>
                        {stop}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={openAddDialog}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Thêm chuyến
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-orange-300 bg-white hover:bg-orange-50"
            onClick={handleAutoAssignVehicles}
            title="Chỉ gán xe nội bộ (kèm tài xế mặc định của xe) cho chuyến chưa có xe"
          >
            <Truck className="h-3.5 w-3.5 mr-1" />
            Tự động gán xe
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-slate-300 bg-white hover:bg-slate-50"
            onClick={handleAutoAssignDrivers}
            title="Gán tài xế mặc định của xe cho các chuyến đã có xe nhưng chưa có tài xế"
          >
            <UserCircle className="h-3.5 w-3.5 mr-1" />
            Tự động gán tài xế
          </Button>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Thêm chuyến mới</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 py-1">
                <div className="space-y-1.5">
                  <Label>Tuyến</Label>
                  <Select value={newRouteId} onValueChange={setNewRouteId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn tuyến" />
                    </SelectTrigger>
                    <SelectContent>
                      {routes.map((r) => {
                        const { directed } = getJourneyDirectedFromPairs(r.id, routes, routePairs);
                        return (
                          <SelectItem key={r.id} value={r.id}>
                            {directed}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Giờ (HH:mm)</Label>
                  <Input
                    className="font-mono"
                    value={newTimeSlot}
                    onChange={(e) => setNewTimeSlot(e.target.value)}
                    placeholder="07:15"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Giáo viên</Label>
                  <Select value={newTeacherId} onValueChange={setNewTeacherId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn giáo viên" />
                    </SelectTrigger>
                    <SelectContent>
                      {teachers.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                  Hủy
                </Button>
                <Button type="button" className="bg-emerald-600 hover:bg-emerald-700" onClick={submitNewTrip}>
                  Tạo chuyến
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <button
            type="button"
            onClick={() => onNeedsActionOnlyChange(!needsActionOnly)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${
              needsActionOnly ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            Chỉ chuyến cần xử lý
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-orange-200/80 bg-white">
        <table className="w-full min-w-[1040px] text-sm border-collapse">
          <thead className="sticky top-0 z-[1] bg-orange-50/95 backdrop-blur border-b-2 border-orange-200/90">
            <tr className="text-left">
              <th className="p-2 w-10 text-center text-[11px] font-medium text-muted-foreground">Xóa</th>
              <th className="p-2.5 w-40 align-bottom">
                <div className="font-semibold">Ngày</div>
                <div className="text-[11px] font-normal text-muted-foreground mt-0.5 capitalize leading-snug">{dateHeading}</div>
              </th>
              <th className="p-2.5 w-[5.5rem] align-bottom">
                <SortButton label="Giờ" active={sort.key === 'time'} dir={sort.dir} onClick={() => toggleSort('time')} />
              </th>
              <th className="p-2.5 min-w-[200px] align-bottom">
                <SortButton label="Tuyến" active={sort.key === 'route'} dir={sort.dir} onClick={() => toggleSort('route')} />
              </th>
              <th className="p-2.5 min-w-[220px] align-bottom">
                <SortButton
                  label="Giáo viên"
                  active={sort.key === 'teachers'}
                  dir={sort.dir}
                  onClick={() => toggleSort('teachers')}
                />
                <div className="text-[10px] font-normal text-muted-foreground mt-0.5 leading-snug">
                  Số GV / chuyến
                </div>
              </th>
              <th className="p-2.5 w-[8.5rem] align-bottom">
                <SortButton label="Xe" active={sort.key === 'vehicle'} dir={sort.dir} onClick={() => toggleSort('vehicle')} />
              </th>
              <th className="p-2.5 w-[9.5rem] align-bottom">
                <SortButton label="Tài xế" active={sort.key === 'driver'} dir={sort.dir} onClick={() => toggleSort('driver')} />
              </th>
              <th className="p-2.5 w-28 align-bottom">
                <SortButton label="Trạng thái" active={sort.key === 'status'} dir={sort.dir} onClick={() => toggleSort('status')} />
              </th>
              <th className="p-2.5 min-w-[100px] align-bottom">
                <SortButton label="Ghi chú" active={sort.key === 'note'} dir={sort.dir} onClick={() => toggleSort('note')} />
              </th>
              <th className="p-2.5 w-[7.5rem] align-bottom text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {sortedTrips.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-6 text-center text-muted-foreground">
                  {trips.length === 0
                    ? 'Không có chuyến nào trong ngày đã chọn.'
                    : 'Không có dòng nào khớp bộ lọc.'}
                </td>
              </tr>
            ) : (
              sortedTrips.map((trip, rowIndex) => {
                const note = getTripNote(trip.id);
                const statusLabel =
                  trip.status === 'completed'
                    ? 'Hoàn thành'
                    : trip.vehicleId || trip.isExternalDispatch
                      ? 'Đã gán xe'
                      : 'Chưa gán xe';
                const addableTeachers = teachers.filter((t) => !trip.passengerIds.includes(t.id));
                const maxSeats = getTripSeatLimit(trip.vehicleId, vehicles);
                const canAddMore = trip.passengerIds.length < maxSeats;
                const isEditing = editingTripId === trip.id;
                const vNameView = trip.isExternalDispatch
                  ? 'Xe ngoài'
                  : (vehicles.find((v) => v.id === trip.vehicleId)?.name ?? '—');
                const dNameView = drivers.find((d) => d.id === trip.driverId)?.name ?? '—';

                const rowVisual = isEditing
                  ? 'bg-amber-50/95 shadow-[inset_4px_0_0_0] shadow-orange-500 ring-1 ring-inset ring-orange-300/80'
                  : rowIndex % 2 === 1
                    ? 'bg-slate-50/70'
                    : 'bg-white';

                return (
                  <tr
                    key={trip.id}
                    className={`align-top border-b border-slate-200 ${rowVisual} ${!isEditing ? 'hover:bg-orange-50/45' : ''}`}
                  >
                    <td className="p-1.5 text-center align-middle border-r border-slate-100/80">
                      {isEditing ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTargetId(trip.id)}
                          title="Xóa chuyến"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                        <span className="inline-block w-8" aria-hidden />
                      )}
                    </td>
                    <td className="p-2 text-xs text-muted-foreground capitalize whitespace-nowrap">{dateHeading}</td>
                    <td className="p-2">
                      {isEditing ? (
                        <Input
                          className="h-8 font-mono text-xs px-2 w-[5.25rem]"
                          value={timeDraft[trip.id] ?? trip.timeSlot}
                          onChange={(e) => setTimeDraft((d) => ({ ...d, [trip.id]: e.target.value }))}
                          onBlur={(e) => commitTime(trip, e.target.value)}
                        />
                      ) : (
                        <span className="font-semibold text-slate-900 whitespace-nowrap">{trip.timeSlot}</span>
                      )}
                    </td>
                    <td className="p-2">
                      {isEditing ? (
                        <Select value={trip.routeId} onValueChange={(v) => applyRouteChange(trip, v)}>
                          <SelectTrigger className="h-auto min-h-[2rem] py-1 text-xs leading-snug whitespace-normal">
                            <SelectValue>{routeShortLabel(trip.routeId)}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {routes.map((r) => {
                              const { directed } = getJourneyDirectedFromPairs(r.id, routes, routePairs);
                              return (
                                <SelectItem key={r.id} value={r.id}>
                                  {directed}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span
                          className={`inline-flex max-w-[260px] rounded-md border px-2 py-1 text-xs leading-snug ${
                            routeToneMap.get(trip.routeId) ?? CORRIDOR_PALETTE[0]
                          }`}
                        >
                          {routeShortLabel(trip.routeId)}
                        </span>
                      )}
                    </td>
                    <td className="p-2">
                      {isEditing ? (
                        <div className="flex flex-col gap-1.5">
                          <span className="inline-flex w-fit shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-900 tabular-nums">
                            {trip.passengerIds.length} GV / chuyến
                          </span>
                          <div className="flex flex-wrap items-start gap-1.5">
                          {trip.passengerIds.map((pid) => (
                            <span
                              key={pid}
                              className="inline-flex items-center gap-0.5 rounded border bg-slate-50 px-1.5 py-0.5 text-[11px]"
                            >
                              {teacherNameById.get(pid) ?? pid}
                              <button
                                type="button"
                                className="text-muted-foreground hover:text-destructive text-[10px] leading-none px-0.5"
                                title="Gỡ khỏi chuyến"
                                onClick={() => {
                                  if (trip.passengerIds.length <= 1) {
                                    toast({
                                      title: 'Không thể bỏ',
                                      description: 'Mỗi chuyến cần ít nhất một người.',
                                      variant: 'destructive',
                                    });
                                    return;
                                  }
                                  leaveTrip(trip.id, pid);
                                }}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          {dropoffPopover(trip)}
                          {canAddMore && addableTeachers.length > 0 ? (
                            <Select
                              key={`addgv-${trip.id}-${trip.passengerIds.join(',')}`}
                              onValueChange={(v) => joinTrip(trip.id, v)}
                            >
                              <SelectTrigger className="h-7 w-[7.5rem] text-[11px] px-2">
                                <SelectValue placeholder="Thêm GV" />
                              </SelectTrigger>
                              <SelectContent>
                                {addableTeachers.map((t) => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : null}
                          {!canAddMore ? (
                            <span className="text-[10px] text-amber-800 self-center">Đủ chỗ</span>
                          ) : null}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="inline-flex w-fit shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-900 tabular-nums ring-1 ring-orange-200/80">
                            {trip.passengerIds.length} GV / chuyến
                          </span>
                          {renderPassengerCellView(trip)}
                        </div>
                      )}
                    </td>
                    <td className="p-2">
                      {isEditing ? (
                        <Select value={vehicleSelectValue(trip)} onValueChange={(v) => handleVehicleValue(trip, v)}>
                          <SelectTrigger className="h-8 text-[11px] px-2">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Chưa gán xe</SelectItem>
                            {vehicles.map((v) => (
                              <SelectItem key={v.id} value={v.id}>
                                {v.name} ({v.seats} chỗ)
                              </SelectItem>
                            ))}
                            <SelectItem value="ext">Xe ngoài</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-slate-800">{vNameView}</span>
                      )}
                    </td>
                    <td className="p-2">
                      {isEditing ? (
                        <Select
                          value={trip.driverId ?? 'none'}
                          onValueChange={(value) => handleAssignDriver(trip.id, value === 'none' ? null : value)}
                        >
                          <SelectTrigger className="h-8 text-[11px] px-2">
                            <SelectValue placeholder="Tài xế" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Chưa gán</SelectItem>
                            {drivers.map((driver) => (
                              <SelectItem key={driver.id} value={driver.id}>
                                {driver.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-slate-800">{dNameView}</span>
                      )}
                    </td>
                    <td className="p-2">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[11px] ${
                          trip.status === 'completed'
                            ? 'bg-slate-100 text-slate-700'
                            : trip.vehicleId || trip.isExternalDispatch
                              ? 'bg-green-50 text-green-800 border border-green-200/80'
                              : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td className="p-2 text-xs text-muted-foreground max-w-[180px] break-words">{note || '—'}</td>
                    <td className="p-2 text-right align-middle">
                      {isEditing ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => {
                            setEditingTripId(null);
                            setTimeDraft((d) => {
                              const { [trip.id]: _, ...rest } = d;
                              return rest;
                            });
                          }}
                        >
                          Xong
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs border-orange-200 bg-white hover:bg-orange-50"
                          onClick={() => {
                            setEditingTripId(trip.id);
                            setTimeDraft((d) => ({ ...d, [trip.id]: trip.timeSlot }));
                          }}
                        >
                          <Pencil className="h-3 w-3 mr-1" />
                          Chỉnh sửa
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        <p className="text-[11px] text-muted-foreground border-t border-orange-100 px-3 py-2 bg-orange-50/50">
          Xem nhanh trên bảng; bấm <strong>Chỉnh sửa</strong> để sửa giờ, tuyến, giáo viên, xe và tài xế. Hàng đang sửa có viền cam và nền vàng nhạt. Tuyến nhiều điểm: khi chỉnh, dùng biểu tượng ghim để chỉnh điểm trả. Hệ thống cảnh báo khi tài xế bị trùng lịch (đã tính đi và về theo tuyến).
        </p>
      </div>

      <AlertDialog open={Boolean(deleteTargetId)} onOpenChange={(o) => !o && setDeleteTargetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa chuyến?</AlertDialogTitle>
            <AlertDialogDescription>
              Thao tác này không hoàn tác. Chuyến sẽ bị gỡ khỏi lịch trong ngày.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTargetId) {
                  deleteTrip(deleteTargetId);
                  if (editingTripId === deleteTargetId) setEditingTripId(null);
                  toast({ title: 'Đã xóa chuyến' });
                }
                setDeleteTargetId(null);
              }}
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
