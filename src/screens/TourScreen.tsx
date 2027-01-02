import { useCallback, useState } from 'react';
import * as Location from 'expo-location';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import Chips from '../components/Chips';
import TourRankingCard from '../components/TourRankingCard';
import { Meter } from '../components/charts';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { formatDuration, formatKm, haversine } from '../lib/geo';
import { COLLECTIONS, Collection, COUNTRY_IDS, CountryId, progress, ROUTES, TOTAL_PLANNED, TOUR_COUNTRIES, TourRoute } from '../lib/tour';
import type { RootStack } from '../navigation';
import { LngLat, PlannedRoute } from '../services/routes';
import { myStamps, routeGeometry, savedGeometry, Stamp } from '../services/tour';
import { colors } from '../theme';

type Filter = { collection: Collection | 'all'; difficulty: string; terrain: string; time: string; status: string };
const NONE: Filter = { collection: 'all', difficulty: 'all', terrain: 'all', time: 'all', status: 'all' };
const options = (all: string, values: string[]): [string, string][] => [['all', all], ...values.map((v) => [v, v] as [string, string])];
const TIMES: Record<string, (s: number) => boolean> = {
  'Hasta 30 min': (t) => t <= 1800, '30 a 60 min': (t) => t > 1800 && t <= 3600, 'Más de 1 h': (t) => t > 3600,
};

export default function TourScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [geometry, setGeometry] = useState<Record<string, PlannedRoute>>({});
  const [country, setCountry] = useState<CountryId>('SV');
  const [filter, setFilter] = useState(NONE);
  const [showFilters, setShowFilters] = useState(false);
  const [here, setHere] = useState<[number, number]>();
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    myStamps().then((found) => { if (active) { setStamps(found); setError(''); } }).catch((e) => setError(errorText(e)));
    // Distancia y tiempo reales: se calculan una vez y quedan guardados. Si el servicio falla, se deja de intentar.
    // Solo el país elegido, para no gastar cálculos que no se van a ver.
    (async () => {
      setNote('');
      for (const route of ROUTES.filter((r) => r.country === country)) {
        const planned = await savedGeometry(route) ?? await routeGeometry(route).catch(() => null);
        if (!active) return;
        if (!planned) return setNote('No se pudo calcular la distancia de algunas rutas. Ábrelas para reintentar.');
        setGeometry((g) => ({ ...g, [route.id]: planned }));
      }
    })();
    return () => { active = false; };
  }, [country]));

  const { done, levels, awards, collections, countries } = progress(stamps);
  const inCountry = ROUTES.filter((r) => r.country === country);
  const visited = new Set(stamps.filter((x) => !x.verified).map((x) => x.route_id));
  const distanceTo = (r: TourRoute) => (here ? haversine(
    [here[0], here[1], 0, 0, 0], [r.stops[0].lat, r.stops[0].lon, 0, 0, 0]) : 0);

  const list = inCountry.filter((r) => {
    const time = geometry[r.id]?.duration_s;
    return (filter.collection === 'all' || r.collection === filter.collection)
      && (filter.difficulty === 'all' || r.difficulty === filter.difficulty)
      && (filter.terrain === 'all' || r.terrain === filter.terrain)
      && (filter.time === 'all' || (time !== undefined && TIMES[filter.time](time)))
      && (filter.status === 'all' || (filter.status === 'Completadas') === done.has(r.id));
  });
  if (here) list.sort((a, b) => distanceTo(a) - distanceTo(b));

  const nearMe = async () => {
    try {
      const { coords } = await Location.getCurrentPositionAsync({});
      setHere([coords.latitude, coords.longitude]);
      const away = (r: TourRoute) => haversine(
        [coords.latitude, coords.longitude, 0, 0, 0], [r.stops[0].lat, r.stops[0].lon, 0, 0, 0]);
      setCountry(ROUTES.reduce((a, b) => (away(b) < away(a) ? b : a)).country);
      setError('');
    } catch { setError('No pudimos obtener tu ubicación. Revisa el permiso del navegador.'); }
  };

  const pins = list.map((r) => ({
    id: r.id, name: r.name, lngLat: [r.stops[0].lon, r.stops[0].lat] as LngLat,
    color: done.has(r.id) ? colors.success : colors.primary,
  }));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.muted}>Misiones en moto: complétalas grabando el recorrido y tomando una foto al final.</Text>
      <Chips options={COUNTRY_IDS.map((id) => [id, TOUR_COUNTRIES[id]] as [CountryId, string])} value={country} onChange={setCountry} />
      <View style={{ height: 260, borderRadius: 18, overflow: 'hidden' }}>
        <BikeMap pois={pins} fit={pins.length > 1 ? pins.map((p) => p.lngLat) : undefined} center={pins.length === 1 ? pins[0].lngLat : undefined}
          onPin={(id) => nav.navigate('Misión', { id })} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Rutas cerca de mí" onPress={nearMe} /></View>
        <View style={{ flex: 1 }}><Button variant="ghost" title={showFilters ? 'Ocultar filtros' : 'Filtros'} onPress={() => setShowFilters(!showFilters)} /></View>
      </View>
      {showFilters && (
        <Card>
          <Chips options={[['all', 'Todas las colecciones'], ...(Object.entries(COLLECTIONS) as [Collection, string][])]}
            value={filter.collection} onChange={(collection) => setFilter({ ...filter, collection })} />
          <Chips options={options('Toda dificultad', ['Fácil', 'Media', 'Exigente'])} value={filter.difficulty}
            onChange={(difficulty) => setFilter({ ...filter, difficulty })} />
          <Chips options={options('Todo terreno', ['Asfalto', 'Asfalto y tierra'])} value={filter.terrain}
            onChange={(terrain) => setFilter({ ...filter, terrain })} />
          <Chips options={options('Cualquier duración', Object.keys(TIMES))} value={filter.time}
            onChange={(time) => setFilter({ ...filter, time })} />
          <Chips options={options('Todas', ['Completadas', 'Pendientes'])} value={filter.status}
            onChange={(status) => setFilter({ ...filter, status })} />
          <Button variant="ghost" title="Quitar filtros" onPress={() => setFilter(NONE)} />
        </Card>
      )}
      <Notice text={error} />
      <Notice text={note} tone="muted" />

      <Card>
        <Text style={s.title}>🏆 Reto Centroamérica: Las {TOTAL_PLANNED} Rutas</Text>
        <Meter label="Rutas selladas" value={`${done.size} de ${TOTAL_PLANNED}`} part={done.size / TOTAL_PLANNED} color={colors.primary} />
        {countries.map((c) => (
          <Meter key={c.id} label={c.name} value={`${c.done} de ${c.total}`} part={c.done / c.total}
            color={c.done === c.total ? colors.success : colors.primary} />
        ))}
        <Text style={s.muted}>Por colección</Text>
        {collections.map((c) => (
          <Meter key={c.id} label={c.name} value={`${c.done} de ${c.total}`} part={c.done / c.total}
            color={c.done === c.total ? colors.success : colors.primary} />
        ))}
        {countries.map((c) => (c.done === c.total
          ? <Text key={c.id} style={s.text}>🏅 {c.name} completa</Text> : null))}
        {collections.map((c) => (c.done === c.total
          ? <Text key={c.id} style={s.text}>🎖️ Colección completa: {c.name}</Text> : null))}
        <Text style={s.muted}>Reconocimientos</Text>
        {awards.map((a) => (
          <Text key={a.name} style={a.reached ? s.text : s.muted}>
            {a.icon} {a.name}: {a.reached ? '¡Conseguido!'
              : a.countries > 1 ? `sellos en ${a.countries} países` : `${a.routes} ${a.routes === 1 ? 'ruta' : 'rutas'}`}
          </Text>
        ))}
        <Text style={s.muted}>Niveles</Text>
        {levels.map((l) => (
          <Text key={l.name} style={l.reached ? s.text : s.muted}>
            {l.icon} {l.name}: {l.reached ? '¡Conseguido!'
              : `${l.routes} rutas${l.only ? ` en ${TOUR_COUNTRIES[l.only]}` : ` en ${l.countries} países`}`}
          </Text>
        ))}
      </Card>

      <Text style={s.title}>{here ? 'Más cercanas' : 'Rutas disponibles'} · {TOUR_COUNTRIES[country]} ({list.length})</Text>
      {list.length === 0 && <Notice tone="muted" text="Ninguna ruta coincide con esos filtros." />}
      {list.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={r.name} onPress={() => nav.navigate('Misión', { id: r.id })}>
          <Card style={done.has(r.id) ? { borderColor: colors.success, borderWidth: 2 } : undefined}>
            <Text style={s.muted}>{COLLECTIONS[r.collection]}{done.has(r.id) ? ' · ✅ Sellada' : visited.has(r.id) ? ' · Visitada sin verificar' : ''}</Text>
            <Text style={[s.text, { fontWeight: '700' }]}>{r.name}</Text>
            <Text style={s.muted}>
              {geometry[r.id] ? `${formatKm(geometry[r.id].distance_m)} · ${formatDuration(geometry[r.id].duration_s)} · ` : ''}
              {r.difficulty} · {r.terrain}
              {here ? ` · inicia a ${formatKm(distanceTo(r))} en línea recta` : ''}
            </Text>
          </Card>
        </Pressable>
      ))}

      <TourRankingCard country={country} />

      <Text style={s.muted}>Las rutas aún no están validadas en carretera: confirma el estado del camino antes de salir. Coordenadas en parte de GeoNames (CC BY 4.0).</Text>
    </ScrollView>
  );
}
