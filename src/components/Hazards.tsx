import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text, Vibration, View } from 'react-native';
import { formatKm } from '../lib/geo';
import { Hazard, KINDS, Report, relevant } from '../lib/hazards';
import { deleteReport, loadReports, voteReport } from '../services/reports';
import { colors, WARNING_COLOR } from '../theme';
import { Button, Card, Notice, errorText, s } from './ui';

/** Reportes alrededor de mi posición o de la ruta; se refrescan cada minuto. */
export function useHazards(me: [number, number] | null, route: [number, number][] | null) {
  const [reports, setReports] = useState<Report[]>([]);
  const area = route?.length ? route : me ? [me] : [];
  const areaRef = useRef(area);
  areaRef.current = area;
  const key = route?.length ? `r:${route.length}:${route[0]}:${route[route.length - 1]}` : me ? `p:${me[0].toFixed(2)},${me[1].toFixed(2)}` : '';

  const reload = useCallback(() => {
    loadReports(areaRef.current).then(setReports).catch(() => {}); // sin red se conservan los anteriores
  }, []);
  useFocusEffect(useCallback(() => {
    reload();
    const timer = setInterval(reload, 60000);
    return () => clearInterval(timer);
  }, [key, reload]));

  return { reports, hazards: relevant(reports, me, route), reload };
}

export const hazardPins = (reports: Report[]) => reports.map((r) => ({
  id: r.id, name: `${KINDS[r.kind].label}${r.note ? `: ${r.note}` : ''}`, lngLat: [r.lon, r.lat] as [number, number], color: '#8A2BE2',
}));

const ago = (s: number) => (s < 3600 ? `hace ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`);

export function HazardList({ hazards, onChange, alert }: { hazards: Hazard[]; onChange: () => void; alert?: boolean }) {
  const [open, setOpen] = useState('');
  const [error, setError] = useState('');
  const seen = useRef(new Set<string>());

  // Vibra una vez por cada reporte que quede a menos de 500 m.
  const close = hazards.filter((h) => h.distance_m !== null && h.distance_m < 500).map((h) => h.id).join();
  useEffect(() => {
    if (!alert || !close) return;
    const ids = close.split(',');
    if (ids.some((id) => !seen.current.has(id))) Vibration.vibrate([200, 100, 200]);
    ids.forEach((id) => seen.current.add(id));
  }, [close, alert]);

  const run = (action: () => Promise<void>) => {
    setError('');
    action().then(() => { setOpen(''); onChange(); }).catch((e) => setError(errorText(e)));
  };

  return (
    <>
      <Notice text={error} />
      {hazards.slice(0, 5).map((h) => (
        <Card key={h.id} style={{ borderColor: WARNING_COLOR }}>
          <Text style={s.text} accessibilityRole="button" onPress={() => setOpen(open === h.id ? '' : h.id)}>
            {KINDS[h.kind].icon} {KINDS[h.kind].label}
            {h.distance_m !== null ? ` a ${h.distance_m < 950 ? `${Math.round(h.distance_m / 10) * 10} m` : formatKm(h.distance_m)}` : ''}
          </Text>
          <Text style={s.muted}>
            {h.note ? `${h.note} · ` : ''}{ago(h.age_s)}{h.confirmations ? ` · confirmado por ${h.confirmations}` : ' · sin confirmar'}
          </Text>
          {open === h.id && (h.mine
            ? <Button variant="danger" title="Borrar mi reporte" onPress={() => run(() => deleteReport(h.id))} />
            : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button variant={h.my_vote === true ? 'primary' : 'ghost'} title="Sigue ahí" onPress={() => run(() => voteReport(h.id, true))} /></View>
                <View style={{ flex: 1 }}><Button variant={h.my_vote === false ? 'primary' : 'ghost'} title="Ya no está" onPress={() => run(() => voteReport(h.id, false))} /></View>
              </View>
            ))}
        </Card>
      ))}
      {hazards.length > 5 && <Text style={[s.muted, { color: colors.muted }]}>Y {hazards.length - 5} reportes más en el mapa.</Text>}
    </>
  );
}
