import { useCallback, useEffect, useRef, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, ScrollView, Text, Vibration, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import { HazardList, hazardPins, useHazards } from '../components/Hazards';
import ContactButtons from '../components/ContactButtons';
import PlacePicker from '../components/PlacePicker';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import WeatherCard from '../components/WeatherCard';
import { confirm } from '../lib/confirm';
import { alongLine, formatKm } from '../lib/geo';
import { CheckIn, GroupRider, Light, helpersOf, light, meters, rideAlerts, tally } from '../lib/group';
import type { Contact } from '../lib/family';
import { mapLink, openExternal } from '../lib/links';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import * as group from '../services/groupRide';
import { finishRide } from '../services/rides';
import { endLink, familySos } from '../services/family';
import { getContacts } from '../services/sos';
import { getActiveRide, startRide } from '../services/tracking';
import { colors, END_COLOR, WARNING_COLOR } from '../theme';

const LOST_AFTER_S = 120;
const GAPS: [number, string][] = [[500, '500 m'], [1000, '1 km'], [2000, '2 km']];
const ARRIVE_M = 150;
const QUICK = ['Paramos en la próxima gasolinera', 'Reagrupemos', 'Bajen la velocidad'];

const LIGHTS: Record<Light, { color: string; text: string }> = {
  riding: { color: colors.success, text: 'en ruta' },
  stopped: { color: WARNING_COLOR, text: 'detenido' },
  sos: { color: colors.danger, text: 'ALERTA SOS' },
  lost: { color: '#9A969F', text: 'sin señal' },
  arrived: { color: '#2E9BFF', text: 'llegó' },
  left: { color: colors.border, text: 'se retiró' },
  pending: { color: colors.border, text: 'confirmó, sin activar' },
};

const away = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : formatKm(m));
const since = (seconds: number) => (seconds < 60 ? 'ahora' : seconds < 3600 ? `hace ${Math.floor(seconds / 60)} min` : `hace ${Math.floor(seconds / 3600)} h`);
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const time = (iso: string) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

const Pair = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
const Half = (props: Parameters<typeof Button>[0]) => <View style={{ flex: 1 }}><Button {...props} /></View>;

export default function GroupRideScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Rodada'>) {
  const { id } = route.params;
  const userId = useUserId();
  const [state, setState] = useState<group.GroupState | null>();
  const [extra, setExtra] = useState<group.RideExtra | null>(null);
  const [message, setMessage] = useState('');
  const [track, setTrack] = useState<group.TrackStatus | null>(null);
  const [sharing, setSharing] = useState(group.sharingStatus());
  const [gap, setGap] = useState(1000);
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);
  const [sos, setSos] = useState<{ contacts: Contact[]; text: string } | null>(null);
  const [arrival, setArrival] = useState<Contact[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const known = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const [next, more] = await Promise.all([group.loadState(id), group.loadExtra(id)]);
      setState(next);
      if (more !== undefined) setExtra(more);
      group.trackStatus(id).then(setTrack, () => {});
      setSharing(group.sharingStatus());
      setError('');
      if (!next && group.sharingStatus().eventId === id) await group.stopSharing(userId);
    } catch (e) { setError(errorText(e)); }
  }, [id, userId]);

  useFocusEffect(useCallback(() => {
    group.resumeGroupRide(userId).then(load);
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [userId, load]));

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError(''); setInfo('');
    try { await action(); await load(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  // Un solo botón: ubicación compartida, registro del recorrido y avisos.
  const activate = () => confirm(
    'Activar modo rodada',
    'Los participantes de esta rodada verán tu ubicación, velocidad y batería hasta que llegues o te retires. Deja la app abierta y la pantalla encendida.',
    'Activar',
    () => run(async () => {
      await group.joinGroupRide(userId, id);
      if ((await getActiveRide())?.userId !== userId) await startRide(userId);
    }),
  );

  const finish = (status: 'arrived' | 'left') => confirm(
    status === 'arrived' ? 'Confirmar llegada' : 'Retirarme de la rodada',
    'Dejarás de compartir tu ubicación y se guardará tu recorrido.',
    'Confirmar',
    () => run(async () => {
      await group.checkIn(userId, id, status);
      const active = await getActiveRide();
      const saved = active?.userId === userId ? await finishRide(active) : null;
      setSos(null);
      familySos(false);
      if (status === 'arrived') {
        await endLink(userId, true).catch(() => {});
        setArrival(await getContacts(userId));
      }
      setInfo(saved ? `Recorrido guardado: ${formatKm(saved.distance_m)}.` : '');
    }),
  );

  const self = state?.riders.find((r) => r.user_id === userId);
  const at: [number, number] | null = self?.lat != null && self.lon != null ? [self.lon, self.lat] : null;
  const road = useHazards(at, state?.route ?? null);

  const report = (status: CheckIn) => run(async () => {
    await group.checkIn(userId, id, status);
    familySos(status === 'help');
    if (status !== 'help') return setSos(null);
    const fix = group.sharingStatus().lastFix;
    setSos({
      contacts: await getContacts(userId),
      text: `SOS: necesito ayuda. ${fix ? mapLink(fix.lat, fix.lon) : 'No pude obtener mi ubicación.'}`,
    });
  });

  const send = (body: string) => run(async () => {
    await group.sendMessage(id, body);
    setMessage('');
  });
  const close = (pending: number) => confirm(
    'Cerrar rodada',
    `${pending ? `Aún hay ${pending} en camino. ` : ''}Todos dejarán de compartir su ubicación y se borrarán las posiciones del grupo.`,
    'Cerrar',
    () => run(() => group.closeRide(id, true)),
  );
  const openReport = () => navigation.navigate('Informe rodada', { id });

  const riders = state?.riders ?? [];
  const me = riders.find((r) => r.user_id === userId);
  const active = !!me?.status && me.status !== 'arrived' && me.status !== 'left';
  const helpers = extra?.helpers ?? [];
  const messages = extra?.messages ?? [];
  const alerts = state && (active || extra?.can_manage)
    ? rideAlerts(riders, { me: userId, gapM: gap, lostAfterS: LOST_AFTER_S, leaderId: state.leader_id, helpers }) : [];

  // Vibra solo cuando aparece un aviso nuevo.
  const keys = [...alerts.map((a) => a.key), ...(state ? messages.filter((m) => m.user_id !== userId).map((m) => `msg:${m.id}`) : [])].join();
  useEffect(() => {
    const next = keys ? keys.split(',') : [];
    if (next.some((k) => !known.current.has(k))) Vibration.vibrate([300, 150, 300]);
    known.current = new Set(next);
  }, [keys]);

  const consent = (allowed: boolean) => (allowed
    ? confirm('Guardar mi recorrido', 'Tu posición durante esta rodada se guardará 30 días y la verán quienes participan, en la repetición. Puedes retirarlo cuando quieras y se borra.', 'Autorizar',
      () => run(() => group.setTrackConsent(id, true)))
    : confirm('Dejar de guardar', 'Se borrará tu recorrido guardado de esta rodada.', 'Borrar',
      () => run(() => group.setTrackConsent(id, false))));
  const replayCard = track && (
    <Card>
      <Text style={s.text}>Repetición de la rodada</Text>
      <Text style={s.muted}>{track.consent ? 'Tu recorrido se está guardando para la repetición (30 días).' : 'Tu recorrido no se guarda. Solo aparece quien lo autoriza.'}</Text>
      <Button title={track.consent ? 'Dejar de guardar y borrar' : 'Guardar mi recorrido'} variant="ghost" disabled={busy} onPress={() => consent(!track.consent)} />
      {track.has_track && <Button title="Ver repetición" variant="ghost" onPress={() => navigation.navigate('Repetición', { id })} />}
    </Card>
  );

  const arrivalCard = arrival && (
    <Card>
      <Text style={s.text}>Avisa que llegaste bien</Text>
      <ContactButtons contacts={arrival} text="Llegué bien. (Nk's Bikers)" />
    </Card>
  );

  if (!state) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Notice text={error} />
        <Notice text={info} tone="success" />
        {arrivalCard}
        {replayCard}
        {state === undefined ? <Text style={s.muted}>Cargando…</Text> : extra?.closed_at ? (
          <>
            <Text style={s.title}>La rodada fue cerrada</Text>
            <Text style={s.text}>Ya no se comparte la ubicación. Si estabas grabando tu recorrido, termínalo en la pestaña Rodar.</Text>
            {extra.can_manage && (
              <>
                <Button title="Informe de participación" onPress={openReport} />
                <Button title="Reabrir rodada" variant="ghost" disabled={busy} onPress={() => run(() => group.closeRide(id, false))} />
              </>
            )}
          </>
        ) : (
          <>
            <Text style={s.title}>Nadie se queda atrás</Text>
            <Text style={s.text}>Al activar el modo rodada se enciende a la vez:</Text>
            {['Tu ubicación para el grupo de esta salida', 'El registro de tu recorrido', 'Avisos de separación, señal perdida y SOS', 'Check-in: combustible, falla o ayuda'].map((t) => (
              <Text key={t} style={s.text}>• {t}</Text>
            ))}
            <Text style={s.muted}>Se puede activar desde 3 horas antes de la salida, solo si confirmaste que vas.</Text>
            <Button title="Activar modo rodada" onPress={activate} loading={busy} />
          </>
        )}
      </ScrollView>
    );
  }

  const mine = me && me.lat !== null && me.lon !== null ? { lat: me.lat, lon: me.lon } : null;
  const chosen = riders.find((r) => r.user_id === selected && r.lat !== null);
  const lit = riders.map((r) => ({ r, l: light(r, LOST_AFTER_S) }));
  const count = (...l: Light[]) => lit.filter((x) => l.includes(x.l)).length;

  // El último de la fila: a quien más camino le falta sobre la ruta.
  const line = state.route;
  const inLine = line ? lit.filter((x) => ['riding', 'stopped', 'sos'].includes(x.l) && x.r.lat !== null) : [];
  const last = inLine.length > 1
    ? inLine.map((x) => ({ id: x.r.user_id, left: alongLine([x.r.lon!, x.r.lat!], line!).left_m })).sort((a, b) => b.left - a.left)[0].id : null;

  const nearDest = active && mine && state.dest_lat !== null
    && meters(mine, { lat: state.dest_lat, lon: state.dest_lon! }) < ARRIVE_M;
  const canRegroup = state.is_owner || state.leader_id === userId;
  const roles = (r: GroupRider) => [state.leader_id === r.user_id && 'Líder', state.sweeper_id === r.user_id && 'Cierre',
    last === r.user_id && 'va de último'].filter(Boolean).join(' · ');

  const status = tally(riders);
  const helping = helpers.find((h) => h.helper === userId)?.target;

  const detail = (r: GroupRider, l: Light) => [
    LIGHTS[l].text,
    r.status === 'fuel' ? 'necesita combustible' : r.status === 'mechanic' ? 'falla mecánica' : '',
    l === 'riding' ? `${Math.round(r.speed_kmh ?? 0)} km/h` : '',
    r.lat !== null && r.age_s !== null && l !== 'riding' ? `ubicación ${since(r.age_s)}` : '',
    mine && r.user_id !== userId && r.lat !== null ? `a ${away(meters(mine, { lat: r.lat, lon: r.lon! }))} de ti` : '',
    chosen && chosen.user_id !== userId && chosen.user_id !== r.user_id && r.lat !== null
      ? `a ${away(meters({ lat: chosen.lat!, lon: chosen.lon! }, { lat: r.lat, lon: r.lon! }))} de ${chosen.name || 'Motociclista'}` : '',
    r.battery !== null ? `batería ${r.battery}%` : '',
  ].filter(Boolean).join(' · ');

  return (
    <View style={s.screen}>
      <View style={{ height: '38%' }}>
        <BikeMap
          guide={state.route ?? []}
          pois={[
            ...hazardPins(road.reports),
            ...lit.filter((x) => x.r.lat !== null).map((x) => ({
              id: x.r.user_id, name: `${x.r.name || 'Motociclista'} · ${LIGHTS[x.l].text}`,
              label: state.leader_id === x.r.user_id ? 'L' : state.sweeper_id === x.r.user_id ? 'C' : undefined,
              lngLat: [x.r.lon!, x.r.lat!] as [number, number], color: LIGHTS[x.l].color,
            })),
            ...(state.dest_lat !== null ? [{ id: 'end', name: `Llegada: ${state.dest_name}`, lngLat: [state.dest_lon!, state.dest_lat] as [number, number], color: END_COLOR }] : []),
            ...(state.regroup ? [{ id: 'regroup', name: `Reagrupamiento: ${state.regroup.name}`, lngLat: [state.regroup.lon, state.regroup.lat] as [number, number], color: colors.primary }] : []),
          ]}
          center={chosen ? [chosen.lon!, chosen.lat!] : mine ? [mine.lon, mine.lat] : undefined}
          fitGuide={!mine}
        />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Notice text={error} />
        <Notice text={info} tone="success" />
        <Text style={s.muted}>
          {!active ? 'No estás compartiendo tu ubicación.'
            : sharing.problem || (sharing.lastSentAt ? `Compartiendo · enviada ${since((Date.now() - sharing.lastSentAt) / 1000)}` : 'Buscando tu ubicación…')}
        </Text>

        {arrivalCard}
        {alerts.map((a) => (
          <Pressable key={a.key} accessibilityRole="alert" onPress={() => setSelected(a.userId)}
            style={{ borderLeftWidth: 5, borderColor: a.level === 'danger' ? colors.danger : WARNING_COLOR, backgroundColor: colors.soft, borderRadius: 12, padding: 14 }}>
            <Text style={s.text}>{a.level === 'danger' ? '🔴 ' : '⚠️ '}{a.text}</Text>
          </Pressable>
        ))}

        {extra && (messages.length > 0 || extra.can_manage) && (
          <Card>
            <Text style={s.muted}>Mensajes al grupo</Text>
            {messages.map((m) => (
              <Text key={m.id} style={s.text}>📣 {m.body} <Text style={s.muted}>· {m.name || 'Motociclista'}, {time(m.created_at)}</Text></Text>
            ))}
            {extra.can_manage && (
              <>
                {QUICK.map((q) => <Button key={q} variant="ghost" title={q} disabled={busy} onPress={() => send(q)} />)}
                <Field label="Escribir mensaje" value={message} onChangeText={setMessage} maxLength={200} />
                <Button title="Enviar al grupo" disabled={busy || !message.trim()} onPress={() => send(message)} />
              </>
            )}
          </Card>
        )}

        <HazardList hazards={road.hazards} onChange={road.reload} alert={active} />
        {mine && <WeatherCard title="Clima cercano" onlyWarnings points={[
          { label: 'Ahora', lat: mine.lat, lon: mine.lon },
          { label: 'En 2 horas', lat: mine.lat, lon: mine.lon, at: Date.now() + 2 * 3600_000 },
        ]} />}

        {state.regroup && (
          <Card style={{ borderColor: colors.primary, borderWidth: 2 }}>
            <Text style={s.muted}>Punto de reagrupamiento · marcado {since(state.regroup.age_s)}</Text>
            <Text style={s.text}>{state.regroup.name}{mine ? ` · a ${away(meters(mine, state.regroup))}` : ''}</Text>
            <Pair>
              <Half title="Cómo llegar" onPress={() => openExternal(mapLink(state.regroup!.lat, state.regroup!.lon))} />
              {canRegroup && <Half variant="ghost" title="Quitar" onPress={() => run(() => group.setRegroup(id, null))} />}
            </Pair>
          </Card>
        )}

        {nearDest && <Button title="Parece que llegaste: confirmar" onPress={() => finish('arrived')} />}

        {active ? (
          <Card>
            <Text style={s.muted}>¿Cómo vas? Tu grupo lo ve al instante.</Text>
            <Pair>
              <Half title="Estoy bien" variant={me!.status === 'ok' ? 'primary' : 'ghost'} disabled={busy} onPress={() => report('ok')} />
              <Half title="Combustible" variant={me!.status === 'fuel' ? 'primary' : 'ghost'} disabled={busy} onPress={() => report('fuel')} />
            </Pair>
            <Pair>
              <Half title="Falla mecánica" variant={me!.status === 'mechanic' ? 'primary' : 'ghost'} disabled={busy} onPress={() => report('mechanic')} />
              <Half title="Necesito ayuda" variant="danger" disabled={busy} onPress={() => report('help')} />
            </Pair>
            {!!sos && (
              <>
                <Text style={s.muted}>Tu grupo ya ve la alerta. No avisa a servicios de emergencia.</Text>
                <ContactButtons contacts={sos.contacts} text={sos.text} />
              </>
            )}
            <Pair>
              <Half title="Ya llegué" variant="ghost" disabled={busy} onPress={() => finish('arrived')} />
              <Half title="Me retiro" variant="ghost" disabled={busy} onPress={() => finish('left')} />
            </Pair>
          </Card>
        ) : <Button title="Volver a activar modo rodada" variant="ghost" onPress={activate} disabled={busy} />}

        {canRegroup && !state.regroup && (
          <>
            {mine && <Button variant="ghost" title="Reagrupar donde estoy" disabled={busy}
              onPress={() => run(() => group.setRegroup(id, { name: 'Ubicación del líder', ...mine }))} />}
            <Button variant="ghost" title="Buscar un punto de reagrupamiento" onPress={() => setPicking(!picking)} />
            {picking && <PlacePicker label="Reagrupamiento" color={colors.primary} value={null}
              near={mine ? [mine.lon, mine.lat] : undefined}
              onChange={(spot) => spot && run(async () => {
                await group.setRegroup(id, { name: spot.name, lat: spot.lngLat[1], lon: spot.lngLat[0] });
                setPicking(false);
              })} />}
          </>
        )}

        <Card>
          <Text style={s.text}>
            {count('riding', 'stopped', 'sos')} en ruta · {count('arrived')} llegaron · {riders.length} confirmados
          </Text>
          <Text style={s.muted}>🟢 en ruta  🟡 detenido  🔴 SOS  ⚪ sin señal  🔵 llegó</Text>
          <Text style={s.muted}>En el mapa: L es el líder y C el cierre.</Text>
        </Card>
        {extra?.can_manage && (
          <Card style={{ borderColor: colors.primary }}>
            <Text style={s.text}>Panel del organizador</Text>
            {extra.started_at && <Text style={s.muted}>Inició {extra.started_by || 'Motociclista'} a las {time(extra.started_at)}</Text>}
            <Text style={s.muted}>Faltan por llegar ({status.onRoad.length}): {status.onRoad.join(', ') || 'nadie'}</Text>
            <Text style={s.muted}>Sin activar ({status.inactive.length}): {status.inactive.join(', ') || 'nadie'}</Text>
            {status.left.length > 0 && <Text style={s.muted}>Se retiraron: {status.left.join(', ')}</Text>}
            {!!last && <Text style={s.muted}>Va de último: {riders.find((r) => r.user_id === last)?.name || 'Motociclista'}</Text>}
            <Button title="Informe de participación" variant="ghost" onPress={openReport} />
            <Button title="Cerrar rodada" variant="danger" disabled={busy} onPress={() => close(status.onRoad.length)} />
          </Card>
        )}
        <Text style={s.muted}>Toca a un compañero para ver a qué distancia está cada uno de él.</Text>
        <Field label="Buscar participante" value={query} onChangeText={setQuery} maxLength={60} />
        {lit.filter((x) => normalize(`${x.r.name} ${x.r.bike}`).includes(normalize(query.trim()))).map(({ r, l }) => (
          <Card key={r.user_id} style={r.user_id === selected ? { borderColor: colors.primary } : undefined}>
            <Pressable accessibilityRole="button" onPress={() => setSelected(r.user_id === selected ? '' : r.user_id)}
              style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: LIGHTS[l].color }} />
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{r.name || 'Motociclista'}{r.user_id === userId ? ' (tú)' : ''}{r.bike ? ` · ${r.bike}` : ''}</Text>
                {!!roles(r) && <Text style={[s.muted, { color: colors.primary, fontWeight: '700' }]}>{roles(r)}</Text>}
                <Text style={s.muted}>{detail(r, l)}</Text>
                {helpersOf(helpers, riders, r.user_id).length > 0 && (
                  <Text style={[s.muted, { color: colors.success }]}>Van a ayudar: {helpersOf(helpers, riders, r.user_id).join(', ')}</Text>
                )}
              </View>
            </Pressable>
            {extra && active && r.user_id !== userId && (r.status === 'fuel' || r.status === 'mechanic' || r.status === 'help') && (
              <Button title={helping === r.user_id ? 'Ya no puedo ayudar' : 'Voy a ayudar'} variant={helping === r.user_id ? 'ghost' : 'primary'}
                disabled={busy} onPress={() => run(() => group.offerHelp(id, helping === r.user_id ? null : r.user_id))} />
            )}
            {state.is_owner && r.user_id === selected && (
              <>
                <Pair>
                  <Half title={state.leader_id === r.user_id ? 'Quitar líder' : 'Hacer líder'} variant="ghost"
                    onPress={() => run(() => group.setRoles(id, state.leader_id === r.user_id ? null : r.user_id, state.sweeper_id))} />
                  <Half title={state.sweeper_id === r.user_id ? 'Quitar cierre' : 'Hacer cierre'} variant="ghost"
                    onPress={() => run(() => group.setRoles(id, state.leader_id, state.sweeper_id === r.user_id ? null : r.user_id))} />
                </Pair>
                {r.user_id !== userId && <Button variant="danger" title="Retirar de la rodada"
                  onPress={() => confirm('Retirar de la rodada', `${r.name || 'Esta persona'} dejará de ver al grupo y no podrá volver.`, 'Retirar',
                    () => run(() => group.removeFromRide(id, r.user_id)))} />}
              </>
            )}
          </Card>
        ))}

        {replayCard}
        <Button title="Seguridad y familia" variant="ghost" onPress={() => navigation.navigate('Seguridad', { event: id })} />
        <Text style={s.muted}>Avisar separación a más de:</Text>
        <Pair>
          {GAPS.map(([m, label]) => <Half key={m} title={label} variant={gap === m ? 'primary' : 'ghost'} onPress={() => setGap(m)} />)}
        </Pair>
        <Text style={s.muted}>
          Los avisos llegan solo con la app abierta. "Sin señal" aparece tras 2 minutos sin ubicación. No manipules el teléfono mientras conduces.
        </Text>
      </ScrollView>
    </View>
  );
}
