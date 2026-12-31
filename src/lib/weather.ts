// Interpreta el pronóstico de MET Norway pensando en quien va en moto.
export type Period = { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number; probability_of_thunder?: number } };
export type Entry = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; wind_speed?: number; wind_speed_of_gust?: number } };
    next_1_hours?: Period; next_6_hours?: Period;
  };
};

export type Conditions = { temp: number | null; windKmh: number; rainMm: number; sky: string; warnings: string[]; severe: boolean };

const HOUR = 3600_000;

/** Cielo en palabras a partir del código del símbolo (p. ej. "heavyrainshowers_day"). */
export function sky(code: string): string {
  const c = code.split('_')[0];
  if (c.includes('thunder')) return 'Tormenta eléctrica';
  if (c.includes('heavyrain')) return 'Lluvia fuerte';
  if (c.includes('lightrain')) return 'Llovizna';
  if (c.includes('rain') || c.includes('sleet')) return 'Lluvia';
  if (c.includes('snow')) return 'Nieve';
  if (c === 'fog') return 'Niebla';
  if (c === 'cloudy') return 'Nublado';
  if (c === 'partlycloudy') return 'Parcialmente nublado';
  return c === 'clearsky' || c === 'fair' ? 'Despejado' : 'Sin datos';
}

/** Condiciones a una hora dada. null si el pronóstico no llega hasta ahí. */
export function conditionsAt(series: Entry[], at: number): Conditions | null {
  let entry: Entry | undefined;
  for (const e of series) if (Date.parse(e.time) <= at) entry = e;
  entry ??= series[0] && Date.parse(series[0].time) - at <= HOUR ? series[0] : undefined;
  if (!entry || at - Date.parse(entry.time) > 6 * HOUR) return null;
  const hourly = entry.data.next_1_hours;
  const period = hourly ?? entry.data.next_6_hours;
  if (!period) return null;
  const now = entry.data.instant.details;
  const code = period.summary?.symbol_code ?? '';
  const rainMm = (period.details?.precipitation_amount ?? 0) / (hourly ? 1 : 6); // mm por hora
  const windKmh = (now.wind_speed ?? 0) * 3.6;
  const gustKmh = (now.wind_speed_of_gust ?? 0) * 3.6;
  const warnings: string[] = [];
  let severe = false;
  const warn = (text: string, bad = false) => { warnings.push(text); severe ||= bad; };
  if (code.includes('thunder') || (period.details?.probability_of_thunder ?? 0) >= 30) warn('Riesgo de tormenta eléctrica', true);
  if (rainMm >= 4 || code.includes('heavyrain')) warn('Lluvia fuerte', true);
  else if (rainMm >= 0.2 || code.includes('rain')) warn('Lluvia: piso mojado');
  if (code.startsWith('fog')) warn('Niebla: poca visibilidad', true);
  if (windKmh >= 50 || gustKmh >= 65) warn('Viento muy fuerte', true);
  else if (windKmh >= 35 || gustKmh >= 50) warn('Viento fuerte');
  if ((now.air_temperature ?? 0) >= 35) warn('Calor extremo: hidrátate');
  return { temp: now.air_temperature ?? null, windKmh, rainMm, sky: sky(code), warnings, severe };
}
