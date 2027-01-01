// Avisos reunidos en un solo lugar: mantenimiento, documentos y presupuestos.
import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppAlert, appAlerts } from '../lib/alerts';
import { isoDate } from '../lib/garage';
import type { RootStack } from '../navigation';
import { loadGarage } from '../services/garage';
import { myTrips } from '../services/trips';
import { colors, WARNING_COLOR } from '../theme';
import { Heading } from './charts';
import { Card, s } from './ui';

export default function AlertsCard() {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [alerts, setAlerts] = useState<AppAlert[]>([]);

  useFocusEffect(useCallback(() => {
    Promise.allSettled([loadGarage(), myTrips()]).then(([garage, trips]) => {
      const g = garage.status === 'fulfilled' ? garage.value : { bikes: [], services: [], docs: [] };
      const t = trips.status === 'fulfilled' ? trips.value.map((x) => ({ ...x, budget: Number(x.budget), spent: Number(x.spent) })) : [];
      setAlerts(appAlerts({ ...g, trips: t }, isoDate()));
    });
  }, []));

  if (!alerts.length) return null;
  return (
    <Card>
      <Heading icon="bell" title={`Avisos (${alerts.length})`} />
      {alerts.slice(0, 5).map((a) => (
        <Pressable key={a.key} accessibilityRole="button" onPress={() => (a.screen === 'Viaje' ? nav.navigate('Viaje', { id: a.id! }) : nav.navigate('Mi garaje'))}
          style={{ borderLeftWidth: 4, borderColor: a.level === 'danger' ? colors.danger : WARNING_COLOR, paddingLeft: 10, paddingVertical: 4 }}>
          <Text style={s.text}>{a.text}</Text>
        </Pressable>
      ))}
    </Card>
  );
}
