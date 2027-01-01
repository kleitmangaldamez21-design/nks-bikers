// Sugiere en qué kilómetro cargar combustible y descansar a lo largo de la ruta.
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { formatDuration } from '../lib/geo';
import { pointsEvery } from '../lib/history';
import type { PlannedRoute } from '../services/routes';
import { Card, Field, s } from './ui';

const REST_S = 2 * 3600;

export default function StopPlanner({ route, onShow }: { route: PlannedRoute; onShow: (p: [number, number]) => void }) {
  const [range, setRange] = useState('');
  const km = /^\d{2,4}$/.test(range.trim()) ? Number(range) : 0;
  // Se carga al 80 % de la autonomía para no llegar vacío.
  const fuel = km >= 20 ? pointsEvery(route.coordinates, km * 800) : [];
  const rests = route.duration_s > REST_S ? pointsEvery(route.coordinates, (route.distance_m * REST_S) / route.duration_s) : [];

  return (
    <Card>
      <Text style={s.text}>Paradas sugeridas</Text>
      <Field label="Autonomía de tu moto en km (tanque lleno)" value={range} onChangeText={setRange} keyboardType="number-pad" maxLength={4} />
      {fuel.map((p) => (
        <Pressable key={`f${p.km}`} accessibilityRole="button" onPress={() => onShow(p.lngLat)}>
          <Text style={s.text}>⛽ Carga cerca del km {p.km}</Text>
        </Pressable>
      ))}
      {km >= 20 && fuel.length === 0 && <Text style={s.muted}>Con el tanque lleno no necesitas cargar en esta ruta.</Text>}
      {rests.map((p, i) => (
        <Pressable key={`r${p.km}`} accessibilityRole="button" onPress={() => onShow(p.lngLat)}>
          <Text style={s.text}>☕ Descansa cerca del km {p.km} (tras {formatDuration((i + 1) * REST_S)})</Text>
        </Pressable>
      ))}
      <Text style={s.muted}>Toca una parada para verla en el mapa y usa "Gasolineras" o "Paradas" para elegir el lugar.</Text>
    </Card>
  );
}
