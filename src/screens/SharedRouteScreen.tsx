import { useCallback, useEffect, useState } from 'react';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import Chips from '../components/Chips';
import { scoreLine } from '../components/community/SharedRoutes';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { HIDDEN_M } from '../lib/community';
import { confirm } from '../lib/confirm';
import { formatDuration, formatKm } from '../lib/geo';
import type { RootStack } from '../navigation';
import { deleteShared, flagContent, listShared, ExtraScores, rateRoute, Scores, SharedRoute, sharedLine } from '../services/community';
import { LngLat, saveRoute } from '../services/routes';

const ASPECTS: [keyof Scores, string][] = [['scenery', '🏞️ Paisaje'], ['road', '🛣️ Estado de la carretera'], ['difficulty', '⛰️ Dificultad']];
const EXTRAS: [keyof ExtraScores, string][] = [['safety', '🛡️ Seguridad'], ['services', '⛽ Servicios en el camino'], ['overall', '⭐ Experiencia general']];
const ONE_TO_FIVE: [number, string][] = [1, 2, 3, 4, 5].map((n) => [n, String(n)]);

export default function SharedRouteScreen() {
  const { id } = useRoute<RouteProp<RootStack, 'Ruta compartida'>>().params;
  const nav = useNavigation();
  const [route, setRoute] = useState<SharedRoute | null>();
  const [line, setLine] = useState<LngLat[]>([]);
  const [scores, setScores] = useState<Partial<Scores>>({});
  const [extra, setExtra] = useState<ExtraScores>({ safety: null, services: null, overall: null });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const found = (await listShared()).find((r) => r.id === id) ?? null;
    setRoute(found);
    if (found?.my_rating) setScores(found.my_rating);
    if (found?.my_extra) setExtra(found.my_extra);
  }, [id]);
  useEffect(() => {
    load().catch((e) => setError(errorText(e)));
    sharedLine(id).then((l) => setLine(l ?? [])).catch((e) => setError(errorText(e)));
  }, [id, load]);

  async function run(action: () => Promise<void>, done = '') {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(done); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  if (!route) {
    return <View style={[s.screen, s.content]}><Notice text={error || (route === null ? 'Esta ruta ya no está disponible.' : 'Cargando…')} tone={error ? 'danger' : 'muted'} /></View>;
  }
  const complete = ASPECTS.every(([k]) => scores[k]);

  return (
    <View style={s.screen}>
      <View style={{ height: 300 }}>
        <BikeMap line={line} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{route.name}</Text>
        <Text style={s.muted}>{formatKm(route.distance_m)} · {formatDuration(route.duration_s)} · de {route.mine ? 'ti' : route.author}</Text>
        <Text style={s.muted}>{scoreLine(route)}</Text>
        <Text style={s.muted}>Por privacidad no incluye los primeros ni los últimos {HIDDEN_M} m.</Text>
        <Notice text={error} />
        <Notice text={notice} tone="success" />
        <Button title="Guardar en mis rutas" loading={busy} disabled={line.length < 2}
          onPress={() => run(() => saveRoute(route.name, { coordinates: line, distance_m: route.distance_m, duration_s: route.duration_s }),
            'Guardada. La encuentras en Rutas y puedes usarla en Rodar.')} />
        {!route.mine && (
          <Card>
            <Text style={s.text}>Tu calificación (1 a 5)</Text>
            {ASPECTS.map(([key, label]) => (
              <View key={key} style={{ gap: 6 }} accessibilityLabel={label}>
                <Text style={s.muted}>{label}</Text>
                <Chips<number> value={scores[key] ?? null} options={ONE_TO_FIVE} onChange={(n) => setScores({ ...scores, [key]: n })} />
              </View>
            ))}
            {route.extended && EXTRAS.map(([key, label]) => (
              <View key={key} style={{ gap: 6 }} accessibilityLabel={label}>
                <Text style={s.muted}>{label} (opcional)</Text>
                <Chips<number> value={extra[key]} options={ONE_TO_FIVE} onChange={(n) => setExtra({ ...extra, [key]: n })} />
              </View>
            ))}
            <Button title={route.my_rating ? 'Actualizar calificación' : 'Calificar'} disabled={!complete || busy}
              onPress={() => run(async () => { await rateRoute(id, scores as Scores, route.extended ? extra : undefined); await load(); }, 'Calificación guardada.')} />
          </Card>
        )}
        {route.mine ? (
          <Button variant="danger" title="Dejar de compartir" onPress={() => confirm('Dejar de compartir', route.name, 'Quitar',
            () => run(async () => { await deleteShared(id); nav.goBack(); }))} />
        ) : (
          <Button variant="ghost" title="Denunciar" onPress={() => confirm('Denunciar ruta', 'Si es peligrosa, ofensiva o expone un domicilio. Dejarás de verla.', 'Denunciar',
            () => run(async () => { await flagContent('route', id); nav.goBack(); }))} />
        )}
      </ScrollView>
    </View>
  );
}
