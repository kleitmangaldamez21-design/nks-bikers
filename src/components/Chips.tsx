import { Pressable, Text, View } from 'react-native';
import { colors } from '../theme';

/** Selector de una opción entre pocas. */
export default function Chips<T extends string | number>({ options, value, onChange }: {
  options: [T, string][]; value: T | null; onChange: (value: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map(([key, label]) => (
        <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: value === key }} onPress={() => onChange(key)}
          style={{ flexGrow: 1, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', backgroundColor: value === key ? colors.ink : colors.soft }}>
          <Text style={{ fontWeight: '600', color: value === key ? colors.inkText : colors.text }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
