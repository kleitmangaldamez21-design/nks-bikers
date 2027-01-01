export type Bike = {
  id: string; brand: string; model: string; year: number | null; cc: number | null;
  km_per_l: number | null; odometer_km: number; odometer_at: string;
};
export type Service = { id: string; bike_id: string; kind: string; done_km: number; every_km: number };
export type Log = { id: string; bike_id: string; kind: string; done_on: string; km: number; cost: number; notes: string };
export type Doc = { id: string; bike_id: string; name: string; expires_on: string };

export const bikeName = (b: { brand: string; model: string }) => `${b.brand} ${b.model}`.trim();

/** Kilómetros que faltan para el próximo servicio (negativo: vencido). */
export const kmLeft = (s: Pick<Service, 'done_km' | 'every_km'>, currentKm: number) => Math.round(s.done_km + s.every_km - currentKm);

export const serviceTone = (left: number): 'danger' | 'muted' | 'success' =>
  left <= 0 ? 'danger' : left <= 300 ? 'muted' : 'success';

/** Fecha local en formato AAAA-MM-DD. */
export const isoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "31/12/2026" o "2026-12-31"; null si la fecha no existe. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const [y, mo, d] = m ? [+m[3], +m[2], +m[1]] : iso ? [+iso[1], +iso[2], +iso[3]] : [0, 0, 0];
  const date = new Date(y, mo - 1, d);
  return y >= 2000 && y <= 2100 && date.getMonth() === mo - 1 && date.getDate() === d ? isoDate(date) : null;
}

export const showDate = (iso: string) => iso.split('-').reverse().join('/');

/** Días que faltan para una fecha (negativo: ya pasó). */
export const daysLeft = (iso: string, today = isoDate()) =>
  Math.round((Date.parse(iso) - Date.parse(today)) / 86400000);
