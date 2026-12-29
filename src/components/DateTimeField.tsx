import { Field } from './ui';

/** Fecha y hora local como "AAAA-MM-DDTHH:MM". */
export default function DateTimeField({ label, value, onChange }: {
  label: string; value: string; onChange: (value: string) => void;
}) {
  return <Field label={`${label} (AAAA-MM-DD HH:MM)`} value={value.replace('T', ' ')}
    onChangeText={(t) => onChange(t.replace(' ', 'T'))} maxLength={16} />;
}
