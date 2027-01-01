import { Text, View } from 'react-native';
import { isDark } from '../lib/themeMode';
import { colors } from '../theme';
import { s } from './ui';

/** Selector de fecha del navegador. Entrega AAAA-MM-DD. */
export default function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.muted}>{label}</Text>
      <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        style={{
          color: colors.text, background: colors.soft, border: 'none', borderRadius: 14, padding: 14,
          fontSize: 16, fontFamily: 'system-ui, sans-serif', colorScheme: isDark ? 'dark' : 'light',
          width: '100%', boxSizing: 'border-box', minHeight: 50,
        }} />
    </View>
  );
}
