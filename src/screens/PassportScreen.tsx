import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Meter, Tile } from '../components/charts';
import Chips from '../components/Chips';
import PassportMap from '../components/PassportMap';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { appUrl, openExternal, whatsappLink } from '../lib/links';
import { Code, Country, firstVisits, summarize, unitKey } from '../lib/passport';
import { useUserId } from '../navigation/session';
import { loadCountries, passportVisits } from '../services/passport';
import { colors } from '../theme';

const date = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
const PLURAL: Record<string, string> = { Departamento: 'Departamentos', Provincia: 'Provincias', Municipio: 'Municipios', Distrito: 'Distritos', 'Cantón': 'Cantones' };

type Data = { countries: Country[] } & Awaited<ReturnType<typeof passportVisits>>;

export default function PassportScreen() {
  const userId = useUserId();
  const [data, setData] = useState<Data>();
  const [code, setCode] = useState<Code>('sv');
  const [open, setOpen] = useState(-1);
  const [progress, setProgress] = useState('Cargando mapas…');
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    loadCountries().then(async (countries) => {
      const result = await passportVisits(userId, countries,
        (done, total) => setProgress(`Revisando recorridos: ${done + 1} de ${total}…`));
      setData({ countries, ...result });
      setError('');
    }).catch((e) => setError(errorText(e)));
  }, [userId]));

  if (!data) {
    return <View style={[s.screen, s.content]}><Notice text={error || progress} tone={error ? 'danger' : 'muted'} /></View>;
  }

  const visits = firstVisits(data.visits);
  const country = data.countries.find((c) => c.code === code)!;
  const sum = summarize(country, visits);
  const visited = new Set(country.units.map((_, i) => i).filter((i) => visits.has(unitKey(code, i))));
  const [top, ...rest] = country.levels;
  const unitName = rest[rest.length - 1];

  const share = () => openExternal(whatsappLink(
    `Mi pasaporte motociclista 🏍️ ${country.name}: ${sum.done} de ${sum.total} ${PLURAL[unitName].toLowerCase()} `
    + `en ${sum.departmentsDone} ${PLURAL[top].toLowerCase()}.\n${appUrl()}`,
  ));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {(data.offline || data.failed > 0) && (
        <Notice tone="muted" text="Sin conexión con parte de tu historial: el pasaporte puede estar incompleto." />
      )}
      <Chips options={data.countries.map((c) => [c.code, c.name] as [Code, string])} value={code}
        onChange={(v) => { setCode(v); setOpen(-1); }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile icon="map" label={PLURAL[top]} value={`${sum.departmentsDone}/${country.departments.length}`} />
        {country.groups.length > 0 && <Tile icon="layers" label="Municipios" value={`${sum.groupsDone}/${country.groups.length}`} />}
        <Tile icon="check-circle" label={PLURAL[unitName]} value={`${sum.done}/${sum.total}`} />
      </View>
      <Card>
        <PassportMap country={country} visited={visited} />
        <Meter label={`Recorrido de ${country.name}`} value={`${Math.floor((sum.done / sum.total) * 100)} %`}
          part={sum.done / sum.total} color={colors.primary} />
      </Card>
      {code === 'sv' && (
        <Text style={s.muted}>Desde mayo de 2024 cada municipio agrupa varios distritos (los antiguos municipios, como Metapán).</Text>
      )}
      {data.rides === 0 && <Notice tone="muted" text="Graba tu primer recorrido en Rodar y aquí aparecerán tus sellos." />}

      {sum.departments.map((d, i) => (
        <Card key={d.name}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${d.name}: ${d.done} de ${d.total}`}
            accessibilityState={{ expanded: open === i }} onPress={() => setOpen(open === i ? -1 : i)}>
            <Meter label={`${d.done > 0 ? '🏍️ ' : ''}${d.name}  ${open === i ? '▾' : '▸'}`} value={`${d.done} de ${d.total}`}
              part={d.done / d.total} color={d.done === d.total ? colors.success : colors.primary} />
          </Pressable>
          {open === i && d.groups.map((g) => (
            <View key={g.name} style={{ gap: 4 }}>
              {!!g.name && (
                <Text style={[s.text, { fontWeight: '700', marginTop: 6 }]}>Municipio de {g.name}</Text>
              )}
              {!!g.name && <Text style={[s.muted, { fontSize: 12 }]}>Distritos:</Text>}
              {g.places.map((p) => (
                <Text key={p.name} style={p.date ? s.text : s.muted}>
                  {p.date ? `✅ ${p.name} · ${date(p.date)}` : `○ ${p.name}`}
                </Text>
              ))}
            </View>
          ))}
        </Card>
      ))}

      {sum.done > 0 && <Button title="Compartir mi pasaporte por WhatsApp" onPress={share} />}
      <Text style={s.muted}>
        Se calcula en tu dispositivo con tus recorridos grabados; si borras uno, deja de contar. Los límites son
        aproximados (unos 100 m).
        {code === 'sv' && ' El distrito de Sonzacate no tiene límite en el mapa libre: todavía no puede sellarse.'}
        {code === 'cr' && ' El cantón de Monteverde no tiene límite en el mapa libre: todavía no puede sellarse.'}
        {code === 'hn' && ' El mapa libre trae 297 de los 298 municipios.'}
      </Text>
      <Text style={[s.muted, { fontSize: 11 }]}>
        Límites: geoBoundaries (gbOpen), con datos de © colaboradores de OpenStreetMap (ODbL y CC BY-SA),
        CONRED/OCHA (CC BY 3.0 IGO) e ICF Honduras (CC BY 4.0). División de El Salvador: Decreto 762, vía dir-sv (MIT).
      </Text>
    </ScrollView>
  );
}
