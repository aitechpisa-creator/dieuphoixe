import { useMemo } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useLocale } from '@/contexts/LocaleContext';
import { TripVehicleInfoBlock } from '@/components/TripVehicleInfoBlock';
import { buildRoutePairsFromRoutes, getJourneyDirectedFromPairs } from '@/lib/routePairs';
import { groupPassengersByDropoff, isMultiStopRoute } from '@/lib/routeStops';
import { getTripSeatLimit } from '@/lib/tripCapacity';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Clock, MapPin, LogOut } from 'lucide-react';

interface TripCardProps {
  tripId: string;
  currentTeacherId?: string;
  showJoin?: boolean;
  showLeave?: boolean;
  compact?: boolean;
}

export function TripCard({ tripId, currentTeacherId, showJoin = false, showLeave = false, compact = false }: TripCardProps) {
  const { trips, routes, teachers, vehicles, drivers, joinTrip, leaveTrip } = useApp();
  const { t } = useLocale();
  const trip = trips.find((t) => t.id === tripId);
  const routePairs = useMemo(() => buildRoutePairsFromRoutes(routes), [routes]);
  if (!trip) return null;

  const route = routes.find((r) => r.id === trip.routeId);
  const { journey, directed } = getJourneyDirectedFromPairs(trip.routeId, routes, routePairs);
  const showJourneySubline = journey.trim() !== directed.trim();
  const vehicle = trip.vehicleId ? vehicles.find(v => v.id === trip.vehicleId) : null;
  const maxSeats = getTripSeatLimit(trip.vehicleId, vehicles);
  const spotsLeft = maxSeats - trip.passengerIds.length;
  const passengers = trip.passengerIds.map(id => teachers.find(t => t.id === id)).filter(Boolean);
  const routeName = route?.name ?? '';
  const nameById = new Map(teachers.map((t) => [t.id, t.name] as const));
  const byStop =
    routeName && isMultiStopRoute(routeName)
      ? groupPassengersByDropoff(trip.passengerIds, trip.passengerDropoffs, routeName, nameById)
      : null;
  const isInTrip = currentTeacherId ? trip.passengerIds.includes(currentTeacherId) : false;
  const isFull = spotsLeft <= 0;

  return (
    <Card
      className={`overflow-hidden border-orange-100 bg-white/95 transition-all hover:shadow-md hover:border-orange-200/80 ${compact ? 'border-l-4' : ''} ${
        trip.status === 'assigned' ? 'border-l-emerald-500' : trip.status === 'pending' ? 'border-l-orange-400' : 'border-l-slate-300'
      }`}
    >
      <CardHeader className={compact ? 'p-3 pb-1.5' : 'pb-3'}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className={`${compact ? 'text-sm' : 'text-lg'} flex items-start gap-1.5`}>
              <MapPin className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-orange-600 shrink-0 mt-0.5`} />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900">{journey}</span>
                {showJourneySubline ? (
                  <span className={`block truncate font-normal text-muted-foreground ${compact ? 'text-[11px] mt-0.5' : 'text-sm mt-0.5'}`}>
                    {t.vehicleDirection(directed)}
                  </span>
                ) : null}
              </span>
            </CardTitle>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Badge variant={trip.status === 'assigned' ? 'default' : 'secondary'} className={`${
              trip.status === 'assigned'
                ? 'bg-emerald-600 hover:bg-emerald-600 text-white'
                : 'bg-orange-100 text-orange-900 border-orange-200/80'
            } ${compact ? 'px-1.5 py-0 text-[11px] leading-4' : ''}`.trim()}>
              {trip.status === 'assigned' ? t.statusAssigned : t.statusPending}
            </Badge>
            <Badge variant={isFull ? 'destructive' : 'outline'} className={`${!isFull ? 'border-emerald-400 text-emerald-800 bg-emerald-50/50' : ''} ${
              compact ? 'px-1.5 py-0 text-[11px] leading-4' : ''
            }`.trim()}>
              {spotsLeft > 0 ? t.seatsLeft(spotsLeft) : t.seatsFull}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className={compact ? 'p-3 pt-0' : 'pt-0'}>
        <div className={compact ? 'space-y-2' : 'space-y-3'}>
          <div className={`flex items-center text-muted-foreground ${compact ? 'gap-3 text-xs' : 'gap-4 text-sm'}`}>
            <span className="flex items-center gap-1">
              <Clock className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              {trip.timeSlot}
            </span>
          </div>

          <TripVehicleInfoBlock trip={trip} vehicles={vehicles} drivers={drivers} compact={compact} />

          <div className="space-y-1">
            <div className={`${compact ? 'text-[11px]' : 'text-xs'} text-muted-foreground`}>
              {t.totalPassengers(trip.passengerIds.length)}
            </div>
            <div className="flex items-start gap-1.5">
            <Users className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-muted-foreground shrink-0 mt-0.5`} />
            {byStop ? (
              <div className={`space-y-1 ${compact ? 'text-[11px]' : 'text-xs'}`}>
                {byStop.map(({ stop, names }) => (
                  <div key={stop} className="leading-snug">
                    <span className="font-semibold text-slate-800">{stop}:</span>{' '}
                    {names.map((n) => (
                      <Badge key={`${stop}-${n}`} variant="secondary" className={compact ? 'text-[11px] px-1.5 py-0 leading-4 mr-1 mb-0.5' : 'text-xs mr-1'}>
                        {n}
                      </Badge>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {passengers.map((p) => (
                  <Badge key={p!.id} variant="secondary" className={compact ? 'text-[11px] px-1.5 py-0 leading-4' : 'text-xs'}>
                    {p!.name}
                  </Badge>
                ))}
                {passengers.length === 0 && (
                  <span className={compact ? 'text-xs text-muted-foreground' : 'text-sm text-muted-foreground'}>{t.noPassengersYet}</span>
                )}
              </div>
            )}
            </div>
          </div>

          {showJoin && !isInTrip && !isFull && (
            <Button
              size="sm"
              onClick={() => currentTeacherId && joinTrip(tripId, currentTeacherId)}
              className={`${compact ? 'h-7 px-3 text-[11px] self-start rounded-full bg-orange-100 text-orange-900 hover:bg-orange-200 border border-orange-200/80' : 'w-full bg-orange-500 hover:bg-orange-600 text-white'}`.trim()}
            >
              {t.btnJoin}
            </Button>
          )}
          {showLeave && isInTrip && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => currentTeacherId && leaveTrip(tripId, currentTeacherId)}
              className={`${compact ? 'h-7 px-3 text-[11px] self-start rounded-full text-red-600 border-red-200 hover:bg-red-50' : 'w-full text-red-500 border-red-200 hover:bg-red-50'}`.trim()}
            >
              <LogOut className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} mr-1`} /> {t.btnLeave}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
