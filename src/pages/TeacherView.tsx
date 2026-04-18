import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format, isSameDay, parseISO } from 'date-fns';
import { vi as viLocale, enUS } from 'date-fns/locale';
import { useApp } from '@/contexts/AppContext';
import { LocaleProvider, useLocale } from '@/contexts/LocaleContext';
import { BookingForm } from '@/components/BookingForm';
import { TripCard } from '@/components/TripCard';
import TeacherSchedulePanel from '@/components/TeacherSchedulePanel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import { getCoordinatorPassword } from '@/config/app';
import { clearTeacherSession, getTeacherSession, saveTeacherSession, type TeacherSession } from '@/lib/teacherSession';
import { setCurrentRole } from '@/lib/role';
import {
  Car,
  CalendarDays,
  Info,
  User,
  Phone,
  LogOut,
  CalendarRange,
  Truck,
  ChevronsUpDown,
  Check,
  UserPlus,
  Globe,
} from 'lucide-react';
import { toast } from 'sonner';
import { PisaProductCredit } from '@/components/PisaProductCredit';
import { NotificationToggle } from '@/components/NotificationToggle';

const TeacherViewInner = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const driverIdParam = searchParams.get('driver');
  const activeMainTab = searchParams.get('tab') === 'schedule' ? 'schedule' : 'book';
  const setMainTab = (value: string) => {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (value === 'schedule') p.set('tab', 'schedule');
        else p.delete('tab');
        return p;
      },
      { replace: true },
    );
  };
  const { teachers, trips, ensureTeacherProfile } = useApp();
  const { locale, t, toggleLocale } = useLocale();
  const [localSession, setLocalSession] = useState<TeacherSession | null>(() => getTeacherSession());
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [inlineName, setInlineName] = useState('');
  const [inlinePhone, setInlinePhone] = useState('');
  /** true = nhập tay (không có trong danh sách quản trị). Chỉ áp dụng khi chưa có session. */
  const [manualTeacherEntry, setManualTeacherEntry] = useState(false);
  const [teacherPickerOpen, setTeacherPickerOpen] = useState(false);
  const [coordOpen, setCoordOpen] = useState(false);
  const [coordPassword, setCoordPassword] = useState('');

  const selectedDateObj = useMemo(() => new Date(`${selectedDate}T00:00:00`), [selectedDate]);
  const dateLocale = locale === 'vi' ? viLocale : enUS;
  const todayText = format(selectedDateObj, 'EEEE, dd/MM/yyyy', { locale: dateLocale });
  const displayDate = format(selectedDateObj, 'dd/MM/yyyy');

  useEffect(() => {
    const session = localSession;
    if (!session) {
      setSelectedTeacherId('');
      return;
    }
    const found = teachers.find((t) => t.id === session.teacherId);
    if (found) {
      setSelectedTeacherId(session.teacherId);
      return;
    }
    try {
      const t = ensureTeacherProfile(session.name, session.phone);
      setSelectedTeacherId(t.id);
      if (t.id !== session.teacherId) {
        const next = { teacherId: t.id, name: t.name, phone: t.phone };
        saveTeacherSession(next);
        setLocalSession(next);
      }
    } catch {
      clearTeacherSession();
      setLocalSession(null);
      setSelectedTeacherId('');
    }
  }, [localSession, teachers, ensureTeacherProfile]);

  const dayTrips = useMemo(
    () =>
      trips.filter((trip) => {
        if (!trip.createdAt) return false;
        return isSameDay(parseISO(trip.createdAt), selectedDateObj);
      }),
    [trips, selectedDateObj],
  );

  const selectedTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) ?? null,
    [teachers, selectedTeacherId],
  );

  const myTrips = dayTrips.filter((t) => t.passengerIds.includes(selectedTeacherId));
  const otherPeoplesTrips = useMemo(() => {
    if (!selectedTeacherId) return [];
    return dayTrips
      .filter((t) => !t.passengerIds.includes(selectedTeacherId))
      .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
  }, [dayTrips, selectedTeacherId]);

  const normalizeName = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();

  const matchesTeacherSearch = (teacher: (typeof teachers)[number], raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return true;
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 2 && teacher.phone.replace(/\D/g, '').includes(digits)) return true;
    return normalizeName(teacher.name).includes(normalizeName(q));
  };

  /** Chưa đăng nhập: có danh sách từ quản trị → chọn combobox trừ khi user chọn nhập tay. */
  const showAdminTeacherPicker =
    !localSession && teachers.length > 0 && !manualTeacherEntry;
  const showManualNewTeacherForm =
    !localSession && (teachers.length === 0 || manualTeacherEntry);

  const handlePickTeacherFromAdmin = (teacher: (typeof teachers)[number]) => {
    const next: TeacherSession = {
      teacherId: teacher.id,
      name: teacher.name,
      phone: teacher.phone,
    };
    saveTeacherSession(next);
    setLocalSession(next);
    setSelectedTeacherId(teacher.id);
    setTeacherPickerOpen(false);
    toast.success(t.teacherSelected(teacher.name));
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const teacher = ensureTeacherProfile(inlineName, inlinePhone);
      const next: TeacherSession = {
        teacherId: teacher.id,
        name: teacher.name,
        phone: teacher.phone,
      };
      saveTeacherSession(next);
      setLocalSession(next);
      setSelectedTeacherId(teacher.id);
      toast.success(t.teacherSaved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.saveError);
    }
  };

  const handleCoordinatorAccess = () => {
    if (coordPassword.trim() !== getCoordinatorPassword()) {
      toast.error(t.wrongPassword);
      return;
    }
    setCurrentRole('coordinator');
    setCoordPassword('');
    setCoordOpen(false);
    navigate('/coordinator');
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-orange-50 via-white to-amber-50">
      <PisaProductCredit variant="teacher" placement="top" />
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-md border-b border-orange-200/70 shadow-sm shadow-orange-950/5">
        <div className="max-w-5xl mx-auto px-3 sm:px-5 py-3 sm:py-4 flex flex-col gap-3">
          {/* Hàng 1: thương hiệu + ngày */}
          <div className="flex items-start gap-2 sm:items-center min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-lg bg-orange-500 flex items-center justify-center shadow-sm shadow-orange-900/20">
              <Car className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold leading-snug text-orange-800 tracking-tight sm:text-xl">
                {t.appTitle}
              </h1>
              <p className="mt-0.5 flex items-center gap-1 text-xs capitalize text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-orange-600/80" />
                <span className="min-w-0 break-words">{todayText}</span>
              </p>
            </div>
            <Badge className="hidden sm:inline-flex shrink-0 bg-orange-100 text-orange-800 hover:bg-orange-100 border-0">
              {t.tripsToday(dayTrips.length)}
            </Badge>
          </div>

          {/* Hàng 2: thông báo đẩy — luôn thấy rõ trên mobile */}
          <div className="rounded-xl border border-orange-200/90 bg-gradient-to-br from-orange-50/95 via-white to-amber-50/50 px-3 py-3 sm:px-4 sm:py-3.5 shadow-sm shadow-orange-950/[0.06] ring-1 ring-orange-100/80">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-orange-900 leading-tight">{t.notificationStripTitle}</p>
                <p className="text-[11px] sm:text-xs leading-snug text-orange-900/80">{t.notificationStripHint}</p>
              </div>
              <div className="w-full shrink-0 sm:w-auto sm:min-w-[11rem] sm:max-w-[16rem]">
                <NotificationToggle
                  role="teacher"
                  teacherId={localSession?.teacherId}
                  fullWidth
                  className="border-orange-300/90 shadow-sm"
                />
              </div>
            </div>
          </div>

          {/* Hàng 3: thao tác nhanh */}
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <Badge className="sm:hidden bg-orange-100 text-orange-800 hover:bg-orange-100 border-0 order-first mr-auto">
              {t.tripsToday(dayTrips.length)}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100 font-medium"
              onClick={toggleLocale}
              title={t.langToggleLabel}
            >
              <Globe className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">{t.langToggleLabel}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs border-orange-300 text-orange-900 bg-orange-50/90 hover:bg-orange-100"
              onClick={() => setCoordOpen(true)}
            >
              <Truck className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">{t.btnDispatch}</span>
              <span className="sm:hidden">Đ.phối</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
              onClick={() => {
                clearTeacherSession();
                setLocalSession(null);
                setSelectedTeacherId('');
                setInlineName('');
                setInlinePhone('');
                setManualTeacherEntry(false);
              }}
            >
              <LogOut className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">{t.btnSwitchUser}</span>
              <span className="sm:hidden">Đổi</span>
            </Button>
          </div>
        </div>
      </header>

      <Dialog open={coordOpen} onOpenChange={setCoordOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.coordDialogTitle}</DialogTitle>
            <DialogDescription>{t.coordDialogDesc}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="coord-pw">{t.coordPasswordLabel}</Label>
            <Input
              id="coord-pw"
              type="password"
              autoComplete="current-password"
              value={coordPassword}
              onChange={(e) => setCoordPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCoordinatorAccess();
              }}
              placeholder={t.coordPasswordPlaceholder}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setCoordOpen(false)}>
              {t.btnCancel}
            </Button>
            <Button type="button" onClick={handleCoordinatorAccess} className="bg-orange-500 hover:bg-orange-600">
              {t.btnEnterCoord}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <main className="flex-1 max-w-6xl mx-auto w-full p-4 sm:p-5 space-y-5">
        {/* Driver push subscription banner — shown when URL has ?driver=<id> */}
        {driverIdParam && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-blue-200 bg-blue-50/90 px-3 py-3 sm:px-4 text-sm text-blue-900 shadow-sm">
            <span className="min-w-0 leading-snug">Tài xế: đăng ký nhận thông báo khi được gán/gỡ chuyến.</span>
            <div className="w-full sm:w-auto sm:min-w-[12rem]">
              <NotificationToggle
                role="driver"
                driverId={driverIdParam}
                label="Đăng ký TB"
                fullWidth
                className="border-blue-300 bg-white text-blue-800 hover:bg-blue-50"
              />
            </div>
          </div>
        )}

        <section className="space-y-1">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-orange-900">{t.bookByDateTitle}</h2>
          <p className="text-xs font-medium uppercase tracking-wide text-orange-700/80">{todayText}</p>
        </section>

        <Card className="border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5">
          <CardHeader className="p-4 pb-2 border-b border-orange-100/80 bg-orange-50/50 rounded-t-lg">
            <CardTitle className="text-base text-orange-900">{t.cardDateAccountTitle}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 pt-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t.dateLabelHint}</p>
              <Input
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
                className="border-orange-200 bg-white focus-visible:ring-orange-400/40"
              />
              <p className="text-xs text-muted-foreground">{t.dateSelected(displayDate)}</p>
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t.teacherPickerLabel}
              </p>
              {!localSession && showAdminTeacherPicker ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {t.teacherPickerAdminHint}
                  </p>
                  <Popover open={teacherPickerOpen} onOpenChange={setTeacherPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={teacherPickerOpen}
                        className="h-auto min-h-11 w-full justify-between border-orange-200 bg-white px-3 py-2 text-left font-normal hover:bg-orange-50/50"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <User className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                          <span className="text-sm text-muted-foreground">{t.teacherPickerPlaceholder}</span>
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 shadow-lg" align="start">
                      <Command
                        filter={(value, search) => {
                          const teacher = teachers.find((te) => te.id === value);
                          if (!teacher) return 0;
                          return matchesTeacherSearch(teacher, search) ? 1 : 0;
                        }}
                      >
                        <CommandInput placeholder={t.teacherPickerSearchPlaceholder} className="h-10" />
                        <CommandList className="max-h-[min(320px,50vh)]">
                          <CommandEmpty className="py-6 text-sm text-muted-foreground">
                            {t.teacherPickerEmpty}
                          </CommandEmpty>
                          <CommandGroup heading={t.teacherPickerListHeading(teachers.length)}>
                            {teachers.map((teacher) => (
                              <CommandItem
                                key={teacher.id}
                                value={teacher.id}
                                onSelect={() => handlePickTeacherFromAdmin(teacher)}
                                className="cursor-pointer px-3 py-2.5 aria-selected:bg-orange-50"
                              >
                                <div className="flex w-full min-w-0 items-start gap-2">
                                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 opacity-0" />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold leading-tight text-slate-900">{teacher.name}</div>
                                    <div className="mt-1 text-xs tabular-nums text-muted-foreground">{teacher.phone}</div>
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full text-xs text-orange-800 hover:text-orange-950 hover:bg-orange-50"
                    onClick={() => setManualTeacherEntry(true)}
                  >
                    <UserPlus className="h-3.5 w-3.5 mr-1" />
                    {t.btnNotInList}
                  </Button>
                </div>
              ) : null}

              {!localSession && showManualNewTeacherForm ? (
                <div className="space-y-2">
                  {teachers.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto px-0 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setManualTeacherEntry(false);
                        setInlineName('');
                        setInlinePhone('');
                      }}
                    >
                      {t.btnBackToList}
                    </Button>
                  ) : (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-2 py-1.5">
                      {t.noTeachersYet}
                    </p>
                  )}
                  <form onSubmit={handleInlineSubmit} className="space-y-2 rounded-md border border-orange-200 bg-white p-3 shadow-sm">
                    <Input
                      placeholder={t.namePlaceholder}
                      value={inlineName}
                      onChange={(e) => setInlineName(e.target.value)}
                      className="border-orange-100 focus-visible:ring-orange-400/40"
                      autoComplete="name"
                    />
                    <Input
                      type="tel"
                      placeholder={t.phonePlaceholder}
                      value={inlinePhone}
                      onChange={(e) => setInlinePhone(e.target.value)}
                      className="border-orange-100 focus-visible:ring-orange-400/40"
                      autoComplete="tel"
                    />
                    <Button type="submit" size="sm" className="w-full bg-orange-500 hover:bg-orange-600 text-white">
                      {t.btnConfirmContinue}
                    </Button>
                  </form>
                </div>
              ) : null}

              {localSession ? (
                <>
                  <div className="flex min-h-11 w-full items-start gap-2 rounded-md border border-orange-200 bg-white px-3 py-2 shadow-sm">
                    <User className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                    {selectedTeacher ? (
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">{selectedTeacher.name}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                          <Phone className="h-3 w-3 shrink-0 opacity-70" />
                          <span>{selectedTeacher.phone}</span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">{t.syncing}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{t.switchUserHint}</p>
                </>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Tabs value={activeMainTab} onValueChange={setMainTab} className="space-y-4">
          <TabsList className="grid w-full max-w-md grid-cols-2 h-auto p-1 rounded-lg bg-orange-50/90 border border-orange-200/80">
            <TabsTrigger
              value="book"
              className="gap-1.5 rounded-md data-[state=active]:bg-white data-[state=active]:text-orange-900 data-[state=active]:shadow-sm text-orange-800/90"
            >
              <Car className="h-4 w-4" />
              {t.tabBook}
            </TabsTrigger>
            <TabsTrigger
              value="schedule"
              className="gap-1.5 rounded-md data-[state=active]:bg-white data-[state=active]:text-orange-900 data-[state=active]:shadow-sm text-orange-800/90"
            >
              <CalendarRange className="h-4 w-4" />
              {t.tabSchedule}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="schedule" className="mt-0 space-y-2">
            <p className="text-sm text-muted-foreground rounded-md border border-orange-100 bg-white/60 px-3 py-2">
              {t.schedulePanelHint}
            </p>
            <TeacherSchedulePanel dateKey={selectedDate} />
          </TabsContent>

          <TabsContent value="book" className="mt-0 space-y-4">
            {!selectedTeacherId ? (
              <Card className="border-orange-200 bg-orange-50/50">
                <CardContent className="p-4">
                  <div className="flex items-start gap-2 text-orange-950">
                    <Info className="w-4 h-4 mt-0.5 shrink-0 text-orange-600" />
                    <div>
                      <p className="font-medium">
                        {showAdminTeacherPicker
                          ? t.promptSelectFromAdmin
                          : showManualNewTeacherForm
                            ? t.promptEnterManual
                            : t.promptCompleteAbove}
                      </p>
                      <p className="text-xs text-orange-800/90 mt-1">{t.promptAfterSelect}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {selectedTeacherId ? (
              <Card className={`border-orange-200/80 ${isSupabaseConfigured ? 'bg-emerald-50/60' : 'bg-amber-50/70'}`}>
                <CardContent className="p-3 text-sm">
                  <p className="font-medium text-slate-800">
                    {isSupabaseConfigured ? t.serverConnected : t.serverDisconnected}
                  </p>
                </CardContent>
              </Card>
            ) : null}

            {selectedTeacherId ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-8 gap-6 items-start">
                <div className="flex flex-col gap-4 min-w-0">
                  <div
                    className="w-full max-w-[480px] mx-auto lg:mx-0 lg:max-w-none rounded-xl border border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5 overflow-hidden"
                    aria-label={t.bookingFormTitle}
                  >
                    <BookingForm
                      selectedTeacherId={selectedTeacherId}
                      scheduleDateKey={selectedDate}
                      cardClassName="border-0 shadow-none rounded-none bg-white/95"
                    />
                  </div>

                  <Card className="border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5">
                    <CardHeader className="p-4 pb-2 border-b border-orange-100/80 bg-orange-50/40 rounded-t-lg">
                      <CardTitle className="text-base text-orange-900">{t.myTripsTitle}</CardTitle>
                      <p className="text-xs text-muted-foreground font-normal">
                        {t.myTripsDateHint(displayDate)}
                      </p>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      {myTrips.length > 0 ? (
                        <div className="flex gap-3 overflow-x-auto pb-1 snap-x -mx-1 px-1">
                          {myTrips.map((trip) => (
                            <div key={trip.id} className="min-w-[290px] max-w-[330px] snap-start">
                              <TripCard tripId={trip.id} currentTeacherId={selectedTeacherId} showLeave compact />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-5 text-muted-foreground bg-orange-50/30 rounded-xl border border-dashed border-orange-200">
                          <p>{t.noMyTrips}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="flex flex-col gap-4 min-w-0 lg:sticky lg:top-20 lg:self-start">
                  <div className="rounded-xl border border-orange-200/90 bg-orange-50/50 px-3 py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-3">
                    <Label htmlFor="teacher-peers-date" className="text-sm font-medium text-orange-950 shrink-0">
                      {t.peersDateLabel}
                    </Label>
                    <Input
                      id="teacher-peers-date"
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="border-orange-200 bg-white w-full sm:w-auto sm:min-w-[11rem] focus-visible:ring-orange-400/40"
                    />
                    <span className="text-xs text-muted-foreground sm:ml-auto tabular-nums">{todayText}</span>
                  </div>

                  <Card className="border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5">
                    <CardHeader className="p-4 pb-2 border-b border-orange-100/80 bg-orange-50/40 rounded-t-lg">
                      <CardTitle className="text-base text-orange-900">{t.peersTripsTitle}</CardTitle>
                      <p className="text-xs text-muted-foreground font-normal">{t.peersTripsHint}</p>
                    </CardHeader>
                    <CardContent className="p-4 pt-0 max-h-[min(70vh,720px)] overflow-y-auto overscroll-contain">
                      {otherPeoplesTrips.length > 0 ? (
                        <div className="space-y-2">
                          {otherPeoplesTrips.map((trip) => (
                            <TripCard key={trip.id} tripId={trip.id} currentTeacherId={selectedTeacherId} showJoin compact />
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-6 text-muted-foreground bg-orange-50/30 rounded-xl border border-dashed border-orange-200">
                          <p>{t.noPeersTrips}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

const TeacherView = () => (
  <LocaleProvider>
    <TeacherViewInner />
  </LocaleProvider>
);

export default TeacherView;
