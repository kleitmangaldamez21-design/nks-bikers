import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import BikeMap from '../components/BikeMap';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { ago } from '../lib/geo';
import { appUrl, openExternal, whatsappLink } from '../lib/links';
import { useUserId } from '../navigation/session';
import * as live from '../services/live';
import { colors } from '../theme';

const RECENT_MS = 2 * 60000;
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function LiveScreen() {
  const userId = useUserId();
  const invited = useRoute<RouteProp<{ live: { invited?: boolean } }, 'live'>>().params?.invited;
  const [club, setClub] = useState<live.Club | null>();
  const [riders, setRiders] = useState<live.Rider[]>([]);
  const [sharing, setSharingState] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const current = await live.loadClub();
      setClub(current);
      setRiders(current ? await live.loadRiders() : []);
      setSharingState(await live.isSharing(userId));
      setError('');
    } catch (e) { setError(errorText(e)); }
  }, [userId]);

  // Se actualiza cada 10 s solo mientras la pestaña está abierta.
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]));

  const run = (action: () => Promise<void>) => {
    setError('');
    action().then(load).catch((e) => setError(errorText(e)));
  };

  const located = riders.filter((r) => r.lat !== null);
  const selected = located.find((r) => r.user_id === selectedId);
  const shown = riders.filter((r) => normalize(`${r.display_name} ${r.bike}`).includes(normalize(query.trim())));

  // El código viaja en el mensaje; quien lo recibe lo escribe al entrar.
  const invite = () => club && openExternal(whatsappLink([
    `🏍️ Únete a mi club *${club.name}* en Nk's Bikers.`,
    `1. Abre: ${appUrl()}?club=1`,
    '2. Crea tu cuenta o entra.',
    `3. En "En vivo" escribe este código: *${club.code}*`,
  ].join('\n')));

  if (!club) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Notice text={error} />
        {club === null && (
          <>
            <Text style={s.text}>
              {invited ? 'Te invitaron a un club. Escribe el código que viene en el mensaje.' : 'Para ver a otros en el mapa, entra a un club con su código o crea el tuyo.'}
            </Text>
            <Field label="Código del club" value={code} onChangeText={setCode} autoCapitalize="characters" maxLength={10} />
            <Button title="Entrar al club" disabled={code.trim().length < 10} onPress={() => run(() => live.joinClub(code))} />
            <Field label="Nombre de un club nuevo" value={name} onChangeText={setName} maxLength={60} />
            <Button variant="ghost" title="Crear club" disabled={!name.trim()} onPress={() => run(() => live.createClub(name))} />
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <View style={s.screen}>
      <View style={{ height: '45%' }}>
        <BikeMap
          pois={located.map((r) => ({
            id: r.user_id, name: r.display_name || 'Sin nombre', lngLat: [r.lon!, r.lat!] as [number, number],
            color: Date.now() - Date.parse(r.updated_at!) < RECENT_MS ? colors.primary : '#9A969F',
          }))}
          guide={selected?.track ?? []}
          fitGuide={false}
          center={selected ? [selected.lon!, selected.lat!] : located[0] ? [located[0].lon!, located[0].lat!] : undefined}
        />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Notice text={error} />
        {invited && !club.is_owner && <Notice tone="muted" text={`Ya estás en "${club.name}". Para entrar a otro club, primero sal de este.`} />}
        {riders.length === 0 && <Button title="Invitar por WhatsApp" onPress={invite} />}
        <Button
          title={sharing ? 'Dejar de compartir mi ubicación' : 'Compartir mi ubicación'}
          variant={sharing ? 'danger' : 'primary'}
          onPress={() => sharing
            ? run(() => live.setSharing(userId, false))
            : confirm('Compartir ubicación', `Los miembros de "${club.name}" verán dónde estás y tu recorrido mientras grabas en la pestaña Rodar.`, 'Compartir', () => run(() => live.setSharing(userId, true)))}
        />
        <Notice tone="muted" text={sharing ? 'Compartiendo: inicia un recorrido en Rodar para aparecer en el mapa.' : 'Nadie ve tu ubicación.'} />
        <Field label="Buscar motociclista" value={query} onChangeText={setQuery} maxLength={60} />
        {riders.length === 0 && <Text style={s.muted}>Aún no hay más miembros. Invítalos por WhatsApp.</Text>}
        {shown.map((r) => (
          <Card key={r.user_id} style={r.user_id === selectedId ? { borderColor: colors.primary } : undefined}>
            <Pressable accessibilityRole="button" disabled={r.lat === null} onPress={() => setSelectedId(r.user_id === selectedId ? '' : r.user_id)}>
              <Text style={s.text}>{r.display_name || 'Sin nombre'}{r.bike ? ` · ${r.bike}` : ''}</Text>
              <Text style={s.muted}>
                {r.lat === null ? 'Sin ubicación compartida' : `${ago(r.updated_at!)} · ${Math.round(r.speed_kmh!)} km/h · toca para ver su recorrido`}
              </Text>
            </Pressable>
            {club.is_owner && (
              <Button variant="ghost" title="Expulsar del club" onPress={() => confirm('Expulsar', `${r.display_name}. El código del club cambiará.`, 'Expulsar', () => run(() => live.removeMember(r.user_id)))} />
            )}
          </Card>
        ))}
        <Card>
          <Text style={s.text}>{club.name}</Text>
          <Text style={s.title} selectable>{club.code}</Text>
          <Text style={s.muted}>Código de invitación. Compártelo solo con personas de confianza.</Text>
          {riders.length > 0 && <Button title="Invitar por WhatsApp" onPress={invite} />}
          <Button variant="danger" title={club.is_owner ? 'Cerrar el club' : 'Salir del club'}
            onPress={() => confirm(club.is_owner ? 'Cerrar el club' : 'Salir del club', 'Dejarás de ver y ser visto por sus miembros.', 'Salir', () => run(async () => { await live.setSharing(userId, false); await live.leaveClub(); }))} />
        </Card>
      </ScrollView>
    </View>
  );
}
