import { useState } from 'react';
import { Text } from 'react-native';
import Chips from '../Chips';
import DateField from '../DateField';
import PhotoPicker from '../PhotoPicker';
import { Button, Card, Field, Notice, errorText, s } from '../ui';
import { isoDate } from '../../lib/garage';
import { CATEGORIES, Category, parseAmount } from '../../lib/money';
import { useUserId } from '../../navigation/session';
import { addExpense } from '../../services/trips';

export default function ExpenseForm({ tripId, canShare, onSaved }: { tripId: string | null; canShare?: boolean; onSaved: () => void }) {
  const userId = useUserId();
  const [category, setCategory] = useState<Category>('fuel');
  const [amount, setAmount] = useState('');
  const [liters, setLiters] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDate());
  const [shared, setShared] = useState(true);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const value = parseAmount(amount);

  async function save() {
    setBusy(true); setError('');
    try {
      await addExpense(userId, {
        trip: tripId, category, amount: value!, spent_on: date, note: note.trim(),
        liters: category === 'fuel' ? parseAmount(liters) : null, shared: !!canShare && shared,
      }, photo);
      setAmount(''); setLiters(''); setNote(''); setPhoto(null); setRound(round + 1);
      onSaved();
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  return (
    <Card>
      <Text style={s.text}>Anotar gasto</Text>
      <Chips options={Object.entries(CATEGORIES) as [Category, string][]} value={category} onChange={setCategory} />
      <Field label="Monto en $" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={10} />
      {category === 'fuel' && <Field label="Litros (opcional, sirve para el rendimiento)" value={liters} onChangeText={setLiters} keyboardType="decimal-pad" maxLength={6} />}
      <DateField key={round} label="Fecha" value={date} onChange={setDate} />
      <Field label="Descripción (opcional)" value={note} onChangeText={setNote} maxLength={200} />
      {canShare && <Chips options={[[1, 'Lo dividimos'], [0, 'Solo mío']]} value={shared ? 1 : 0} onChange={(v) => setShared(v === 1)} />}
      <PhotoPicker single title={photo ? 'Comprobante listo (cambiar)' : 'Foto del comprobante'} onPick={(p) => setPhoto(p[0] ?? null)} />
      <Notice text={error} />
      <Button title="Guardar gasto" loading={busy} disabled={value === null || !date} onPress={save} />
    </Card>
  );
}
