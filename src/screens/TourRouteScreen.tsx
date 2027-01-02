import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image, ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import PhotoPicker from '../components/PhotoPicker';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { downloadText } from '../lib/download';
import { formatDuration, formatKm } from '../lib/geo';
import { toGpx } from '../lib/gpx';
import { openExternal } from '../lib/links';
import { Poi, POI_LABEL, PoiKind } from '../lib/poi';
import { COLLECTIONS, googleMapsUrl, ROUTES, TOUR_COUNTRIES, wazeUrl } from '../lib/tour';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import { findPois } from '../services/places';
import type { RideSummary } from '../services/rides';
import { LngLat, PlannedRoute } from '../services/routes';
import { matchingRides, myStamps, routeGeometry, Stamp, stampPhoto, stampRoute, toggleVisit } from '../services/tour';
import { colors } from '../theme';

const date = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export default function TourRouteScreen() {
  const { id } = useRoute<RouteProp<RootStack, 'Misión'>>().params;
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const userId = useUserId();
  const route = ROUTES.find((r) => r.id === id)!;
  const [planned, setPlanned] = useState<PlannedRoute>();
  const [stamp, setStamp] = useState<Stamp | null>();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [pois, setPois] = useState<Poi[]>([]);
  const [rides, setRides] = useState<RideSummary[]>();
  const [ride, setRide] = useState<string>();
  const [photo, setPhoto] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadStamp = useCallback(async () => {
    const found = (await myStamps()).find((x) => x.route_id === id) ?? null;
    setStamp(found);
    setPhotoUrl(found?.photo_path ? await stampPhoto(found.photo_path) : null);
  }, [id]);

  useFocusEffect(useCallback(() => {
    routeGeometry(route).then(setPlanned).catch((e) => setError(errorText(e)));
    loadStamp().catch((e) => setError(errorText(e)));
  }, [route, loadStamp]));

  async function run(action: () => Promise<void>, done = '') {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(done); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const line: LngLat[] = planned?.coordinates ?? [];

  const start = () => run(async () => {
    await AsyncStorage.setItem(`ride:guide:${userId}`, JSON.stringify({
      id: route.id, name: route.name, geometry: line, distance_m: planned!.distance_m, duration_s: planned!.duration_s,
    }));
    nav.navigate('Principal', { screen: 'Rodar' });
  });

  const nearby = (kind: PoiKind) => run(async () => {
    const found = await findPois(kind, line.length ? line : route.stops.map((p) => [p.lon, p.lat]));
    setPois((current) => [...current.filter((p) => p.kind !== kind), ...found]);
    setNotice(found.length ? `${POI_LABEL[kind]}: ${found.length} en el mapa.` : `No hay ${POI_LABEL[kind].toLowerCase()} registradas en OpenStreetMap junto a esta ruta.`);
  });

  return (
    <View style={s.screen}>
      <View style={{ height: 260 }}>
        <BikeMap guide={line} pois={pois} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.muted}>{COLLECTIONS[route.collection]} · {TOUR_COUNTRIES[route.country]}</Text>
        <Text style={s.title}>{route.name}</Text>
        <Text style={s.text}>{route.summary}</Text>
        <Notice text={error} />
        <Notice text={notice} tone="success" />

        <Card>
          <Text style={s.text}>📏 {planned ? `${formatKm(planned.distance_m)} · ⏱️ ${formatDuration(planned.duration_s)} estimados` : 'Calculando distancia y tiempo…'}</Text>
          <Text style={s.text}>🔄 Curvas: {route.curves} · Dificultad: {route.difficulty}</Text>
          <Text style={s.text}>🛣️ {route.terrain}</Text>
          <Text style={s.text}>🏍️ {route.bike}</Text>
          <Text style={s.text}>📅 {route.season}</Text>
          <Text style={s.muted}>{route.stops.map((p) => p.name).join(' → ')}</Text>
        </Card>
        {route.alerts.map((a) => <Text key={a} style={s.text}>⚠️ {a}</Text>)}
        <Text style={s.muted}>Ficha orientativa, por validar: confirma el estado del camino, peajes y cobertura antes de salir.</Text>

        <Button title="Iniciar ruta" disabled={!planned || busy} onPress={start} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Button variant="ghost" title="Google Maps" onPress={() => openExternal(googleMapsUrl(route))} /></View>
          <View style={{ flex: 1 }}><Button variant="ghost" title="Waze al inicio" onPress={() => openExternal(wazeUrl(route))} /></View>
        </View>
        <Button variant="ghost" title="Descargar GPX" disabled={!planned}
          onPress={() => run(async () => downloadText(`${route.id}.gpx`, 'application/gpx+xml', toGpx(route.name, line)))} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(POI_LABEL) as PoiKind[]).map((k) => (
            <View key={k} style={{ flexBasis: '46%', flexGrow: 1 }}>
              <Button variant="ghost" title={`● ${POI_LABEL[k]}`} disabled={busy} onPress={() => nearby(k)} />
            </View>
          ))}
        </View>
        {pois.length > 0 && <Text style={s.muted}>Toca un punto del mapa para ver su nombre.</Text>}

        <Card style={stamp?.verified ? { borderColor: colors.success, borderWidth: 2 } : undefined}>
          <Text style={s.title}>Sello del pasaporte</Text>
          {stamp?.verified ? (
            <>
              <Text style={s.text}>✅ Sellada el {date(stamp.ridden_at)}{stamp.distance_m ? ` · ${formatKm(stamp.distance_m)} recorridos` : ''}</Text>
              {photoUrl && <Image accessibilityLabel="Foto de evidencia" source={{ uri: photoUrl }} style={{ height: 180, borderRadius: 14 }} />}
            </>
          ) : (
            <>
              <Text style={s.muted}>Para sellarla: un recorrido grabado que cubra al menos el 90 % de la ruta y una foto en el punto final.</Text>
              <Button title="Buscar mi recorrido" disabled={!planned} loading={busy}
                onPress={() => run(async () => { const found = await matchingRides(userId, planned!); setRides(found); setRide(found[0]?.id); })} />
              {rides && rides.length === 0 && <Notice tone="muted" text="Ningún recorrido guardado cubre esta ruta todavía." />}
              {rides?.map((r) => (
                <Button key={r.id} variant={ride === r.id ? 'primary' : 'ghost'} title={`${date(r.started_at)} · ${formatKm(r.distance_m)}`} onPress={() => setRide(r.id)} />
              ))}
              {ride && (
                <>
                  <PhotoPicker single title={photo ? '✓ Foto lista · cambiar' : 'Agregar foto del punto final'} onPick={(p) => setPhoto(p[0])} />
                  <Button title="Sellar mi pasaporte" disabled={!photo} loading={busy}
                    onPress={() => run(async () => { await stampRoute(userId, route.id, ride, photo!); await loadStamp(); }, '¡Ruta sellada!')} />
                </>
              )}
              <Button variant="ghost" disabled={busy} title={stamp ? 'Quitar «visitada sin verificar»' : 'Marcar como visitada (sin sello)'}
                onPress={() => run(async () => { await toggleVisit(route.id); await loadStamp(); })} />
            </>
          )}
        </Card>
      </ScrollView>
    </View>
  );
}
