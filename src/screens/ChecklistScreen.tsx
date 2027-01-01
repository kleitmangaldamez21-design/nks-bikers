import { useCallback, useState } from 'react';
import Feather from '@expo/vector-icons/Feather';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useUserId } from '../navigation/session';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import Chips from '../components/Chips';
import { Checklist, ChecklistItem, Group, groupOf } from '../lib/checklist';
import { uuid } from '../lib/id';
import { loadChecklist, saveChecklist } from '../services/checklist';
import { colors } from '../theme';

export default function ChecklistScreen() {
  const userId = useUserId();
  const [list, setList] = useState<Checklist | null>(null);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [group, setGroup] = useState<Group>('moto');

  useFocusEffect(useCallback(() => {
    loadChecklist(userId).then(setList).catch((e) => setError(errorText(e)));
  }, [userId]));

  if (!list) return <View style={[s.screen, s.content]}><ActivityIndicator color={colors.primary} /><Notice text={error} /></View>;

  function update(items: ChecklistItem[]) {
    const next = { items, updatedAt: new Date().toISOString(), dirty: true };
    setList(next);
    saveChecklist(userId, next)
      .then((saved) => setList((cur) => (cur?.updatedAt === saved.updatedAt ? saved : cur)))
      .catch((e) => setError(errorText(e)));
  }

  const done = list.items.filter((i) => i.done).length;
  const ready = list.items.length > 0 && done === list.items.length;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{ready ? '¡Listo para rodar!' : `Revisión: ${done} de ${list.items.length}`}</Text>
      <Notice tone="muted" text={list.dirty ? 'Guardado en el teléfono; se sincronizará al tener conexión.' : ''} />
      <Notice text={error} />
      <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.soft }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: ready ? colors.success : colors.primary, width: `${list.items.length ? (done / list.items.length) * 100 : 0}%` }} />
      </View>
      {([['moto', 'La moto'], ['equipo', 'Tu equipo']] as const).map(([key, heading]) => (
      <Card key={key}>
        <Text style={[s.text, { fontWeight: '700' }]}>{heading}</Text>
        {list.items.filter((i) => groupOf(i) === key).map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
              onPress={() => update(list.items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}>
              <Feather name={item.done ? 'check-circle' : 'circle'} size={22} color={item.done ? colors.success : colors.muted} />
              <Text style={[s.text, { flex: 1 }, item.done && { color: colors.muted }]}>{item.label}</Text>
            </Pressable>
            <Pressable accessibilityLabel={`Quitar ${item.label}`} hitSlop={12}
              onPress={() => update(list.items.filter((i) => i.id !== item.id))}>
              <Feather name="x" size={18} color={colors.muted} />
            </Pressable>
          </View>
        ))}
      </Card>
      ))}
      <Field label="Agregar punto de revisión" value={label} onChangeText={setLabel} maxLength={80} />
      <Chips options={[['moto', 'La moto'], ['equipo', 'Tu equipo']]} value={group} onChange={setGroup} />
      <Button variant="ghost" title="Agregar" disabled={!label.trim() || list.items.length >= 100}
        onPress={() => { update([...list.items, { id: uuid(), label: label.trim(), done: false, group }]); setLabel(''); }} />
      <Button title="Reiniciar para nueva rodada" onPress={() => update(list.items.map((i) => ({ ...i, done: false })))} />
    </ScrollView>
  );
}
