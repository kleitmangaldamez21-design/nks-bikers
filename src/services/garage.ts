import { Service } from '../lib/garage';
import { supabase } from '../lib/supabase';

const fail = 'No se pudo conectar con tu garaje. Revisa tu conexión.';

/** Kilometraje actual: odómetro anotado más lo grabado desde entonces. */
export async function loadGarage(userId: string): Promise<{ currentKm: number; services: Service[] }> {
  const profile = await supabase.from('profiles').select('odometer_km, odometer_at').eq('id', userId).single();
  if (profile.error) throw new Error(fail);
  const [rides, services] = await Promise.all([
    supabase.from('rides').select('distance_m').gt('started_at', profile.data.odometer_at).limit(1000),
    supabase.from('services').select('id, kind, done_km, every_km').order('created_at'),
  ]);
  if (rides.error || services.error) throw new Error(fail);
  const recorded = rides.data.reduce((sum, r) => sum + r.distance_m, 0) / 1000;
  return { currentKm: Math.round(profile.data.odometer_km + recorded), services: services.data };
}

export async function setOdometer(userId: string, km: number) {
  const { error } = await supabase.from('profiles')
    .update({ odometer_km: km, odometer_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw new Error(fail);
}

export async function addService(service: Omit<Service, 'id'>) {
  const { error } = await supabase.from('services').insert(service);
  if (error) throw new Error(fail);
}

export async function updateService(id: string, done_km: number) {
  const { error } = await supabase.from('services').update({ done_km }).eq('id', id);
  if (error) throw new Error(fail);
}

export async function deleteService(id: string) {
  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) throw new Error(fail);
}
