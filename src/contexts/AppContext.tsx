import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { format } from 'date-fns';
import {
  Teacher, Driver, Vehicle, Route, Trip, Booking,
  initialTeachers, initialDrivers, initialVehicles, initialRoutes,
} from '@/data/initialData';
import { defaultDropoffStop } from '@/lib/routeStops';
import {
  fetchRemoteSnapshot,
  syncSnapshot,
  subscribeToPublicTableChanges,
  type MergeDecisionRecord,
} from '@/integrations/supabase/repository';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import { normalizePhoneDigits } from '@/lib/phone';
import {
  findMergeOpportunityInTrips,
  isTripOnOperatingDate,
  isWithin30Min,
  areRoutesCrossCompatible,
  resolveMergedRouteId,
  timeDiffInMinutes,
} from '@/lib/dispatchMerge';
import type { MergeOpportunity } from '@/lib/dispatchMerge';
import { getTripSeatLimit } from '@/lib/tripCapacity';
import {
  dispatchPushEvent,
  PUSH_URL_SCHOOL_OVERVIEW,
  SCHOOL_WIDE_PUSH_ROLES,
} from '@/lib/pushNotifications';

export type { MergeOpportunity };

export interface AppState {
  teachers: Teacher[];
  drivers: Driver[];
  vehicles: Vehicle[];
  routes: Route[];
  trips: Trip[];
  bookings: Booking[];
}

export type MergeDecisionLog = MergeDecisionRecord;

interface AppContextType extends AppState {
  setTeachers: (t: Teacher[]) => void;
  setDrivers: (d: Driver[]) => void;
  setVehicles: (v: Vehicle[]) => void;
  setRoutes: (r: Route[]) => void;
  /** Đồng bộ Supabase ngay sau khi cập nhật state (khi cấu hình). Lỗi mạng/server → throw. */
  addBooking: (
    b: Omit<Booking, 'id' | 'createdAt' | 'scheduleDate'> & { scheduleDate: string },
    decision?: 'accepted' | 'declined' | 'auto',
  ) => Promise<void>;
  joinTrip: (tripId: string, teacherId: string) => void;
  leaveTrip: (tripId: string, teacherId: string) => void;
  assignVehicle: (tripId: string, vehicleId: string, driverId?: string | null, timeSlot?: string) => void;
  /** Gán nhiều chuyến trong một lần cập nhật state (vd. tự động gán). */
  assignVehiclesBatch: (items: { tripId: string; vehicleId: string; driverId?: string | null }[]) => void;
  assignDriversBatch: (items: { tripId: string; driverId: string | null }[]) => void;
  assignDriver: (tripId: string, driverId: string | null) => void;
  unassignTrip: (tripId: string) => void;
  updateTrip: (
    tripId: string,
    updates: Partial<
      Pick<
        Trip,
        | 'routeId'
        | 'vehicleId'
        | 'driverId'
        | 'timeSlot'
        | 'status'
        | 'isExternalDispatch'
        | 'passengerIds'
        | 'passengerDropoffs'
      >
    >
  ) => void;
  createTrip: (trip: Omit<Trip, 'id' | 'createdAt'>) => void;
  deleteTrip: (tripId: string) => void;
  getVehicleSeats: (vehicleId: string) => number;
  findMatchingTrips: (routeId: string, timeSlot: string) => Trip[];
  findMergeOpportunity: (routeId: string, timeSlot: string, teacherId?: string, operatingDateKey?: string) => MergeOpportunity | null;
  mergeDecisions: MergeDecisionLog[];
  /** Tìm GV theo SĐT (chuẩn hóa) hoặc tạo mới — đồng bộ Supabase theo luồng state hiện có. */
  ensureTeacherProfile: (name: string, phone: string) => Teacher;
  /** Đẩy snapshot lên Supabase ngay (sau Lưu quản trị); `patch` gộp với state hiện tại để không mất dữ liệu trước khi React commit. */
  pushRemoteSnapshot: (patch?: Partial<AppState>) => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

function defaultAppState(): AppState {
  return {
    teachers: initialTeachers,
    drivers: initialDrivers,
    vehicles: initialVehicles,
    routes: initialRoutes,
    trips: [],
    bookings: [],
  };
}

/** Không còn lưu state nghiệp vụ (chuyến/đặt xe/…) vào localStorage — chỉ bootstrap từ Supabase. */
function loadState(): AppState {
  return defaultAppState();
}

/** Bổ sung SĐT từ seed bundle khi API trả thiếu (cùng id — thường khớp bảng đã seed). */
function hydrateTeacherPhonesFromSeed(remote: Teacher[], seed: Teacher[]): Teacher[] {
  const seedPhoneById = new Map(seed.map((t) => [t.id, t.phone]));
  return remote.map((t) => {
    const p = String(t.phone ?? '').trim();
    if (p !== '') return { ...t, phone: p };
    const fb = seedPhoneById.get(t.id);
    return fb != null && String(fb).trim() !== '' ? { ...t, phone: String(fb).trim() } : { ...t, phone: '' };
  });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(loadState);
  const stateRef = useRef(state);
  stateRef.current = state;

  /** Xóa bản snapshot local cũ (không còn dùng). */
  useEffect(() => {
    try {
      localStorage.removeItem('carpoolApp');
      localStorage.removeItem('carpoolMergeDecisions');
    } catch {
      /* ignore */
    }
  }, []);
  const [mergeDecisions, setMergeDecisions] = useState<MergeDecisionLog[]>([]);
  const buildSplitTrip = useCallback(
    (
      sourceTrip: Trip,
      teacherId: string,
      routes: Route[],
      scheduleDateKey?: string,
    ): Trip => {
      const routeName = routes.find((route) => route.id === sourceTrip.routeId)?.name ?? '';
      const drop = defaultDropoffStop(routeName);
      return {
        id: crypto.randomUUID(),
        routeId: sourceTrip.routeId,
        timeSlot: sourceTrip.timeSlot,
        vehicleId: null,
        driverId: null,
        passengerIds: [teacherId],
        passengerDropoffs: { [teacherId]: drop },
        status: 'pending',
        createdAt: scheduleDateKey
          ? new Date(`${scheduleDateKey}T12:00:00`).toISOString()
          : new Date().toISOString(),
      };
    },
    [],
  );

  const mergeDecisionsRef = useRef(mergeDecisions);
  mergeDecisionsRef.current = mergeDecisions;
  const hasBootstrapped = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const realtimeDebounceRef = useRef<number | null>(null);
  /** Sau pushRemoteSnapshot thành công, bỏ qua một lần sync debounce (tránh gọi syncSnapshot hai lần liền). */
  const suppressBackgroundSyncUntilRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      if (!isSupabaseConfigured || hasBootstrapped.current) {
        hasBootstrapped.current = true;
        return;
      }

      try {
        let remote = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            remote = await fetchRemoteSnapshot();
            break;
          } catch (fetchError) {
            if (attempt === 2) throw fetchError;
            await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
          }
        }
        if (!remote || cancelled) return;

        const hasRemoteData =
          remote.teachers.length > 0 ||
          remote.drivers.length > 0 ||
          remote.vehicles.length > 0 ||
          remote.routes.length > 0 ||
          remote.trips.length > 0 ||
          remote.bookings.length > 0 ||
          remote.mergeDecisions.length > 0;

        if (hasRemoteData) {
          setState({
            teachers: hydrateTeacherPhonesFromSeed(remote.teachers, initialTeachers),
            drivers: remote.drivers,
            vehicles: remote.vehicles,
            routes: remote.routes,
            trips: remote.trips,
            bookings: remote.bookings,
          });
          setMergeDecisions(remote.mergeDecisions);
        } else {
          await syncSnapshot({ ...stateRef.current, mergeDecisions: mergeDecisionsRef.current });
        }
      } catch (error) {
        console.error('Supabase bootstrap failed', error);
      } finally {
        suppressBackgroundSyncUntilRef.current = Date.now() + 600;
        hasBootstrapped.current = true;
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !hasBootstrapped.current) return;

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(() => {
      if (Date.now() < suppressBackgroundSyncUntilRef.current) return;
      void syncSnapshot({ ...stateRef.current, mergeDecisions: mergeDecisionsRef.current }).catch((error) => {
        console.error('Supabase sync failed', error);
      });
    }, 500);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [state, mergeDecisions]);

  useEffect(() => {
    const flush = () => {
      if (!isSupabaseConfigured) return;
      void syncSnapshot({ ...stateRef.current, mergeDecisions: mergeDecisionsRef.current }).catch((err) =>
        console.warn('Supabase flush on leave failed', err),
      );
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  /** Cập nhật UI khi client khác (GV / điều phối) thay đổi dữ liệu trên Supabase. */
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const scheduleRefetch = () => {
      if (!hasBootstrapped.current) return;
      if (realtimeDebounceRef.current !== null) window.clearTimeout(realtimeDebounceRef.current);
      realtimeDebounceRef.current = window.setTimeout(() => {
        realtimeDebounceRef.current = null;
        if (Date.now() < suppressBackgroundSyncUntilRef.current) return;
        void (async () => {
          try {
            const remote = await fetchRemoteSnapshot();
            if (!remote) return;
            suppressBackgroundSyncUntilRef.current = Date.now() + 1200;
            setState({
              teachers: hydrateTeacherPhonesFromSeed(remote.teachers, initialTeachers),
              drivers: remote.drivers,
              vehicles: remote.vehicles,
              routes: remote.routes,
              trips: remote.trips,
              bookings: remote.bookings,
            });
            setMergeDecisions(remote.mergeDecisions);
          } catch (e) {
            console.error('Realtime refetch failed', e);
          }
        })();
      }, 400);
    };

    const unsubscribe = subscribeToPublicTableChanges(scheduleRefetch);
    return () => {
      if (realtimeDebounceRef.current !== null) window.clearTimeout(realtimeDebounceRef.current);
      unsubscribe();
    };
  }, []);

  const ensureTeacherProfile = useCallback((name: string, phone: string): Teacher => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Vui lòng nhập tên.');
    }
    const digits = normalizePhoneDigits(phone);
    if (digits.length < 9) {
      throw new Error('Số điện thoại cần ít nhất 9 chữ số.');
    }
    const s = stateRef.current;
    const existing = s.teachers.find((t) => normalizePhoneDigits(t.phone) === digits);
    if (existing) {
      if (existing.name !== trimmedName) {
        const updated: Teacher = { ...existing, name: trimmedName };
        setState((prev) => ({
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === existing.id ? updated : t)),
        }));
        return updated;
      }
      return existing;
    }
    const newT: Teacher = { id: crypto.randomUUID(), name: trimmedName, phone: digits };
    setState((prev) => ({ ...prev, teachers: [...prev.teachers, newT] }));
    return newT;
  }, []);

  const setTeachers = useCallback((teachers: Teacher[]) => setState(s => ({ ...s, teachers })), []);
  const setDrivers = useCallback((drivers: Driver[]) => setState(s => ({ ...s, drivers })), []);
  const setVehicles = useCallback((vehicles: Vehicle[]) => setState(s => ({ ...s, vehicles })), []);
  const setRoutes = useCallback((routes: Route[]) => setState(s => ({ ...s, routes })), []);

  const pushRemoteSnapshot = useCallback(async (patch?: Partial<AppState>) => {
    if (!isSupabaseConfigured) {
      throw new Error(
        'Chưa cấu hình Supabase (thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY khi build).',
      );
    }
    const base = stateRef.current;
    await syncSnapshot({
      teachers: patch?.teachers ?? base.teachers,
      drivers: patch?.drivers ?? base.drivers,
      vehicles: patch?.vehicles ?? base.vehicles,
      routes: patch?.routes ?? base.routes,
      trips: patch?.trips ?? base.trips,
      bookings: patch?.bookings ?? base.bookings,
      mergeDecisions: mergeDecisionsRef.current,
    });
    suppressBackgroundSyncUntilRef.current = Date.now() + 550;
  }, []);

  const addBooking = useCallback(
    async (
      b: Omit<Booking, 'id' | 'createdAt' | 'scheduleDate'> & { scheduleDate: string },
      decision: 'accepted' | 'declined' | 'auto' = 'auto',
    ) => {
      if (!isSupabaseConfigured) {
        throw new Error(
          'Chưa cấu hình Supabase (thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY khi build).',
        );
      }

      const { scheduleDate } = b;
      const opportunityForLog =
        decision !== 'auto'
          ? findMergeOpportunityInTrips(
              state.trips,
              b.routeId,
              b.timeSlot,
              state.vehicles,
              state.routes,
              b.teacherId,
              scheduleDate,
            )
          : null;

      flushSync(() => {
        setState((s) => {
          const booking: Booking = {
            ...b,
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            scheduleDate,
          };
          const newBookings = [...s.bookings, booking];

          const matchingTrip = s.trips
            .filter((trip) => {
              const hasSeat = trip.passengerIds.length < getTripSeatLimit(trip.vehicleId, s.vehicles);
              const canMerge =
                areRoutesCrossCompatible(trip.routeId, b.routeId, s.routes) &&
                resolveMergedRouteId(trip.routeId, b.routeId, s.routes) !== null;
              return (
                isTripOnOperatingDate(trip, scheduleDate) &&
                !trip.passengerIds.includes(b.teacherId) &&
                canMerge &&
                isWithin30Min(trip.timeSlot, b.timeSlot) &&
                hasSeat
              );
            })
            .sort(
              (left, right) =>
                timeDiffInMinutes(left.timeSlot, b.timeSlot) - timeDiffInMinutes(right.timeSlot, b.timeSlot),
            )[0];

          let newTrips = [...s.trips];
          const shouldMerge = matchingTrip && (decision === 'accepted' || decision === 'auto');
          if (shouldMerge) {
            const mergedRouteId = resolveMergedRouteId(matchingTrip.routeId, b.routeId, s.routes) ?? matchingTrip.routeId;
            const bookingRouteName = s.routes.find((r) => r.id === b.routeId)?.name ?? '';
            const drop = defaultDropoffStop(bookingRouteName);
            newTrips = newTrips.map((t) =>
              t.id === matchingTrip.id
                ? {
                    ...t,
                    routeId: mergedRouteId,
                    passengerIds: [...t.passengerIds, b.teacherId],
                    passengerDropoffs: { ...(t.passengerDropoffs ?? {}), [b.teacherId]: drop },
                  }
                : t,
            );
          } else {
            const routeName = s.routes.find((r) => r.id === b.routeId)?.name ?? '';
            const drop = defaultDropoffStop(routeName);
            const trip: Trip = {
              id: crypto.randomUUID(),
              routeId: b.routeId,
              timeSlot: b.timeSlot,
              vehicleId: null,
              driverId: null,
              passengerIds: [b.teacherId],
              passengerDropoffs: { [b.teacherId]: drop },
              status: 'pending',
              createdAt: new Date(`${scheduleDate}T12:00:00`).toISOString(),
            };
            newTrips.push(trip);
          }

          return { ...s, bookings: newBookings, trips: newTrips };
        });
      });

      if (decision !== 'auto' && opportunityForLog) {
        const now = new Date().toISOString();
        flushSync(() => {
          setMergeDecisions((prev) =>
            [
              {
                id: crypto.randomUUID(),
                teacherId: b.teacherId,
                routeId: b.routeId,
                requestedTimeSlot: b.timeSlot,
                candidateTripId: opportunityForLog.tripId,
                candidateTimeSlot: opportunityForLog.tripTimeSlot,
                decision,
                createdAt: now,
              },
              ...prev,
            ].slice(0, 500),
          );
        });
      }

      try {
        await pushRemoteSnapshot();
      } catch (error) {
        console.error('addBooking: đồng bộ Supabase thất bại', error);
        throw error;
      }

      // Notify all subscribed teachers + coordinators (PWA)
      const teacherName =
        stateRef.current.teachers.find((t) => t.id === b.teacherId)?.name ?? 'Giáo viên';
      void dispatchPushEvent(
        'booking_new',
        {
          title: 'Đặt xe mới',
          body: `${teacherName} vừa đặt chuyến lúc ${b.timeSlot}`,
          tag: `booking_new_${b.teacherId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
    },
    [state.trips, state.vehicles, state.routes, pushRemoteSnapshot],
  );

  const joinTrip = useCallback(
    (tripId: string, teacherId: string) => {
      setState((s) => {
        const targetTrip = s.trips.find((trip) => trip.id === tripId);
        if (!targetTrip || targetTrip.passengerIds.includes(teacherId)) return s;

        const maxSeats = getTripSeatLimit(targetTrip.vehicleId, s.vehicles);
        if (targetTrip.passengerIds.length >= maxSeats) {
          return {
            ...s,
            trips: [...s.trips, buildSplitTrip(targetTrip, teacherId, s.routes)],
          };
        }

        const routeName = s.routes.find((route) => route.id === targetTrip.routeId)?.name ?? '';
        const drop = defaultDropoffStop(routeName);
        return {
          ...s,
          trips: s.trips.map((trip) =>
            trip.id === tripId
              ? {
                  ...trip,
                  passengerIds: [...trip.passengerIds, teacherId],
                  passengerDropoffs: { ...(trip.passengerDropoffs ?? {}), [teacherId]: drop },
                }
              : trip,
          ),
        };
      });

      // Notify coordinators (fire-and-forget)
      const teacherName =
        stateRef.current.teachers.find((t) => t.id === teacherId)?.name ?? 'Giáo viên';
      const trip = stateRef.current.trips.find((t) => t.id === tripId);
      void dispatchPushEvent(
        'teacher_joined',
        {
          title: 'Giáo viên tham gia chuyến',
          body: `${teacherName} tham gia chuyến lúc ${trip?.timeSlot ?? ''}`,
          tag: `teacher_joined_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
    },
    [buildSplitTrip],
  );

  const leaveTrip = useCallback((tripId: string, teacherId: string) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    setState(s => ({
      ...s,
      trips: s.trips
        .map((t) => {
          if (t.id !== tripId) return t;
          const { [teacherId]: _removed, ...restDropoffs } = t.passengerDropoffs ?? {};
          return {
            ...t,
            passengerIds: t.passengerIds.filter((id) => id !== teacherId),
            passengerDropoffs: Object.keys(restDropoffs).length > 0 ? restDropoffs : undefined,
          };
        })
        .filter((t) => t.passengerIds.length > 0),
    }));

    // Notify coordinators (fire-and-forget)
    const teacherName =
      stateRef.current.teachers.find((t) => t.id === teacherId)?.name ?? 'Giáo viên';
    void dispatchPushEvent(
      'booking_cancelled',
      {
        title: 'Giáo viên hủy chuyến',
        body: `${teacherName} đã hủy chuyến lúc ${trip?.timeSlot ?? ''}`,
        tag: `booking_cancelled_${teacherId}`,
        url: PUSH_URL_SCHOOL_OVERVIEW,
      },
      { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
    );
  }, []);

  const assignVehicle = useCallback((tripId: string, vehicleId: string, driverId?: string | null, timeSlot?: string) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    setState(s => ({
      ...s,
      trips: s.trips.map(t =>
        t.id === tripId
          ? {
              ...t,
              vehicleId,
              driverId: driverId ?? null,
              timeSlot: timeSlot ?? t.timeSlot,
              isExternalDispatch: false,
              status: 'assigned' as const,
            }
          : t
      ),
    }));

    if (trip) {
      const effectiveTimeSlot = timeSlot ?? trip.timeSlot;
      void dispatchPushEvent(
        'vehicle_assigned',
        {
          title: 'Xe đã được gán',
          body: `Chuyến lúc ${effectiveTimeSlot} đã có xe. Xem tab Lịch xe.`,
          tag: `vehicle_assigned_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
      // Notify driver if assigned
      if (driverId) {
        void dispatchPushEvent(
          'driver_assigned',
          {
            title: 'Bạn được gán chuyến',
            body: `Bạn được gán lái chuyến lúc ${effectiveTimeSlot}`,
            tag: `driver_assigned_${tripId}`,
            url: PUSH_URL_SCHOOL_OVERVIEW,
          },
          { targetDriverIds: [driverId] },
        );
      }
    }
  }, []);

  const assignVehiclesBatch = useCallback((items: { tripId: string; vehicleId: string; driverId?: string | null }[]) => {
    if (items.length === 0) return;
    const byTrip = new Map(items.map((x) => [x.tripId, x]));
    // Snapshot trips before mutation for push notifications
    const affectedTrips = stateRef.current.trips.filter((t) => byTrip.has(t.id));
    setState((s) => ({
      ...s,
      trips: s.trips.map((t) => {
        const u = byTrip.get(t.id);
        if (!u) return t;
        return {
          ...t,
          vehicleId: u.vehicleId,
          driverId: u.driverId ?? null,
          isExternalDispatch: false,
          status: 'assigned' as const,
        };
      }),
    }));

    // Collect all affected teacher ids and driver ids, then send a single notification each
    const allDriverIds = [
      ...new Set(
        items
          .map((x) => x.driverId)
          .filter((d): d is string => Boolean(d)),
      ),
    ];
    if (affectedTrips.length > 0) {
      void dispatchPushEvent(
        'vehicle_assigned',
        {
          title: 'Xe đã được xếp',
          body: `${affectedTrips.length} chuyến vừa được gán xe. Xem tab Lịch xe.`,
          tag: 'vehicle_assigned_batch',
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
    }
    if (allDriverIds.length > 0) {
      void dispatchPushEvent(
        'driver_assigned',
        {
          title: 'Bạn được gán chuyến',
          body: `Bạn được gán lái trong đợt xếp ${affectedTrips.length} chuyến.`,
          tag: 'driver_assigned_batch',
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetDriverIds: allDriverIds },
      );
    }
  }, []);

  const assignDriversBatch = useCallback((items: { tripId: string; driverId: string | null }[]) => {
    if (items.length === 0) return;
    const byTrip = new Map(items.map((x) => [x.tripId, x.driverId]));
    setState((s) => ({
      ...s,
      trips: s.trips.map((t) => {
        const did = byTrip.get(t.id);
        if (did === undefined) return t;
        const assigned = Boolean(t.vehicleId || t.isExternalDispatch);
        return {
          ...t,
          driverId: did,
          status: assigned ? ('assigned' as const) : ('pending' as const),
        };
      }),
    }));

    const newDriverIds = [...new Set(items.map((x) => x.driverId).filter((d): d is string => Boolean(d)))];
    if (newDriverIds.length > 0) {
      void dispatchPushEvent(
        'driver_assigned',
        {
          title: 'Phân công tài xế',
          body: 'Điều phối đã cập nhật phân công lái. Xem tab Lịch xe.',
          tag: 'driver_assigned_batch',
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES, targetDriverIds: newDriverIds },
      );
    }
  }, []);

  const assignDriver = useCallback((tripId: string, driverId: string | null) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    const prevDriverId = trip?.driverId ?? null;
    setState(s => ({
      ...s,
      trips: s.trips.map(t => {
        if (t.id !== tripId) return t;
        const assigned = Boolean(t.vehicleId || t.isExternalDispatch);
        return {
          ...t,
          driverId,
          status: assigned ? ('assigned' as const) : ('pending' as const),
        };
      }),
    }));

    if (driverId) {
      void dispatchPushEvent(
        'driver_assigned',
        {
          title: 'Phân công tài xế',
          body: `Có cập nhật lái chuyến lúc ${trip?.timeSlot ?? ''}. Xem tab Lịch xe.`,
          tag: `driver_assigned_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES, targetDriverIds: [driverId] },
      );
    } else if (prevDriverId) {
      void dispatchPushEvent(
        'driver_unassigned',
        {
          title: 'Gỡ phân công lái',
          body: `Chuyến lúc ${trip?.timeSlot ?? ''}: đã gỡ tài xế. Xem Lịch xe.`,
          tag: `driver_unassigned_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES, targetDriverIds: [prevDriverId] },
      );
    }
  }, []);

  const unassignTrip = useCallback((tripId: string) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    setState(s => ({
      ...s,
      trips: s.trips.map(t =>
        t.id === tripId
          ? { ...t, vehicleId: null, driverId: null, isExternalDispatch: false, status: 'pending' as const }
          : t
      ),
    }));

    if (trip) {
      void dispatchPushEvent(
        'vehicle_unassigned',
        {
          title: 'Xe bị thu hồi',
          body: `Chuyến lúc ${trip.timeSlot} chưa có xe. Điều phối sẽ cập nhật — xem Lịch xe.`,
          tag: `vehicle_unassigned_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
      if (trip.driverId) {
        void dispatchPushEvent(
          'driver_unassigned',
          {
            title: 'Gỡ phân công lái',
            body: `Chuyến lúc ${trip.timeSlot}: thu hồi xe & lái. Xem Lịch xe.`,
            tag: `driver_unassigned_${tripId}`,
            url: PUSH_URL_SCHOOL_OVERVIEW,
          },
          { targetRoles: SCHOOL_WIDE_PUSH_ROLES, targetDriverIds: [trip.driverId] },
        );
      }
    }
  }, []);

  const updateTrip = useCallback((
    tripId: string,
    updates: Partial<
      Pick<
        Trip,
        | 'routeId'
        | 'vehicleId'
        | 'driverId'
        | 'timeSlot'
        | 'status'
        | 'isExternalDispatch'
        | 'passengerIds'
        | 'passengerDropoffs'
      >
    >
  ) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    setState(s => ({
      ...s,
      trips: s.trips.map(t => (t.id === tripId ? { ...t, ...updates } : t)),
    }));

    // Notify passengers when departure time changes
    if (trip && updates.timeSlot && updates.timeSlot !== trip.timeSlot) {
      void dispatchPushEvent(
        'trip_time_changed',
        {
          title: 'Giờ xe thay đổi',
          body: `Một chuyến đổi giờ: ${trip.timeSlot} → ${updates.timeSlot}`,
          tag: `trip_time_changed_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
    }
  }, []);

  const createTrip = useCallback((trip: Omit<Trip, 'id' | 'createdAt'>) => {
    setState(s => ({
      ...s,
      trips: [...s.trips, { ...trip, id: crypto.randomUUID(), createdAt: new Date().toISOString() }],
    }));
  }, []);

  const deleteTrip = useCallback((tripId: string) => {
    const trip = stateRef.current.trips.find((t) => t.id === tripId);
    setState(s => ({ ...s, trips: s.trips.filter(t => t.id !== tripId) }));

    if (trip) {
      void dispatchPushEvent(
        'trip_cancelled',
        {
          title: 'Chuyến bị hủy',
          body: `Chuyến lúc ${trip.timeSlot} đã bị xóa. Kiểm tra Lịch xe.`,
          tag: `trip_cancelled_${tripId}`,
          url: PUSH_URL_SCHOOL_OVERVIEW,
        },
        { targetRoles: SCHOOL_WIDE_PUSH_ROLES },
      );
    }
  }, []);

  const getVehicleSeats = useCallback((vehicleId: string) => {
    return state.vehicles.find(v => v.id === vehicleId)?.seats ?? 0;
  }, [state.vehicles]);

  const findMatchingTrips = useCallback((routeId: string, timeSlot: string) => {
    return state.trips.filter(t =>
      areRoutesCrossCompatible(t.routeId, routeId, state.routes) &&
      isWithin30Min(t.timeSlot, timeSlot)
    );
  }, [state.routes, state.trips]);

  const findMergeOpportunity = useCallback((routeId: string, timeSlot: string, teacherId?: string, operatingDateKey?: string) => {
    const day = operatingDateKey ?? format(new Date(), 'yyyy-MM-dd');
    return findMergeOpportunityInTrips(state.trips, routeId, timeSlot, state.vehicles, state.routes, teacherId, day);
  }, [state.trips, state.vehicles, state.routes]);

  return (
    <AppContext.Provider value={{
      ...state, setTeachers, setDrivers, setVehicles, setRoutes,
      addBooking, joinTrip, leaveTrip, assignVehicle, assignVehiclesBatch, assignDriversBatch, assignDriver, unassignTrip, updateTrip, createTrip, deleteTrip,
      getVehicleSeats, findMatchingTrips, findMergeOpportunity, mergeDecisions,
      ensureTeacherProfile, pushRemoteSnapshot,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
