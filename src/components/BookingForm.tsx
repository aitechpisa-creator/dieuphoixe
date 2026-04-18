import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useLocale } from '@/contexts/LocaleContext';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Send } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { MergeOpportunity } from '@/contexts/AppContext';
import { parseRouteStopList } from '@/lib/routeStops';
import { cn } from '@/lib/utils';

interface BookingFormProps {
  selectedTeacherId: string;
  /** YYYY-MM-DD — ngày vận hành (ghép chuyến / lọc chuyến cùng ngày). */
  scheduleDateKey: string;
  /** Gộp vào layout ô cố định (vd. khung vuông bên trái). */
  cardClassName?: string;
}

type BookingFormPayload = {
  teacherId: string;
  routeId: string;
  timeSlot: string;
  note: string;
  scheduleDate: string;
};

type TeacherPreference = {
  /** normalizeStop(điểm đi) */
  originKey: string;
  hour: string;
  minute: '00' | '15' | '30' | '45';
  routeId?: string;
};

const PREF_STORAGE_KEY = 'carpoolTeacherBookingPrefs_v4';
const LAST_STORAGE_KEY = 'carpoolTeacherLastBooking_v3';
const minuteOptions: Array<'00' | '15' | '30' | '45'> = ['00', '15', '30', '45'];
const hourOptions = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));

function normalizeStop(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Ưu tiên sessionStorage (hết khi đóng tab); migrate một lần từ localStorage cũ. */
function migrateLegacyLocalToSession(key: string) {
  try {
    const legacy = localStorage.getItem(key);
    if (!legacy) return;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, legacy);
    }
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readStore<T>(key: string): Record<string, T> {
  migrateLegacyLocalToSession(key);
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStore<T>(key: string, teacherId: string, value: T) {
  migrateLegacyLocalToSession(key);
  const current = readStore<T>(key);
  current[teacherId] = value;
  sessionStorage.setItem(key, JSON.stringify(current));
}

type OriginGroup = { displayOrigin: string; options: { id: string; name: string }[] };

function buildOriginGroups(routes: { id: string; name: string }[]): [string, OriginGroup][] {
  const map = new Map<string, OriginGroup>();
  for (const route of routes) {
    const stops = route.name.split('→').map((p) => p.trim()).filter(Boolean);
    if (stops.length < 2) continue;
    const key = normalizeStop(stops[0]);
    const cur = map.get(key);
    const displayOrigin = cur?.displayOrigin ?? stops[0];
    const options = [...(cur?.options ?? []), { id: route.id, name: route.name }];
    map.set(key, { displayOrigin, options });
  }
  for (const g of map.values()) {
    g.options.sort((a, b) => {
      const ia = routes.findIndex((r) => r.id === a.id);
      const ib = routes.findIndex((r) => r.id === b.id);
      return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
    });
  }
  return [...map.entries()].sort((a, b) => a[1].displayOrigin.localeCompare(b[1].displayOrigin, 'vi'));
}

/** Ưu tiên điểm đi Hạ Long làm mặc định (cửa sổ đặt xe GV). */
function getDefaultOriginEntry(groups: [string, OriginGroup][]): [string, OriginGroup] | undefined {
  if (groups.length === 0) return undefined;
  const haLong = groups.find(([, g]) => {
    const n = normalizeStop(g.displayOrigin);
    return n === normalizeStop('Hạ Long') || /hạ\s*long/i.test(g.displayOrigin.trim());
  });
  return haLong ?? groups[0];
}

/** Đọc prefs v2/v3: suy originKey từ routeId nếu thiếu */
function normalizePref(
  raw: Partial<TeacherPreference> & { pairKey?: string } | undefined,
  routes: { id: string; name: string }[],
  originGroups: [string, OriginGroup][],
): TeacherPreference | null {
  if (!raw || typeof raw !== 'object') return null;
  const hour = raw.hour ?? '07';
  const minute = (minuteOptions.includes(raw.minute as '00' | '15' | '30' | '45') ? raw.minute : '00') as '00' | '15' | '30' | '45';
  let originKey = raw.originKey ?? '';
  let routeId = raw.routeId;

  if (!originKey && routeId) {
    const route = routes.find((r) => r.id === routeId);
    if (route) {
      const stops = route.name.split('→').map((p) => p.trim()).filter(Boolean);
      if (stops.length >= 2) originKey = normalizeStop(stops[0]);
    }
  }
  if (!originKey && originGroups.length > 0) {
    originKey = getDefaultOriginEntry(originGroups)?.[0] ?? originGroups[0]![0];
  }

  if (originKey) {
    const g = originGroups.find(([k]) => k === originKey)?.[1];
    const destOpts = g ? buildDestinationOptions(g.options) : [];
    if (routeId && destOpts.length && !destOpts.some((o) => o.routeId === routeId)) {
      routeId = destOpts[0]?.routeId;
    } else if (!routeId && destOpts.length) {
      routeId = destOpts[0].routeId;
    } else if (!routeId && g?.options.length) {
      routeId = g.options[0].id;
    }
  }

  return { originKey, hour, minute, routeId };
}

/** Mỗi điểm đến (hiển thị) gắn một routeId — ưu tiên tuyến ngắn hơn nếu trùng điểm đầu/cuối. */
function buildDestinationOptions(routesForOrigin: { id: string; name: string }[]): { destLabel: string; routeId: string }[] {
  const best = new Map<string, { routeId: string; len: number; destLabel: string }>();
  for (const opt of routesForOrigin) {
    const stops = parseRouteStopList(opt.name);
    if (stops.length < 2) continue;
    const destLabel = stops[stops.length - 1];
    const k = normalizeStop(destLabel);
    const cur = best.get(k);
    if (!cur || stops.length < cur.len) {
      best.set(k, { routeId: opt.id, len: stops.length, destLabel });
    }
  }
  return [...best.values()]
    .map((v) => ({ destLabel: v.destLabel, routeId: v.routeId }))
    .sort((a, b) => a.destLabel.localeCompare(b.destLabel, 'vi'));
}

export function BookingForm({ selectedTeacherId, scheduleDateKey, cardClassName }: BookingFormProps) {
  const { routes, addBooking, findMergeOpportunity } = useApp();
  const { t } = useLocale();

  const originGroups = useMemo(() => buildOriginGroups(routes), [routes]);

  const [selectedOriginKey, setSelectedOriginKey] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [hour, setHour] = useState('07');
  const [minute, setMinute] = useState<'00' | '15' | '30' | '45'>('00');
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<Omit<BookingFormPayload, 'decision'> | null>(null);
  const [mergeOpportunity, setMergeOpportunity] = useState<MergeOpportunity | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const routesForOrigin = useMemo(() => {
    if (!selectedOriginKey) return [];
    return originGroups.find(([k]) => k === selectedOriginKey)?.[1].options ?? [];
  }, [selectedOriginKey, originGroups]);

  const destinationOptions = useMemo(() => buildDestinationOptions(routesForOrigin), [routesForOrigin]);

  const effectiveRouteId = useMemo(() => {
    if (!destinationOptions.length) return '';
    if (selectedRouteId && destinationOptions.some((o) => o.routeId === selectedRouteId)) return selectedRouteId;
    return destinationOptions[0].routeId;
  }, [destinationOptions, selectedRouteId]);

  const persistPreference = (payload: BookingFormPayload) => {
    const route = routes.find((r) => r.id === payload.routeId);
    const stops = route?.name.split('→').map((p) => p.trim()).filter(Boolean) ?? [];
    const originFromRoute = stops.length >= 2 ? normalizeStop(stops[0]) : selectedOriginKey;
    const pref: TeacherPreference = {
      originKey: originFromRoute || selectedOriginKey,
      hour,
      minute,
      routeId: payload.routeId,
    };
    writeStore<TeacherPreference>(PREF_STORAGE_KEY, selectedTeacherId, pref);
    writeStore<BookingFormPayload>(LAST_STORAGE_KEY, selectedTeacherId, payload);
  };

  useEffect(() => {
    if (originGroups.length === 0) return;
    const prefStore = readStore<Partial<TeacherPreference> & { pairKey?: string }>(PREF_STORAGE_KEY);
    const v3Store = readStore<Partial<TeacherPreference> & { pairKey?: string; direction?: string }>('carpoolTeacherBookingPrefs_v3');
    const v2Store = readStore<Partial<TeacherPreference> & { pairKey?: string }>('carpoolTeacherBookingPrefs_v2');
    const raw = prefStore[selectedTeacherId] ?? v3Store[selectedTeacherId] ?? v2Store[selectedTeacherId];
    const pref = normalizePref(raw, routes, originGroups);

    if (!pref) {
      const first = getDefaultOriginEntry(originGroups);
      if (!first) return;
      setSelectedOriginKey(first[0]);
      setSelectedRouteId(
        buildDestinationOptions(first[1].options)[0]?.routeId ?? first[1].options[0]?.id ?? '',
      );
      setHour('07');
      setMinute('00');
      setNote('');
      setShowNote(false);
      return;
    }

    setSelectedOriginKey(pref.originKey);
    const opts = originGroups.find(([k]) => k === pref.originKey)?.[1].options ?? [];
    const fromDest = buildDestinationOptions(opts);
    setSelectedRouteId(pref.routeId ?? fromDest[0]?.routeId ?? opts[0]?.id ?? '');
    setHour(pref.hour);
    setMinute(pref.minute);
    setNote('');
    setShowNote(false);
  }, [originGroups, selectedTeacherId, routes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const timeSlot = `${hour}:${minute}`;
    if (!effectiveRouteId || !timeSlot) {
      toast({ title: t.toastMissingInfo, description: t.toastMissingInfoDesc, variant: 'destructive' });
      return;
    }
    const payload: BookingFormPayload = {
      teacherId: selectedTeacherId,
      routeId: effectiveRouteId,
      timeSlot,
      note,
      scheduleDate: scheduleDateKey,
    };
    const opportunity = findMergeOpportunity(effectiveRouteId, timeSlot, selectedTeacherId, scheduleDateKey);
    if (opportunity) {
      setPendingBooking(payload);
      setMergeOpportunity(opportunity);
      setConfirmOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      await addBooking(payload, 'auto');
      persistPreference(payload);
      toast({ title: t.toastBookingSuccess, description: t.toastBookingSuccessDesc });
      setNote('');
      setShowNote(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isConfig = msg.includes('Chưa cấu hình Supabase');
      toast({
        title: isConfig ? t.toastNoServer : t.toastSyncFail,
        description: isConfig ? t.toastNoServerDesc : t.toastSyncFailDesc,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmMergeDecision = async (decision: 'accepted' | 'declined') => {
    if (!pendingBooking) return;
    setSubmitting(true);
    try {
      await addBooking(pendingBooking, decision);
      persistPreference(pendingBooking);
      toast({
        title: decision === 'accepted' ? t.toastMergeAccepted : t.toastMergeDeclined,
        description: decision === 'accepted' ? t.toastMergeAcceptedDesc : t.toastMergeDeclinedDesc,
      });
      setNote('');
      setShowNote(false);
      setPendingBooking(null);
      setMergeOpportunity(null);
      setConfirmOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isConfig = msg.includes('Chưa cấu hình Supabase');
      toast({
        title: isConfig ? t.toastNoServerShort : t.toastSyncFailShort,
        description: isConfig ? t.toastNoServerShortDesc : t.toastSyncFailShortDesc,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      className={cn(
        'border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5 overflow-hidden flex flex-col',
        cardClassName,
      )}
    >
      <CardHeader className="p-4 pb-2 border-b border-orange-100/80 bg-orange-50/50 shrink-0">
        <CardTitle className="text-base text-orange-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-orange-600" aria-hidden /> {t.bookingFormTitle}
        </CardTitle>
        <p className="text-xs text-muted-foreground font-normal mt-1">{t.bookingFormSubtitle}</p>
      </CardHeader>
      <CardContent className="p-4 pt-4">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-2">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.labelOrigin}</Label>
            <Select
              value={selectedOriginKey || undefined}
              onValueChange={(key) => {
                setSelectedOriginKey(key);
                const opts = originGroups.find(([k]) => k === key)?.[1].options ?? [];
                setSelectedRouteId(buildDestinationOptions(opts)[0]?.routeId ?? opts[0]?.id ?? '');
              }}
              disabled={originGroups.length === 0}
            >
              <SelectTrigger className="bg-white border-orange-200 focus:ring-orange-400/30">
                <SelectValue placeholder={t.placeholderOrigin} />
              </SelectTrigger>
              <SelectContent>
                {originGroups.map(([key, g]) => (
                  <SelectItem key={key} value={key}>
                    {g.displayOrigin}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.labelDestination}</Label>
            <Select
              value={effectiveRouteId || undefined}
              onValueChange={setSelectedRouteId}
              disabled={!selectedOriginKey || destinationOptions.length === 0}
            >
              <SelectTrigger className="bg-white border-orange-200 focus:ring-orange-400/30">
                <SelectValue placeholder={t.placeholderDestination} />
              </SelectTrigger>
              <SelectContent>
                {destinationOptions.map((opt) => (
                  <SelectItem key={opt.routeId} value={opt.routeId}>
                    {opt.destLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground leading-snug">{t.routeHint}</p>
          </div>

          <div className="space-y-2">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.labelDepartureTime}</Label>
            <div className="grid grid-cols-2 gap-2">
              <Select value={hour} onValueChange={setHour}>
                <SelectTrigger className="bg-white border-orange-200 focus:ring-orange-400/30">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {hourOptions.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={minute} onValueChange={(value: '00' | '15' | '30' | '45') => setMinute(value)}>
                <SelectTrigger className="bg-white border-orange-200 focus:ring-orange-400/30">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {minuteOptions.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-[11px] text-muted-foreground leading-snug">{t.directionHint}</p>
          </div>

          {showNote ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.labelNote}</Label>
                <button type="button" className="text-xs text-orange-700 hover:text-orange-900" onClick={() => setShowNote(false)}>
                  {t.btnHideNote}
                </button>
              </div>
              <Textarea
                className="bg-white border-orange-200 focus-visible:ring-orange-400/40"
                placeholder={t.notePlaceholder}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
              />
            </div>
          ) : (
            <button type="button" onClick={() => setShowNote(true)} className="text-xs text-orange-700 hover:text-orange-900 text-left">
              {t.btnAddNote}
            </button>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-orange-500 hover:bg-orange-600 text-white shadow-sm shadow-orange-900/10"
          >
            <Send className="w-4 h-4 mr-2" aria-hidden /> {submitting ? t.btnSending : t.btnConfirmBooking}
          </Button>
        </form>
      </CardContent>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.mergeDialogTitle}</DialogTitle>
            <DialogDescription className="text-left space-y-2">
              {mergeOpportunity &&
                (() => {
                  const mergedName =
                    routes.find((r) => r.id === mergeOpportunity.mergedRouteId)?.name ?? '';
                  const sameSegment = mergeOpportunity.mergedRouteId === mergeOpportunity.routeId;
                  const timeHint =
                    mergeOpportunity.matchType === 'exact'
                      ? t.mergeDialogSameTime(mergeOpportunity.tripTimeSlot)
                      : t.mergeDialogNearTime(mergeOpportunity.tripTimeSlot);
                  return (
                    <>
                      <p>{t.mergeDialogIntro(timeHint)}</p>
                      {!sameSegment && mergedName && (
                        <p className="text-sm text-muted-foreground">
                          {t.mergeDialogRouteHint(mergedName)}
                        </p>
                      )}
                      <p>{t.mergeDialogQuestion}</p>
                    </>
                  );
                })()}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={submitting} onClick={() => void confirmMergeDecision('declined')}>
              {t.btnDeclineMerge}
            </Button>
            <Button
              disabled={submitting}
              onClick={() => void confirmMergeDecision('accepted')}
              className="bg-orange-500 hover:bg-orange-600"
            >
              {submitting ? t.btnSending : t.btnAcceptMerge}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
