// Pronóstico de MET Norway (CC BY 4.0, permite uso comercial citando la fuente). Sin clave.
import { Platform } from 'react-native';
import { conditionsAt, Conditions, Entry } from '../lib/weather';

const TTL_MS = 30 * 60000;
const cache = new Map<string, { at: number; series: Promise<Entry[]> }>();

function forecast(lat: number, lon: number): Promise<Entry[]> {
  // Dos decimales (~1 km): basta para el clima y no envía la posición exacta.
  const query = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  const saved = cache.get(query);
  if (saved && Date.now() - saved.at < TTL_MS) return saved.series;
  const series = fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?${query}`,
    // En el navegador no se añaden cabeceras: MET identifica la app por su origen.
    Platform.OS === 'web' ? undefined : { headers: { 'User-Agent': 'NksBikers/1.0 github.com/kleitmangaldamez21-design/nks-bikers' } })
    .then(async (res) => {
      if (!res.ok) throw new Error();
      return ((await res.json()).properties.timeseries ?? []) as Entry[];
    });
  cache.set(query, { at: Date.now(), series });
  series.catch(() => cache.delete(query));
  return series;
}

export async function weatherAt(lat: number, lon: number, at: number): Promise<Conditions | null> {
  try {
    return conditionsAt(await forecast(lat, lon), at);
  } catch {
    throw new Error('No se pudo consultar el clima.');
  }
}
