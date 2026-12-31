import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text, View } from 'react-native';
import { formatKm } from '../../lib/geo';
import { startOfMonth } from '../../lib/stats';
import { getRanking, Ranking as Data, setRanking } from '../../services/community';
import { colors } from '../../theme';
import { Meter } from '../charts';
import { Button, Card, Notice, errorText, s } from '../ui';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Ranking() {
  const [data, setData] = useState<Data | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setData(await getRanking(startOfMonth(new Date()))); setError(''); } catch (e) { setError(errorText(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function join(joined: boolean) {
    setBusy(true);
    try { await setRanking(joined); await load(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  if (data === undefined) return <Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} />;
  if (data === null) return <Text style={s.text}>Únete a un club en la pestaña En vivo para ver la clasificación.</Text>;

  const count = `${data.participants} ${data.participants === 1 ? 'miembro participa' : 'miembros participan'}`;
  const top = Math.max(1, ...data.rows.map((r) => r.distance_m));
  return (
    <>
      <Notice text={error} />
      {!data.joined ? (
        <Card>
          <Text style={s.title}>Clasificación del club</Text>
          <Text style={s.text}>Es voluntaria. Si participas, los demás participantes verán tu nombre, tus kilómetros y cuántos recorridos hiciste este mes, y tú verás los suyos.</Text>
          <Text style={s.muted}>Nunca se muestran tus recorridos, ubicaciones ni velocidades. {count}.</Text>
          <Button title="Participar" loading={busy} onPress={() => join(true)} />
        </Card>
      ) : (
        <>
          <Text style={s.title}>Kilómetros de {new Date().toLocaleDateString('es', { month: 'long' })}</Text>
          <Text style={s.muted}>{count}.</Text>
          {data.rows.map((r, i) => (
            <Card key={i} style={r.me ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={[s.title, { minWidth: 32 }]}>{(r.distance_m > 0 && MEDALS[i]) || i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Meter label={`${r.name}${r.me ? ' (tú)' : ''}`} value={formatKm(r.distance_m)} part={r.distance_m / top} />
                  <Text style={s.muted}>{r.rides} {r.rides === 1 ? 'recorrido' : 'recorridos'}</Text>
                </View>
              </View>
            </Card>
          ))}
          <Button variant="ghost" title="Dejar de participar" loading={busy} onPress={() => join(false)} />
          <Text style={s.muted}>Solo cuentan los recorridos ya sincronizados.</Text>
        </>
      )}
    </>
  );
}
