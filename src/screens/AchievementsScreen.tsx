import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { ScrollView, Text, View } from 'react-native';
import { Meter } from '../components/charts';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { achievements, Goal, MONTH_TARGETS, monthChallenges, reached } from '../lib/achievements';
import { appUrl, openExternal, whatsappLink } from '../lib/links';
import { useUserId } from '../navigation/session';
import { allRides, completedRoutes } from '../services/achievements';
import type { RideSummary } from '../services/rides';
import { colors } from '../theme';

export const targetKey = (userId: string) => `month-target:${userId}`;

const amount = (g: Goal) => {
  const shown = g.unit === 'km' ? Math.floor(g.value) : g.value;
  return `${shown} de ${g.target}${g.unit ? ` ${g.unit}` : ''}`;
};

export default function AchievementsScreen() {
  const userId = useUserId();
  const [rides, setRides] = useState<RideSummary[]>();
  const [routesDone, setRoutesDone] = useState(0);
  const [target, setTarget] = useState<number>(MONTH_TARGETS[0]);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(targetKey(userId)).then((v) => v && setTarget(Number(v)));
    allRides(userId).then(async (r) => {
      setRides(r.rides);
      setOffline(r.offline);
      setRoutesDone(await completedRoutes(userId, r.rides));
    }).catch((e) => setError(errorText(e)));
  }, [userId]));

  if (!rides) {
    return <View style={[s.screen, s.content]}><Notice text={error || 'Cargando…'} tone={error ? 'danger' : 'muted'} /></View>;
  }

  const month = monthChallenges(rides, new Date(), target);
  const all = achievements(rides, routesDone);
  const unlocked = all.filter(reached);
  const monthName = new Date().toLocaleDateString('es', { month: 'long' });

  const choose = (km: number) => {
    setTarget(km);
    AsyncStorage.setItem(targetKey(userId), String(km));
  };

  const share = () => openExternal(whatsappLink(
    `Mis logros en Nk's Bikers 🏍️\n${unlocked.map((g) => `${g.icon} ${g.title}`).join('\n')}\n${appUrl()}`,
  ));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {offline && <Notice tone="muted" text="Sin conexión: puede faltar parte de tu historial." />}
      <Text style={s.title}>Retos de {monthName}</Text>
      <Text style={s.muted}>Tu meta de kilómetros:</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {MONTH_TARGETS.map((km) => (
          <View key={km} style={{ flex: 1 }}>
            <Button title={`${km} km`} variant={target === km ? 'primary' : 'ghost'} onPress={() => choose(km)} />
          </View>
        ))}
      </View>
      {month.map((g) => (
        <Card key={g.id} style={reached(g) ? { borderColor: colors.success, borderWidth: 2 } : undefined}>
          <Text style={s.text}>{g.icon} {g.title}</Text>
          <Meter label={reached(g) ? '¡Reto cumplido!' : 'Avance'} value={amount(g)} part={g.value / g.target}
            color={reached(g) ? colors.success : colors.primary} />
        </Card>
      ))}

      <Text style={[s.title, { marginTop: 8 }]}>Logros · {unlocked.length} de {all.length}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {all.map((g) => (
          <View key={g.id} accessibilityLabel={`${g.title}: ${reached(g) ? 'conseguido' : amount(g)}`}
            style={{
              flexBasis: '46%', flexGrow: 1, borderRadius: 18, padding: 14, gap: 6, alignItems: 'center',
              backgroundColor: colors.soft, borderWidth: 2, borderColor: reached(g) ? colors.primary : 'transparent',
            }}>
            <Text style={{ fontSize: 34, opacity: reached(g) ? 1 : 0.3 }}>{g.icon}</Text>
            <Text style={[s.text, { textAlign: 'center', fontSize: 14, fontWeight: '600' }]}>{g.title}</Text>
            <Text style={[s.muted, { fontSize: 12 }]}>{reached(g) ? '✓ Conseguido' : amount(g)}</Text>
          </View>
        ))}
      </View>
      {unlocked.length > 0 && <Button title="Compartir mis logros por WhatsApp" onPress={share} />}
      <Text style={s.muted}>
        Se calculan de tus recorridos guardados; si borras uno, deja de contar. Una ruta cuenta como completada si
        recorres al menos el 90 %. Respeta los límites y descansa: aquí no se premia la velocidad.
      </Text>
    </ScrollView>
  );
}
