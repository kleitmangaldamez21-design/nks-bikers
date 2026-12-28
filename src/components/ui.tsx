import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { colors, space } from '../theme';

export function Button({ title, onPress, variant = 'primary', loading, disabled }: {
  title: string; onPress: () => void; variant?: 'primary' | 'ghost' | 'danger';
  loading?: boolean; disabled?: boolean;
}) {
  const off = loading || disabled;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.button, s[variant], (pressed || off) && { opacity: 0.6 }]}>
      {loading ? <ActivityIndicator color={colors.text} /> : (
        <Text style={[s.buttonText, variant === 'primary' && { color: colors.primaryText }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.muted}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={s.input} {...props} />
    </View>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[s.card, style]}>{children}</View>
);

export const Notice = ({ text, tone = 'danger' }: { text: string; tone?: 'danger' | 'success' | 'muted' }) =>
  text ? <Text accessibilityLiveRegion="polite" style={{ color: colors[tone] }}>{text}</Text> : null;

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.m, gap: space.m },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  card: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: space.m, gap: space.s },
  input: { color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16 },
  button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m },
  primary: { backgroundColor: colors.primary },
  ghost: { borderWidth: 1, borderColor: colors.border },
  danger: { borderWidth: 1, borderColor: colors.danger },
  buttonText: { color: colors.text, fontWeight: '700', fontSize: 16 },
});
