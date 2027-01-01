import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Meter } from '../components/charts';
import Chips from '../components/Chips';
import ExpenseForm from '../components/trips/ExpenseForm';
import TripForm from '../components/trips/TripForm';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { openExternal } from '../lib/links';
import { isoDate, showDate } from '../lib/garage';
import { budgetStatus, byCategory, CATEGORIES, money, total } from '../lib/money';
import type { RootStack } from '../navigation';
import { deleteExpense, MyExpense, myExpenses, myTrips, receiptUrl, Trip } from '../services/trips';
import { colors, WARNING_COLOR } from '../theme';

const BUDGET_COLOR = { ok: colors.primary, warn: WARNING_COLOR, over: colors.danger };

export default function TripsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [tab, setTab] = useState<'trips' | 'expenses'>('trips');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [expenses, setExpenses] = useState<MyExpense[]>([]);
  const [period, setPeriod] = useState<'month' | 'year' | 'all'>('month');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [t, e] = await Promise.all([myTrips(), myExpenses()]);
      setTrips(t); setExpenses(e); setError('');
    } catch (e) { setError(errorText(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const prefix = period === 'month' ? isoDate().slice(0, 7) : period === 'year' ? isoDate().slice(0, 4) : '';
  const shown = expenses.filter((e) => e.spent_on.startsWith(prefix));
  const sum = total(shown);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Notice text={error} />
      <Chips options={[['trips', 'Viajes'], ['expenses', 'Mis gastos']]} value={tab} onChange={setTab} />

      {tab === 'trips' && (
        <>
          {creating ? <TripForm onSaved={(id) => { setCreating(false); nav.navigate('Viaje', { id }); }} onCancel={() => setCreating(false)} />
            : <Button title="Nuevo viaje" onPress={() => setCreating(true)} />}
          {trips.length === 0 && <Text style={s.muted}>Crea un viaje para llevar etapas, presupuesto y gastos.</Text>}
          {trips.map((t) => {
            const status = budgetStatus(Number(t.spent), Number(t.budget));
            return (
              <Pressable key={t.id} accessibilityRole="button" onPress={() => nav.navigate('Viaje', { id: t.id })}>
                <Card>
                  <Text style={s.text}>{t.name}</Text>
                  <Text style={s.muted}>{showDate(t.starts_on)}{t.ends_on !== t.starts_on ? ` a ${showDate(t.ends_on)}` : ''}{t.is_owner ? '' : ' · invitado'}</Text>
                  {Number(t.budget) > 0
                    ? <Meter label="Presupuesto" value={`${money(Number(t.spent))} de ${money(Number(t.budget))}`} part={status.part} color={BUDGET_COLOR[status.level]} />
                    : <Text style={s.muted}>Gastado: {money(Number(t.spent))}</Text>}
                </Card>
              </Pressable>
            );
          })}
        </>
      )}

      {tab === 'expenses' && (
        <>
          <ExpenseForm tripId={null} onSaved={load} />
          <Chips options={[['month', 'Este mes'], ['year', 'Este año'], ['all', 'Todo']]} value={period} onChange={setPeriod} />
          <Card>
            <Text style={s.title}>{money(sum)}</Text>
            <Text style={s.muted}>Lo que has pagado tú en el periodo</Text>
            {byCategory(shown.map((e) => ({ category: e.category, amount: Number(e.amount) }))).map((c) => (
              <Meter key={c.category} label={CATEGORIES[c.category]} value={money(c.amount)} part={sum ? c.amount / sum : 0} />
            ))}
          </Card>
          {shown.map((e) => (
            <Card key={e.id}>
              <Text style={s.text}>{money(Number(e.amount))} · {CATEGORIES[e.category]}</Text>
              <Text style={s.muted}>{[showDate(e.spent_on), e.trip_name, e.liters && `${Number(e.liters)} L`, e.note].filter(Boolean).join(' · ')}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {!!e.receipt_path && <View style={{ flex: 1 }}><Button variant="ghost" title="Ver comprobante"
                  onPress={() => receiptUrl(e.receipt_path!).then(openExternal).catch((x) => setError(errorText(x)))} /></View>}
                <View style={{ flex: 1 }}><Button variant="danger" title="Eliminar" onPress={() => confirm('Eliminar gasto', money(Number(e.amount)), 'Eliminar',
                  () => deleteExpense(e.id).then(load).catch((x) => setError(errorText(x))))} /></View>
              </View>
            </Card>
          ))}
        </>
      )}
    </ScrollView>
  );
}
