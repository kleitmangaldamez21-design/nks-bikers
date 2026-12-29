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
      style={({ pressed }) => [s.button, s[variant], pressed && { opacity: 0.7 }, off && { opacity: 0.4 }]}>
      {loading ? <ActivityIndicator color={variant === 'primary' ? colors.inkText : colors.text} /> : (
        <Text style={[s.buttonText, variant === 'primary' && { color: colors.inkText }, variant === 'danger' && { color: colors.danger }]}>{title}</Text>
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
  content: { padding: 20, gap: space.m },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  card: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 20, padding: space.m, gap: space.s },
  input: { color: colors.text, backgroundColor: colors.soft, borderRadius: 14, paddingHorizontal: space.m, paddingVertical: 14, fontSize: 16 },
  button: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: colors.ink },
  ghost: { backgroundColor: colors.soft },
  danger: { backgroundColor: colors.dangerSoft },
  buttonText: { color: colors.text, fontWeight: '600', fontSize: 15 },
});
