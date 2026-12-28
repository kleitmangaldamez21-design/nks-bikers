export type Service = { id: string; kind: string; done_km: number; every_km: number };

/** Kilómetros que faltan para el próximo servicio (negativo: vencido). */
export const kmLeft = (s: Service, currentKm: number) => Math.round(s.done_km + s.every_km - currentKm);

export const serviceTone = (left: number): 'danger' | 'muted' | 'success' =>
  left <= 0 ? 'danger' : left <= 300 ? 'muted' : 'success';
