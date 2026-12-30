// Piezas gráficas de la pantalla de inicio. Cada valor lleva su etiqueta: no depende solo del color.
import { ComponentProps } from 'react';
import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { colors } from '../theme';
import { s } from './ui';

export type Icon = ComponentProps<typeof Feather>['name'];

export const Heading = ({ icon, title }: { icon: Icon; title: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={18} color={colors.primary} />
    </View>
    <Text style={[s.text, { fontWeight: '700', fontSize: 17 }]}>{title}</Text>
  </View>
);

export const Tile = ({ icon, value, label }: { icon: Icon; value: string; label: string }) => (
  <View style={{ flex: 1, backgroundColor: colors.soft, borderRadius: 16, padding: 12, gap: 4 }}>
    <Feather name={icon} size={18} color={colors.primary} />
    <Text style={[s.text, { fontWeight: '700', fontSize: 18 }]}>{value}</Text>
    <Text style={[s.muted, { fontSize: 12 }]}>{label}</Text>
  </View>
);

/** Barra horizontal con etiqueta y valor. */
export const Meter = ({ label, value, part, color = colors.primary }: {
  label: string; value: string; part: number; color?: string;
}) => (
  <View style={{ gap: 4 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={s.muted}>{label}</Text>
      <Text style={[s.text, { fontSize: 14, fontWeight: '600' }]}>{value}</Text>
    </View>
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.soft }}>
      <View style={{ height: 8, borderRadius: 4, width: `${Math.min(1, Math.max(0, part)) * 100}%`, backgroundColor: color }} />
    </View>
  </View>
);

export type Segment = { label: string; value: number; text: string; color: string; icon: Icon };

/** Barra partida en proporciones, con su leyenda. */
export const Split = ({ segments }: { segments: Segment[] }) => (
  <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', height: 14, gap: 2, borderRadius: 7, overflow: 'hidden', backgroundColor: segments.some((x) => x.value) ? 'transparent' : colors.soft }}>
      {segments.filter((x) => x.value > 0).map((x) => <View key={x.label} style={{ flex: x.value, backgroundColor: x.color }} />)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 14 }}>
      {segments.map((x) => (
        <View key={x.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Feather name={x.icon} size={14} color={x.color === colors.border ? colors.muted : x.color} />
          <Text style={s.muted}><Text style={{ color: colors.text, fontWeight: '700' }}>{x.text}</Text> {x.label}</Text>
        </View>
      ))}
    </View>
  </View>
);

/** Columnas por día; al tocar una se ve su valor. */
export const Columns = ({ data, selected, onSelect }: {
  data: { label: string; value: number; text: string; full: string }[]; selected: number; onSelect: (i: number) => void;
}) => {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 130, gap: 6 }}>
      {data.map((d, i) => (
        <Pressable key={d.full} accessibilityRole="button" accessibilityLabel={`${d.full}: ${d.text}`} onPress={() => onSelect(i)}
          style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
          <Text style={[s.muted, { fontSize: 11 }, i === selected && { color: colors.text, fontWeight: '700' }]}>{i === selected || d.value === max ? d.text : ''}</Text>
          <View style={{ width: '70%', height: Math.max(3, (d.value / max) * 88), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: d.value ? colors.primary : colors.border, opacity: i === selected ? 1 : 0.55 }} />
          <Text style={[s.muted, { fontSize: 11 }]}>{d.label}</Text>
        </Pressable>
      ))}
    </View>
  );
};
