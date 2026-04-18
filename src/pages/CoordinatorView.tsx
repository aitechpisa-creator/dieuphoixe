import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDays, format, isSameDay, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, Truck, ChevronLeft, ChevronRight, PhoneCall, AlertTriangle, Settings } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';
import { publishScheduleToSupabase } from '@/integrations/supabase/publishSchedule';
import { dispatchPushEvent, PUSH_URL_SCHOOL_OVERVIEW, SCHOOL_WIDE_PUSH_ROLES } from '@/lib/pushNotifications';
import { getAdminGatePassword } from '@/config/app';
import { setCurrentRole } from '@/lib/role';
import type { Trip } from '@/data/initialData';
import { CoordinatorTripsTable } from '@/components/CoordinatorTripsTable';
import { buildRoutePairsFromRoutes, getJourneyDirectedFromPairs } from '@/lib/routePairs';
import { groupPassengersByDropoff, isMultiStopRoute } from '@/lib/routeStops';
import { getRoutePlan, normalizeStopKey, toMinute } from '@/lib/coordinatorDriverSchedule';
import { isHaLongUbBcMergeCorridorRoute } from '@/lib/mergeCorridor';
import { buildCorridorToneMapByRouteId, CORRIDOR_PALETTE } from '@/lib/routeCorridorStyle';
import { PisaProductCredit } from '@/components/PisaProductCredit';
import { NotificationToggle } from '@/components/NotificationToggle';

type SmartSuggestion = {
  id: string;
  routeId: string;
  tripIds: string[];
  minTime: string;
  maxTime: string;
  timeGapMin: number;
  uniqueTeachers: { id: string; name: string; phone: string }[];
  score: number;
};

type SuggestionVoteMeta = {
  isVoted: boolean;
  votedAt: string | null;
  unvotedAt: string | null;
};

type SamePickupCluster = {
  pickupKey: string;
  pickupLabel: string;
  trips: Trip[];
};

const CoordinatorView = () => {
  const navigate = useNavigate();
  const {
    trips,
    routes,
    vehicles,
    drivers,
    teachers,
    bookings,
    mergeDecisions,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [publishingSchedule, setPublishingSchedule] = useState(false);
  const [adminGateOpen, setAdminGateOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [showOnlyNeedsAction, setShowOnlyNeedsAction] = useState(false);
  /** Lọc nhóm "Cùng điểm đón — khác đích" theo điểm xuất phát (key đã chuẩn hóa). */
  const [mergeClusterPickupFilter, setMergeClusterPickupFilter] = useState<'all' | string>('all');
  const [selectedSuggestion, setSelectedSuggestion] = useState<SmartSuggestion | null>(null);
  const [suggestionVotes, setSuggestionVotes] = useState<Record<string, SuggestionVoteMeta>>({});
  const lastTouchRef = useRef<{ key: string; at: number } | null>(null);

  const dayTrips = useMemo(
    () => trips.filter((trip) => trip.createdAt && isSameDay(parseISO(trip.createdAt), selectedDate)),
    [trips, selectedDate],
  );

  const routeMap = useMemo(() => new Map(routes.map((route) => [route.id, route.name])), [routes]);
  const teacherMap = useMemo(() => new Map(teachers.map((teacher) => [teacher.id, teacher])), [teachers]);
  const teacherNameById = useMemo(() => new Map(teachers.map((t) => [t.id, t.name] as const)), [teachers]);
  const routeToneMap = useMemo(() => buildCorridorToneMapByRouteId(routes), [routes]);
  const routePairs = useMemo(() => buildRoutePairsFromRoutes(routes), [routes]);

  /** Chỉ hiển thị điểm đi → điểm đến (không ghép thêm cặp tuyến ↔). */
  const routeDisplayLabel = (routeId: string) => {
    const { directed } = getJourneyDirectedFromPairs(routeId, routes, routePairs);
    return directed;
  };

  const assignedTrips = useMemo(
    () =>
      dayTrips
        .filter((trip) => Boolean(trip.vehicleId) || trip.isExternalDispatch)
        .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    [dayTrips],
  );

  const tripsForTable = useMemo(() => {
    let list = [...dayTrips].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
    if (showOnlyNeedsAction) {
      list = list.filter((trip) => (!trip.vehicleId && !trip.isExternalDispatch) || !trip.driverId);
    }
    return list;
  }, [dayTrips, showOnlyNeedsAction]);

  const unassignedTripsCount = useMemo(
    () => dayTrips.filter((trip) => !trip.vehicleId && !trip.isExternalDispatch).length,
    [dayTrips],
  );

  const totalPassengers = dayTrips.reduce((sum, trip) => sum + trip.passengerIds.length, 0);
  const selectedDateText = format(selectedDate, 'dd/MM/yyyy', { locale: vi });
  const selectedDateKey = format(selectedDate, 'yyyy-MM-dd');

  /** Booking có scheduleDate = ngày đang xem (GV đã đặt xe trong ngày đó). */
  const bookingsForDay = useMemo(
    () => bookings.filter((b) => b.scheduleDate === selectedDateKey),
    [bookings, selectedDateKey],
  );
  const declinedMerges = useMemo(
    () =>
      mergeDecisions
        .filter((item) => item.decision === 'declined' && isSameDay(parseISO(item.createdAt), selectedDate))
        .slice(0, 20),
    [mergeDecisions, selectedDate],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;
    const loadVotes = async () => {
      const { data, error } = await supabase
        .from('dispatch_suggestions')
        .select('id, is_voted, voted_at, unvoted_at')
        .eq('date_key', selectedDateKey);
      if (error) return;
      if (cancelled) return;
      const mapped: Record<string, SuggestionVoteMeta> = {};
      (data ?? []).forEach((row: { id: string; is_voted: boolean; voted_at: string | null; unvoted_at: string | null }) => {
        mapped[row.id] = {
          isVoted: row.is_voted,
          votedAt: row.voted_at,
          unvotedAt: row.unvoted_at,
        };
      });
      setSuggestionVotes(mapped);
    };
    void loadVotes();
    return () => {
      cancelled = true;
    };
  }, [selectedDateKey]);

  const copyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      toast({ title: `Đã copy: ${phone}` });
    } catch {
      toast({ title: 'Không thể copy số điện thoại', variant: 'destructive' });
    }
  };

  const handlePhoneTouch = (key: string, phone: string) => {
    const now = Date.now();
    if (lastTouchRef.current && lastTouchRef.current.key === key && now - lastTouchRef.current.at <= 350) {
      void copyPhone(phone);
      lastTouchRef.current = null;
      return;
    }
    lastTouchRef.current = { key, at: now };
  };

  const renderPassengerByStop = (trip: Trip) => {
    const name = routeMap.get(trip.routeId) ?? '';
    if (!name || !isMultiStopRoute(name)) {
      return <span>GV: {getTeacherNames(trip) || '—'}</span>;
    }
    const groups = groupPassengersByDropoff(trip.passengerIds, trip.passengerDropoffs, name, teacherNameById);
    return (
      <div className="space-y-0.5 text-slate-700">
        {groups.map(({ stop, names }) => (
          <div key={stop} className="leading-snug">
            <span className="font-semibold text-slate-900">{stop}:</span> {names.join(', ') || '—'}
          </div>
        ))}
      </div>
    );
  };

  const suggestions = useMemo<SmartSuggestion[]>(() => {
    const active = dayTrips.filter((trip) => trip.status !== 'completed');
    const grouped = new Map<string, typeof active>();
    active.forEach((trip) => {
      const key = trip.routeId;
      const curr = grouped.get(key) ?? [];
      curr.push(trip);
      grouped.set(key, curr);
    });

    const result: SmartSuggestion[] = [];
    grouped.forEach((groupTrips, routeId) => {
      const sorted = [...groupTrips].sort((a, b) => toMinute(a.timeSlot) - toMinute(b.timeSlot));
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const gap = Math.abs(toMinute(sorted[j].timeSlot) - toMinute(sorted[i].timeSlot));
          if (gap > 60) continue;
          const teacherIds = [...new Set([...sorted[i].passengerIds, ...sorted[j].passengerIds])];
          if (teacherIds.length < 2) continue;
          const uniqueTeachers = teacherIds
            .map((id) => teacherMap.get(id))
            .filter(Boolean)
            .map((teacher) => ({ id: teacher!.id, name: teacher!.name, phone: teacher!.phone }));

          const reductionScore = 70;
          const waitScore = gap <= 15 ? 100 : gap <= 30 ? 70 : gap <= 45 ? 40 : 20;
          const score = 0.55 * reductionScore + 0.45 * waitScore;

          result.push({
            id: `${sorted[i].id}_${sorted[j].id}`,
            routeId,
            tripIds: [sorted[i].id, sorted[j].id],
            minTime: sorted[i].timeSlot,
            maxTime: sorted[j].timeSlot,
            timeGapMin: gap,
            uniqueTeachers,
            score: Math.round(score),
          });
        }
      }
    });

    return result.sort((a, b) => b.score - a.score);
  }, [dayTrips, teacherMap]);

  const samePickupClusters = useMemo<SamePickupCluster[]>(() => {
    const active = dayTrips.filter(
      (trip) => trip.status !== 'completed' && isHaLongUbBcMergeCorridorRoute(trip.routeId, routeMap),
    );
    const byPickup = new Map<string, Trip[]>();
    for (const trip of active) {
      const plan = getRoutePlan(trip.routeId, routeMap);
      if (!plan) continue;
      const key = normalizeStopKey(plan.from);
      const list = byPickup.get(key) ?? [];
      list.push(trip);
      byPickup.set(key, list);
    }
    const clusters: SamePickupCluster[] = [];
    for (const [pickupKey, list] of byPickup) {
      if (list.length < 2) continue;
      const destKeys = new Set(
        list
          .map((t) => {
            const p = getRoutePlan(t.routeId, routeMap);
            return p ? normalizeStopKey(p.to) : '';
          })
          .filter(Boolean),
      );
      if (destKeys.size < 2) continue;
      const firstPlan = getRoutePlan(list[0].routeId, routeMap);
      clusters.push({
        pickupKey,
        pickupLabel: firstPlan?.from ?? pickupKey,
        trips: [...list].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
      });
    }
    return clusters.sort((a, b) => a.trips[0].timeSlot.localeCompare(b.trips[0].timeSlot));
  }, [dayTrips, routeMap]);

  const filteredSamePickupClusters = useMemo(() => {
    if (mergeClusterPickupFilter === 'all') return samePickupClusters;
    return samePickupClusters.filter((c) => c.pickupKey === mergeClusterPickupFilter);
  }, [mergeClusterPickupFilter, samePickupClusters]);

  const mergeClusterPickupOptions = useMemo(() => {
    const opts = samePickupClusters.map((c) => ({ key: c.pickupKey, label: c.pickupLabel }));
    return opts;
  }, [samePickupClusters]);

  useEffect(() => {
    if (mergeClusterPickupFilter === 'all') return;
    if (!mergeClusterPickupOptions.some((o) => o.key === mergeClusterPickupFilter)) {
      setMergeClusterPickupFilter('all');
    }
  }, [mergeClusterPickupFilter, mergeClusterPickupOptions]);

  const getTripNote = (tripId: string) => {
    const trip = trips.find((item) => item.id === tripId);
    if (!trip) return '';
    return [
      ...new Set(
        bookings
          .filter(
            (booking) =>
              booking.routeId === trip.routeId &&
              booking.timeSlot === trip.timeSlot &&
              trip.passengerIds.includes(booking.teacherId) &&
              booking.note.trim(),
          )
          .map((booking) => booking.note.trim()),
      ),
    ].join(' | ');
  };

  const getTeacherNames = (trip: (typeof trips)[number]) =>
    trip.passengerIds.map((id) => teacherMap.get(id)?.name).filter(Boolean).join(', ');

  const setSuggestionVote = async (suggestion: SmartSuggestion, shouldVote: boolean) => {
    const nowIso = new Date().toISOString();
    setSuggestionVotes((prev) => ({
      ...prev,
      [suggestion.id]: {
        isVoted: shouldVote,
        votedAt: shouldVote ? nowIso : prev[suggestion.id]?.votedAt ?? null,
        unvotedAt: shouldVote ? prev[suggestion.id]?.unvotedAt ?? null : nowIso,
      },
    }));

    if (!isSupabaseConfigured || !supabase) {
      toast({ title: shouldVote ? 'Đã vote gợi ý (local)' : 'Đã bỏ vote (local)' });
      return;
    }

    const payload = {
      id: suggestion.id,
      suggestion_type: 'merge_opportunity',
      severity: 'info',
      score: suggestion.score,
      reason: {
        timeGapMin: suggestion.timeGapMin,
        routeId: suggestion.routeId,
      },
      trip_ids: suggestion.tripIds,
      status: 'open',
      date_key: selectedDateKey,
      is_voted: shouldVote,
      voted_at: shouldVote ? nowIso : null,
      unvoted_at: shouldVote ? null : nowIso,
    };

    const { error: saveError } = await supabase.from('dispatch_suggestions').upsert(payload, { onConflict: 'id' });
    if (saveError) {
      toast({ title: 'Lưu vote thất bại', description: saveError.message, variant: 'destructive' });
      return;
    }

    const { error: eventError } = await supabase.from('dispatch_events').insert({
      id: crypto.randomUUID(),
      event_type: shouldVote ? 'suggestion_vote' : 'suggestion_unvote',
      actor_role: 'coordinator',
      payload: { suggestionId: suggestion.id, at: nowIso },
      occurred_at: nowIso,
    });
    if (eventError) {
      toast({ title: 'Lưu log vote thất bại', description: eventError.message, variant: 'destructive' });
      return;
    }

    toast({ title: shouldVote ? 'Đã vote gợi ý' : 'Đã bỏ vote gợi ý' });
  };

  const handlePublishSchedule = async () => {
    if (!isSupabaseConfigured) {
      toast({
        title: 'Chưa kết nối máy chủ',
        description: 'Liên hệ người phụ trách để bật đồng bộ trên môi trường triển khai.',
        variant: 'destructive',
      });
      return;
    }
    setPublishingSchedule(true);
    try {
      const teacherIds = new Set(bookingsForDay.map((b) => b.teacherId));
      const teachersWhoBooked = teachers
        .filter((t) => teacherIds.has(t.id))
        .map((t) => ({ id: t.id, name: t.name, phone: t.phone }));

      const result = await publishScheduleToSupabase({
        version: 1,
        dateKey: selectedDateKey,
        publishedAt: new Date().toISOString(),
        dayTrips,
        assignedTrips,
        bookingsForDay,
        teachersWhoBooked,
      });

      if (!result) {
        toast({ title: 'Không lưu được', description: 'Kiểm tra kết nối hoặc thử lại sau.', variant: 'destructive' });
        return;
      }

      toast({
        title: 'Đã chốt & lưu lịch',
        description: `${dayTrips.length} chuyến trong ngày, ${assignedTrips.length} chuyến đã gán xe, ${bookingsForDay.length} đăng ký (${teachersWhoBooked.length} giáo viên).`,
      });

      // Notify all subscribed teachers + coordinators (PWA)
      void dispatchPushEvent(
        'schedule_published',
        {
          title: 'Lịch xe đã được chốt',
          body: `Lịch xe ngày ${selectedDateKey} đã được gửi — ${assignedTrips.length} chuyến có xe.`,
          tag: `schedule_published_${selectedDateKey}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );

      setScheduleOpen(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Lỗi không xác định';
      toast({ title: 'Lưu thất bại', description: msg, variant: 'destructive' });
    } finally {
      setPublishingSchedule(false);
    }
  };

  const handleAdminGateSubmit = () => {
    if (adminPassword.trim() !== getAdminGatePassword()) {
      toast({ title: 'Mật khẩu không đúng', variant: 'destructive' });
      return;
    }
    setCurrentRole('admin');
    setAdminPassword('');
    setAdminGateOpen(false);
    navigate('/admin');
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-orange-50 via-white to-amber-50">
      <PisaProductCredit variant="coordinator" placement="top" />
      <Dialog open={adminGateOpen} onOpenChange={setAdminGateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Vào màn quản trị</DialogTitle>
            <DialogDescription>Nhập mật khẩu quản trị (theo cấu hình máy chủ).</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-gate-pw">Mật khẩu</Label>
            <Input
              id="admin-gate-pw"
              type="password"
              autoComplete="current-password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdminGateSubmit();
              }}
              placeholder="••••••••"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setAdminGateOpen(false)}>
              Hủy
            </Button>
            <Button type="button" onClick={handleAdminGateSubmit}>
              Vào quản trị
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-md border-b border-orange-200/60 shadow-sm shadow-orange-950/5">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-3 sm:py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  navigate('/teacher');
                }}
                title="Về màn giáo viên"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4 text-white" />
                </div>
                <h1 className="text-base sm:text-xl font-bold text-orange-700 truncate leading-tight">
                  Điều Phối Theo Lịch
                </h1>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 border-purple-200 bg-purple-50/80 text-purple-900 hover:bg-purple-100 text-xs h-9"
              onClick={() => setAdminGateOpen(true)}
            >
              <Settings className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">Quản trị</span>
            </Button>
          </div>

          <div className="rounded-xl border border-orange-200/90 bg-gradient-to-br from-orange-50/95 via-white to-amber-50/50 px-3 py-3 sm:px-4 sm:py-3.5 shadow-sm ring-1 ring-orange-100/80">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-orange-900">Thông báo đẩy — Điều phối</p>
                <p className="text-[11px] sm:text-xs leading-snug text-orange-900/80">
                  Nhận tin từ giáo viên (đặt / hủy / tham gia chuyến), cập nhật gán xe và lịch chốt.
                </p>
              </div>
              <div className="w-full shrink-0 sm:w-auto sm:min-w-[11rem] sm:max-w-[16rem]">
                <NotificationToggle role="coordinator" fullWidth className="border-orange-300/90 shadow-sm font-medium" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2">
            <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 text-xs">{totalPassengers} người đặt</Badge>
            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 text-xs">{unassignedTripsCount} chưa gán</Badge>
            <Badge className="bg-green-100 text-green-700 hover:bg-green-100 text-xs">{assignedTrips.length} đã phân</Badge>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] mx-auto w-full p-5 space-y-4">
        <Card className="border-orange-100">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => setSelectedDate((date) => addDays(date, -1))}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <div className="font-semibold text-orange-700 min-w-56 text-center capitalize">
                  {format(selectedDate, 'EEEE, dd/MM/yyyy', { locale: vi })}
                </div>
                <Button variant="outline" size="icon" onClick={() => setSelectedDate((date) => addDays(date, 1))}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => setSelectedDate(new Date())}>
                  Hôm nay
                </Button>
                <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
                  <DialogTrigger asChild>
                    <Button className="bg-orange-500 hover:bg-orange-600">Gửi lịch</Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-5xl">
                    <DialogHeader>
                      <DialogTitle>{format(selectedDate, 'EEEE, dd/MM/yyyy', { locale: vi })}</DialogTitle>
                      <p className="text-sm text-muted-foreground font-normal">
                        Giáo viên đặt xe trong ngày đang xem:{' '}
                        <strong>{bookingsForDay.length}</strong> đăng ký ·{' '}
                        <strong>{new Set(bookingsForDay.map((b) => b.teacherId)).size}</strong> giáo viên.
                      </p>
                    </DialogHeader>
                    <div className="max-h-[60vh] overflow-auto rounded-md border">
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                          <tr className="text-left">
                            <th className="p-2 font-semibold w-20">Giờ</th>
                            <th className="p-2 font-semibold">Tuyến đường</th>
                            <th className="p-2 font-semibold">Giáo viên</th>
                            <th className="p-2 font-semibold">Tài xế</th>
                            <th className="p-2 font-semibold">Xe</th>
                            <th className="p-2 font-semibold">Ghi chú</th>
                          </tr>
                        </thead>
                        <tbody>
                          {assignedTrips.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-3 text-muted-foreground">
                                Không có chuyến đã gán để xem.
                              </td>
                            </tr>
                          ) : (
                            assignedTrips.map((trip) => (
                              <tr key={trip.id} className="border-t align-top">
                                <td className="p-2 font-medium">{trip.timeSlot}</td>
                                <td className="p-2">
                                  <span className={`inline-flex rounded-md border px-2 py-1 text-xs ${routeToneMap.get(trip.routeId) ?? CORRIDOR_PALETTE[0]}`}>
                                    {routeDisplayLabel(trip.routeId)}
                                  </span>
                                </td>
                                <td className="p-2">
                                  {trip.passengerIds.map((id) => teacherMap.get(id)?.name ?? 'N/A').join(', ')}
                                </td>
                                <td className="p-2">{drivers.find((driver) => driver.id === trip.driverId)?.name ?? 'Chưa gán'}</td>
                                <td className="p-2">{vehicles.find((vehicle) => vehicle.id === trip.vehicleId)?.name ?? 'Chưa gán'}</td>
                                <td className="p-2 text-muted-foreground">{getTripNote(trip.id) || '-'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end sm:gap-3">
                      <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>
                        Đóng
                      </Button>
                      <Button
                        type="button"
                        className="bg-orange-500 hover:bg-orange-600"
                        disabled={publishingSchedule || !isSupabaseConfigured}
                        onClick={() => void handlePublishSchedule()}
                      >
                        {publishingSchedule ? 'Đang lưu...' : 'Chốt & lưu lịch'}
                      </Button>
                    </DialogFooter>
                    {!isSupabaseConfigured ? (
                      <p className="text-xs text-destructive text-center px-1">
                        Chưa kết nối máy chủ — không thể lưu lịch. Liên hệ người phụ trách hệ thống.
                      </p>
                    ) : null}
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-emerald-900">Bảng tổng quan chuyến trong ngày</CardTitle>
            <p className="text-xs text-muted-foreground font-normal mt-1">
              Bảng xem nhanh; bấm <strong>Chỉnh sửa</strong> trên từng dòng để sửa chi tiết. Thêm chuyến bằng nút phía trên bảng.
            </p>
          </CardHeader>
          <CardContent className="pt-0">
            <CoordinatorTripsTable
              trips={tripsForTable}
              selectedDate={selectedDate}
              getTripNote={getTripNote}
              needsActionOnly={showOnlyNeedsAction}
              onNeedsActionOnlyChange={setShowOnlyNeedsAction}
            />
          </CardContent>
        </Card>

        <Card className="border-blue-200 bg-blue-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-blue-700">Gợi ý thông minh ({suggestions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {suggestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có gợi ý ghép chuyến phù hợp trong ngày.</p>
            ) : (
              suggestions.slice(0, 6).map((suggestion) => (
                <div key={suggestion.id} className="rounded border bg-white p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium text-sm">
                          {routeDisplayLabel(suggestion.routeId)} — {suggestion.minTime} {'->'} {suggestion.maxTime}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Đề xuất liên hệ vì lệch {suggestion.timeGapMin} phút, điểm ưu tiên {suggestion.score}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setSelectedSuggestion(suggestion)}>
                      Chi tiết
                    </Button>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <Button size="sm" variant="secondary" onClick={() => void setSuggestionVote(suggestion, true)}>
                      Vote
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void setSuggestionVote(suggestion, false)}>
                      Bỏ vote
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {suggestionVotes[suggestion.id]?.votedAt
                        ? `Vote lúc ${format(parseISO(suggestionVotes[suggestion.id].votedAt!), 'HH:mm:ss dd/MM/yyyy')}`
                        : 'Chưa vote'}
                      {suggestionVotes[suggestion.id]?.unvotedAt
                        ? ` • Bỏ vote lúc ${format(parseISO(suggestionVotes[suggestion.id].unvotedAt!), 'HH:mm:ss dd/MM/yyyy')}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-2">
                    {suggestion.uniqueTeachers.map((teacher) => (
                      <button
                        key={teacher.id}
                        onDoubleClick={() => void copyPhone(teacher.phone)}
                        onTouchEnd={() => handlePhoneTouch(`${suggestion.id}-${teacher.id}`, teacher.phone)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs bg-slate-50 hover:bg-slate-100"
                        title="Double click / double tap để copy"
                      >
                        <PhoneCall className="w-3 h-3" /> {teacher.name}: {teacher.phone}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader className="pb-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <CardTitle className="text-base text-amber-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                Cùng điểm đón — khác đích (
                {mergeClusterPickupFilter !== 'all' && samePickupClusters.length !== filteredSamePickupClusters.length
                  ? `${filteredSamePickupClusters.length} / ${samePickupClusters.length}`
                  : filteredSamePickupClusters.length}
                )
              </CardTitle>
              {mergeClusterPickupOptions.length > 0 ? (
                <div className="flex flex-col gap-1 sm:items-end shrink-0">
                  <Label className="text-[11px] text-muted-foreground">Lọc theo điểm xuất phát</Label>
                  <Select
                    value={mergeClusterPickupFilter}
                    onValueChange={(v) => setMergeClusterPickupFilter(v as 'all' | string)}
                  >
                    <SelectTrigger className="h-8 w-[min(100%,220px)] text-xs bg-white">
                      <SelectValue placeholder="Tất cả" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả điểm đón</SelectItem>
                      {mergeClusterPickupOptions.map((o) => (
                        <SelectItem key={o.key} value={o.key}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground font-normal mt-1">
              Chỉ các tuyến tiện đường từ Hạ Long đi <strong>Uông Bí</strong> hoặc <strong>Bãi Cháy</strong> (có thể ghép chung, ví dụ 3 GV đi Uông Bí + 1 GV đi Bãi Cháy).{' '}
              <strong>Không</strong> hiển thị tuyến qua <strong>Cẩm Phả</strong> (chiều ngược hướng xét ghép). Hệ thống không tự ghép — kiểm tra giờ và chỗ trước khi điều phối.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {samePickupClusters.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có nhóm chuyến cùng điểm đón nhưng khác đích trong ngày (theo hành lang HL → Uông Bí / Bãi Cháy).</p>
            ) : filteredSamePickupClusters.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có nhóm nào khớp bộ lọc điểm đón.</p>
            ) : (
              filteredSamePickupClusters.map((cluster) => (
                <div key={cluster.pickupKey} className="rounded border border-amber-200/80 bg-white p-3 space-y-2">
                  <div className="text-sm font-semibold text-amber-950">Đón: {cluster.pickupLabel}</div>
                  <ul className="space-y-2 text-sm">
                    {cluster.trips.map((trip) => {
                      const routeLabel = routeDisplayLabel(trip.routeId);
                      const driverName = drivers.find((d) => d.id === trip.driverId)?.name;
                      const vehicleName = vehicles.find((v) => v.id === trip.vehicleId)?.name;
                      const assigned = Boolean(trip.vehicleId && trip.driverId);
                      return (
                        <li key={trip.id} className="rounded-md border bg-amber-50/30 px-2 py-1.5">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className={`inline-flex rounded border px-1.5 py-0.5 text-xs ${routeToneMap.get(trip.routeId) ?? CORRIDOR_PALETTE[0]}`}>
                              {routeLabel}
                            </span>
                            <span className="font-medium">{trip.timeSlot}</span>
                            <span className="text-muted-foreground">Tổng: {trip.passengerIds.length}</span>
                            {!assigned && (
                              <span className="text-xs text-amber-800 font-medium">Chưa gán xe/tài xế</span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                            {renderPassengerByStop(trip)}
                            {assigned ? (
                              <>
                                {' · '}
                                Xe: {vehicleName ?? '—'} · TX: {driverName ?? '—'}
                              </>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-red-200 bg-red-50/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-red-700">Từ chối ghép chuyến ({declinedMerges.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {declinedMerges.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có ghi nhận từ chối ghép trong ngày.</p>
            ) : (
              declinedMerges.map((item) => (
                <div key={item.id} className="rounded border bg-white p-2 text-sm">
                  <div className="font-medium">{teacherMap.get(item.teacherId)?.name ?? 'N/A'} từ chối ghép</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Tuyến: {routeDisplayLabel(item.routeId)} • Yêu cầu: {item.requestedTimeSlot} •
                    Chuyến đề xuất: {item.candidateTimeSlot}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Dialog open={Boolean(selectedSuggestion)} onOpenChange={(open) => !open && setSelectedSuggestion(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Chi tiết gợi ý liên hệ</DialogTitle>
            </DialogHeader>
            {selectedSuggestion && (
              <div className="space-y-3">
                <div className="text-sm">
                  <b>Tuyến:</b> {routeDisplayLabel(selectedSuggestion.routeId)} | <b>Khung giờ:</b> {selectedSuggestion.minTime} - {selectedSuggestion.maxTime}
                </div>
                <div className="text-sm text-muted-foreground">
                  Không tự ghép chuyến. Điều phối viên chủ động liên hệ để trao đổi với giáo viên.
                </div>
                <div className="space-y-2">
                  {selectedSuggestion.uniqueTeachers.map((teacher) => (
                    <button
                      key={teacher.id}
                      onDoubleClick={() => void copyPhone(teacher.phone)}
                      onTouchEnd={() => handlePhoneTouch(`detail-${selectedSuggestion.id}-${teacher.id}`, teacher.phone)}
                      className="w-full text-left rounded border p-2 bg-slate-50 hover:bg-slate-100"
                    >
                      <div className="font-medium">{teacher.name}</div>
                      <div className="text-sm text-muted-foreground">{teacher.phone} (double click/tap để copy)</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        
      </main>
    </div>
  );
};

export default CoordinatorView;

