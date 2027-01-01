import { useState } from 'react';
import { parseDate, showDate } from '../lib/garage';
import { Field } from './ui';

/** Fecha escrita como DD/MM/AAAA; entrega AAAA-MM-DD o '' si no es válida. */
export default function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value ? showDate(value) : '');
  return <Field label={`${label} (DD/MM/AAAA)`} value={text} maxLength={10} keyboardType="numbers-and-punctuation"
    onChangeText={(t) => { setText(t); onChange(parseDate(t) ?? ''); }} />;
}
