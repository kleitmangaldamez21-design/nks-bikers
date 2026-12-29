import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, Text } from 'react-native';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import type { RootStack } from '../navigation';
import { EventSummary, listEvents, when } from '../services/events';

export default function EventsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    setError('');
    listEvents().then(setEvents).catch((e) => setError(errorText(e)));
  }, []));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Button title="Crear salida" onPress={() => nav.navigate('Nueva salida')} />
      <Notice text={error} />
      {events?.length === 0 && <Notice tone="muted" text="No tienes salidas próximas. Crea una o abre el enlace que te envíen." />}
      {events?.map((e) => (
        <Pressable key={e.id} accessibilityRole="button" onPress={() => nav.navigate('Salida', { id: e.id })}>
          <Card>
            <Text style={s.title}>{e.title}</Text>
            <Text style={s.text}>{when(e.starts_at)}</Text>
            <Text style={s.muted}>{e.meet_name}</Text>
            <Text style={s.muted}>
              {e.level} · {e.going_count} {e.going_count === 1 ? 'confirmado' : 'confirmados'}
              {e.is_owner ? ' · la organizas tú' : e.my_going === false ? ' · no vas' : e.my_going ? ' · vas' : ''}
            </Text>
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
