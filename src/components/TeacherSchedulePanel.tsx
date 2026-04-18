import { useMemo, useState } from 'react';
import { isSameDay, parseISO } from 'date-fns';
import { useApp } from '@/contexts/AppContext';
import { useLocale } from '@/contexts/LocaleContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { buildRoutePairsFromRoutes, getJourneyDirectedFromPairs } from '@/lib/routePairs';
import { buildCorridorToneMapByRouteId, CORRIDOR_PALETTE } from '@/lib/routeCorridorStyle';

type TeacherSchedulePanelProps = {
  /** YYYY-MM-DD */
  dateKey: string;
};

const TeacherSchedulePanel = ({ dateKey }: TeacherSchedulePanelProps) => {
  const { trips, routes, vehicles, drivers, teachers } = useApp();
  const { t } = useLocale();
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [driverFilter, setDriverFilter] = useState('all');

  const dayTrips = useMemo(
    () =>
      trips
        .filter((trip) => trip.createdAt && isSameDay(parseISO(trip.createdAt), new Date(`${dateKey}T00:00:00`)))
        .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    [trips, dateKey],
  );

  const routePairs = useMemo(() => buildRoutePairsFromRoutes(routes), [routes]);
  const routeToneMap = useMemo(() => buildCorridorToneMapByRouteId(routes), [routes]);
  const teacherMap = useMemo(() => new Map(teachers.map((teacher) => [teacher.id, teacher.name])), [teachers]);

  const filteredTrips = useMemo(() => {
    return dayTrips.filter((trip) => {
      if (vehicleFilter !== 'all') {
        if (vehicleFilter === 'external' && !trip.isExternalDispatch) return false;
        if (vehicleFilter !== 'external' && trip.vehicleId !== vehicleFilter) return false;
      }
      if (driverFilter !== 'all') {
        if (driverFilter === 'none' && trip.driverId) return false;
        if (driverFilter !== 'none' && trip.driverId !== driverFilter) return false;
      }
      return true;
    });
  }, [dayTrips, vehicleFilter, driverFilter]);

  const routeLabel = (routeId: string) => {
    const { directed } = getJourneyDirectedFromPairs(routeId, routes, routePairs);
    return directed;
  };

  return (
    <Card className="border-orange-200/90 bg-white/90 shadow-sm shadow-orange-950/5">
      <CardHeader className="p-4 pb-2 border-b border-orange-100/80 bg-orange-50/40 rounded-t-lg">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <CardTitle className="text-base text-orange-900">{t.schedulePanelTitle}</CardTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">{t.filterByVehicle}</Label>
              <Select value={vehicleFilter} onValueChange={setVehicleFilter}>
                <SelectTrigger className="h-8 text-xs min-w-[170px] bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t.allVehicles}</SelectItem>
                  <SelectItem value="external">{t.externalVehicle}</SelectItem>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">{t.filterByDriver}</Label>
              <Select value={driverFilter} onValueChange={setDriverFilter}>
                <SelectTrigger className="h-8 text-xs min-w-[170px] bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t.allDrivers}</SelectItem>
                  <SelectItem value="none">{t.noDriverAssigned}</SelectItem>
                  {drivers.map((driver) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 border-0">
            {t.badgeTripsTotal(dayTrips.length)}
          </Badge>
          <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100 border-0">
            {t.badgeTripsFiltered(filteredTrips.length)}
          </Badge>
        </div>
        <div className="overflow-x-auto rounded-md border border-orange-200/80 bg-white">
          <table className="w-full min-w-[900px] text-sm border-collapse">
            <thead className="sticky top-0 z-[1] bg-orange-50/95 backdrop-blur border-b-2 border-orange-200/90">
              <tr className="text-left">
                <th className="p-2.5 w-[5.5rem]">{t.colTime}</th>
                <th className="p-2.5 min-w-[230px]">{t.colRoute}</th>
                <th className="p-2.5 min-w-[240px]">{t.colTeachers}</th>
                <th className="p-2.5 w-[9.5rem]">{t.colVehicle}</th>
                <th className="p-2.5 w-[9.5rem]">{t.colDriver}</th>
                <th className="p-2.5 w-[8.5rem]">{t.colStatus}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-5 text-center text-muted-foreground">
                    {t.noTripsFiltered}
                  </td>
                </tr>
              ) : (
                filteredTrips.map((trip, idx) => {
                  const vehicleName = trip.isExternalDispatch
                    ? t.externalVehicleLabel
                    : (vehicles.find((vehicle) => vehicle.id === trip.vehicleId)?.name ?? t.statusNoVehicle);
                  const driverName = drivers.find((driver) => driver.id === trip.driverId)?.name ?? t.noDriverAssigned;
                  const teachersLabel = trip.passengerIds.map((id) => teacherMap.get(id) ?? id).join(', ');
                  return (
                    <tr
                      key={trip.id}
                      className={`border-b border-slate-200 ${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}
                    >
                      <td className="p-2 font-semibold text-slate-900 whitespace-nowrap">{trip.timeSlot}</td>
                      <td className="p-2">
                        <span
                          className={`inline-flex rounded-md border px-2 py-1 text-xs ${
                            routeToneMap.get(trip.routeId) ?? CORRIDOR_PALETTE[0]
                          }`}
                        >
                          {routeLabel(trip.routeId)}
                        </span>
                      </td>
                      <td className="p-2 text-slate-800">{teachersLabel || '—'}</td>
                      <td className="p-2 text-slate-800">{vehicleName}</td>
                      <td className="p-2 text-slate-800">{driverName}</td>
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
                          {trip.status === 'completed'
                            ? t.statusCompleted
                            : trip.vehicleId || trip.isExternalDispatch
                              ? t.statusHasVehicle
                              : t.statusNoVehicle}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};

export default TeacherSchedulePanel;
