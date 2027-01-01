import { useEffect, useMemo, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import { Meter } from '../components/charts';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { positionAt, splits, timeRange } from '../lib/replay';
import type { RootStack } from '../navigation';
import { loadGroupTrack } from '../services/groupRide';
import { colors } from '../theme';

const FRAMES = 150; // la repetición completa dura unos 30 segundos
const COLORS = ['#F2600C', '#2E9BFF', '#4CCB7A', '#B36BFF', '#E0568B', '#14A8A0', '#A9744F', '#8A8791'];
const clock = (ms: number) => new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

export default function ReplayScreen({ route }: NativeStackScreenProps<RootStack, 'Repetición'>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadGroupTrack>>>();
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { loadGroupTrack(route.params.id).then(setData).catch((e) => setError(errorText(e))); }, [route.params.id]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame((f) => Math.min(FRAMES, f + 1)), 200);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => { if (frame === FRAMES) setPlaying(false); }, [frame]);

  const apart = useMemo(() => (data ? splits(data.riders, data.leader_id) : []), [data]);

  if (!data) {
    return <View style={[s.screen, s.content]}><Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} /></View>;
  }
  const range = timeRange(data.riders);
  if (!range) {
    return <View style={[s.screen, s.content]}><Text style={s.text}>Nadie guardó su recorrido en esta rodada.</Text></View>;
  }
  const time = range[0] + ((range[1] - range[0]) * frame) / FRAMES;
  const chosen = data.riders.find((r) => r.user_id === selected);
  const jump = (ms: number) => { setPlaying(false); setFrame(Math.round(((ms - range[0]) / (range[1] - range[0] || 1)) * FRAMES)); };

  return (
    <View style={s.screen}>
      <View style={{ height: '45%' }}>
        <BikeMap guide={data.route ?? []} line={chosen?.points.map((p): [number, number] => [p[1], p[0]]) ?? []}
          pois={data.riders.flatMap((r, i) => {
            const at = positionAt(r.points, time);
            return at ? [{ id: r.user_id, name: r.name || 'Motociclista', lngLat: [at[1], at[0]] as [number, number], color: COLORS[i % COLORS.length], label: r.user_id === data.leader_id ? 'L' : undefined }] : [];
          })} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{data.title}</Text>
        <Card>
          <Button title={playing ? 'Pausar' : 'Reproducir'} onPress={() => { if (!playing && frame === FRAMES) setFrame(0); setPlaying(!playing); }} />
          <Meter label={clock(time)} value={`${clock(range[0])} a ${clock(range[1])}`} part={frame / FRAMES} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Atrás" variant="ghost" onPress={() => { setPlaying(false); setFrame(Math.max(0, frame - 10)); }} /></View>
            <View style={{ flex: 1 }}><Button title="Adelante" variant="ghost" onPress={() => { setPlaying(false); setFrame(Math.min(FRAMES, frame + 10)); }} /></View>
          </View>
        </Card>
        <Text style={s.muted}>Toca un nombre para ver su recorrido. Solo aparecen quienes lo autorizaron.</Text>
        {data.riders.map((r, i) => (
          <Pressable key={r.user_id} accessibilityRole="button" onPress={() => setSelected(selected === r.user_id ? '' : r.user_id)}>
            <Card style={selected === r.user_id ? { borderColor: colors.primary } : undefined}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS[i % COLORS.length] }} />
                <Text style={[s.text, { flex: 1 }]}>{r.name || 'Motociclista'}</Text>
                <Text style={s.muted}>{positionAt(r.points, time) ? '' : 'sin datos ahora'}</Text>
              </View>
            </Card>
          </Pressable>
        ))}
        <Card>
          <Text style={s.text}>Separaciones de más de 1 km: {apart.length}</Text>
          {apart.map((x) => (
            <Button key={`${x.user_id}${x.from}`} variant="ghost" title={`${x.name || 'Motociclista'} · ${clock(x.from)} a ${clock(x.to)}`} onPress={() => jump(x.from)} />
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}
