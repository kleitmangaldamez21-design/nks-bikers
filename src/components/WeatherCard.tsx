import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { openExternal } from '../lib/links';
import type { Conditions } from '../lib/weather';
import { weatherAt } from '../services/weather';
import { colors, WARNING_COLOR } from '../theme';
import { Card, s } from './ui';

export type WeatherPoint = { label: string; lat: number; lon: number; at?: number };

/** Puntos de salida, mitad y llegada de una ruta [lon, lat], con la hora a la que se pasaría. */
export function routeWeather(line: [number, number][], start: number, seconds: number): WeatherPoint[] {
  if (line.length < 2) return [];
  return ([['Salida', 0], ['A mitad de ruta', 0.5], ['Llegada', 1]] as const).map(([label, part]) => {
    const [lon, lat] = line[Math.round((line.length - 1) * part)];
    return { label, lat, lon, at: start + seconds * 1000 * part };
  });
}

/** `onlyWarnings`: para usar rodando; no muestra nada si no hay de qué avisar. */
export default function WeatherCard({ title, points, onlyWarnings }: { title: string; points: WeatherPoint[]; onlyWarnings?: boolean }) {
  const [rows, setRows] = useState<{ label: string; w: Conditions | null }[]>([]);
  const [failed, setFailed] = useState(false);
  // Se vuelve a consultar al cambiar de zona o de hora, no en cada lectura del GPS.
  const key = points.map((p) => `${p.label}:${p.lat.toFixed(2)},${p.lon.toFixed(2)},${Math.floor((p.at ?? Date.now()) / 1800_000)}`).join('|');

  useEffect(() => {
    let live = true;
    setFailed(false);
    Promise.all(points.map(async (p) => ({ label: p.label, w: await weatherAt(p.lat, p.lon, p.at ?? Date.now()) })))
      .then((r) => live && setRows(r))
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [key]);

  const bad = rows.filter((r) => r.w?.warnings.length);
  if (!points.length || (onlyWarnings && !bad.length)) return null;
  const known = rows.filter((r) => r.w);
  const severe = bad.some((r) => r.w!.severe);

  return (
    <Card style={bad.length ? { borderColor: severe ? colors.danger : WARNING_COLOR, borderWidth: 2 } : undefined}>
      <Text style={s.muted}>{title}</Text>
      {failed && <Text style={s.muted}>No se pudo consultar el clima.</Text>}
      {!failed && rows.length > 0 && !known.length && <Text style={s.muted}>Aún no hay pronóstico para esa fecha.</Text>}
      {(onlyWarnings ? bad : known).map((r) => (
        <View key={r.label}>
          <Text style={s.text}>
            {r.label}: {r.w!.sky}{r.w!.temp !== null ? ` · ${Math.round(r.w!.temp)} °C` : ''} · viento {Math.round(r.w!.windKmh)} km/h
          </Text>
          {r.w!.warnings.map((t) => <Text key={t} style={[s.text, { color: r.w!.severe ? colors.danger : WARNING_COLOR }]}>⚠️ {t}</Text>)}
        </View>
      ))}
      {known.length > 0 && (
        <Text style={s.muted} accessibilityRole="link" onPress={() => openExternal('https://www.met.no/en')}>
          Pronóstico: MET Norway (CC BY 4.0). Puede fallar: mira también el cielo.
        </Text>
      )}
    </Card>
  );
}
