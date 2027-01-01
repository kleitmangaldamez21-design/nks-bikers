import { Bike, Doc, Log, Service } from '../lib/garage';
import { supabase } from '../lib/supabase';

const fail = 'No se pudo conectar con tu garaje. Revisa tu conexión.';
// El código de la tabla inexistente indica que falta ejecutar el script en Supabase.
const explain = (e: { code?: string }) =>
  new Error(e.code === 'PGRST205' || e.code === '42P01' ? 'Falta ejecutar el script 0012 en Supabase.' : fail);

export type Garage = { bikes: Bike[]; services: Service[]; logs: Log[]; docs: Doc[] };

export async function loadGarage(): Promise<Garage> {
  const [bikes, services, logs, docs] = await Promise.all([
    supabase.from('bikes').select('id, brand, model, year, cc, km_per_l, odometer_km, odometer_at').order('created_at'),
    supabase.from('services').select('id, bike_id, kind, done_km, every_km').order('created_at'),
    supabase.from('bike_logs').select('id, bike_id, kind, done_on, km, cost, notes').order('done_on', { ascending: false }).limit(500),
    supabase.from('bike_docs').select('id, bike_id, name, expires_on').order('expires_on'),
  ]);
  const error = bikes.error ?? services.error ?? logs.error ?? docs.error;
  if (error) throw explain(error);
  return { bikes: bikes.data!, services: services.data!, logs: logs.data!, docs: docs.data! };
}

type Table = 'bikes' | 'services' | 'bike_logs' | 'bike_docs';

export async function insert(table: Table, row: object) {
  const { error } = await supabase.from(table).insert(row);
  if (error) throw explain(error);
}

export async function update(table: Table, id: string, values: object) {
  const { error } = await supabase.from(table).update(values).eq('id', id);
  if (error) throw explain(error);
}

export async function remove(table: Table, id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw explain(error);
}

export const setOdometer = (bikeId: string, km: number) =>
  update('bikes', bikeId, { odometer_km: km, odometer_at: new Date().toISOString() });

/** Metros grabados desde la última vez que se actualizó la moto y aún sin asignar. */
export async function pendingMeters(bikeId: string): Promise<number> {
  const { data, error } = await supabase.rpc('pending_meters', { bike: bikeId });
  if (error) throw new Error(fail);
  return (data as number) ?? 0;
}

export async function addRideKm(bikeId: string) {
  const { error } = await supabase.rpc('add_ride_km', { bike: bikeId });
  if (error) throw new Error(fail);
}
