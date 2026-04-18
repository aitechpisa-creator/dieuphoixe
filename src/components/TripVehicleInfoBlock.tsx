import type { Driver, Trip, Vehicle } from '@/data/initialData';
import { useLocale } from '@/contexts/LocaleContext';

type Props = {
  trip: Trip;
  vehicles: Vehicle[];
  drivers: Driver[];
  compact?: boolean;
};

/** Khối xe / tài xế — dùng chung Giáo viên & Điều phối */
export function TripVehicleInfoBlock({ trip, vehicles, drivers, compact = false }: Props) {
  const { t } = useLocale();
  const vehicle = trip.vehicleId ? vehicles.find((v) => v.id === trip.vehicleId) : null;
  const driver = trip.driverId ? drivers.find((d) => d.id === trip.driverId) : null;
  const external = trip.isExternalDispatch && !trip.vehicleId;

  if (external) {
    return (
      <div
        className={`rounded-lg bg-amber-50 border border-amber-200 text-amber-900 ${
          compact ? 'text-xs px-2 py-1.5' : 'text-sm px-3 py-2'
        }`}
      >
        {t.externalVehicleLabel}{driver ? ` · ${driver.name}` : ''}
      </div>
    );
  }
  if (vehicle && driver) {
    return (
      <div
        className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-orange-100/90 bg-orange-50/50 ${
          compact ? 'text-xs px-2 py-1.5' : 'text-sm px-3 py-2'
        }`}
      >
        <span className="font-medium">{vehicle.name}</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{driver.name}</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{t.seats(vehicle.seats)}</span>
      </div>
    );
  }
  if (vehicle && !driver) {
    return (
      <div
        className={`rounded-md border border-dashed border-orange-200 bg-orange-50/40 text-slate-800 ${
          compact ? 'text-[11px] px-2 py-1' : 'text-xs px-2 py-1.5'
        }`}
      >
        <span className="font-medium">{vehicle.name}</span>
        <span className="text-muted-foreground"> · {t.seats(vehicle.seats)} · </span>
        <span className="text-amber-800">{t.noDriverYet}</span>
      </div>
    );
  }
  return null;
}
