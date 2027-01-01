import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, Text, View } from 'react-native';
import ContactButtons from '../components/ContactButtons';
import { Button, Card, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { Contact, INCIDENTS, IncidentKind, MAX_CONTACTS, contactLabel, familyUrl, withContact } from '../lib/family';
import { appUrl, mapLink, openExternal } from '../lib/links';
import type { RootStack } from '../navigation';
import { useUserId } from '../navigation/session';
import * as family from '../services/family';
import { getContacts, saveContacts } from '../services/sos';

const HOURS = [2, 4, 8, 12];
const when = (iso: string) => new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const Chips = <T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {options.map(([v, label]) => (
      <View key={v} style={{ flexGrow: 1 }}><Button title={label} variant={v === value ? 'primary' : 'ghost'} onPress={() => onChange(v)} /></View>
    ))}
  </View>
);

export default function SafetyScreen({ route }: NativeStackScreenProps<RootStack, 'Seguridad'>) {
  const userId = useUserId();
  const event = route.params?.event ?? null;
  const [link, setLink] = useState<family.Link | null>(null);
  const [hours, setHours] = useState(4);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [incidents, setIncidents] = useState<family.Incident[] | null>(null);
  const [kind, setKind] = useState<IncidentKind>('caida');
  const [note, setNote] = useState('');
  const [arrived, setArrived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const loadIncidents = useCallback(() => family.listIncidents().then(setIncidents).catch(() => setIncidents(null)), []);

  useFocusEffect(useCallback(() => {
    family.resumeLink(userId).catch(() => {});
    const refresh = () => family.getLink(userId).then(setLink);
    refresh();
    getContacts(userId).then(setContacts);
    loadIncidents();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [userId, loadIncidents]));

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError(''); setInfo('');
    try { await action(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }

  const share = link ? `Sigue mi rodada en vivo (hasta ${when(link.expires_at)}): ${familyUrl(appUrl(), link.token)}` : '';
  const status = family.linkStatus();

  const create = () => confirm(
    'Compartir con mi familia',
    `Cualquiera que tenga el enlace verá tu ubicación durante ${hours} horas. Envíalo solo a personas de confianza.`,
    'Crear enlace',
    () => run(async () => { setArrived(false); setLink(await family.startLink(userId, hours)); }),
  );
  const finish = (ok: boolean) => run(async () => {
    await family.endLink(userId, ok);
    setLink(null); setArrived(ok);
  });

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Notice text={error} />
      <Notice text={info} tone="success" />

      <Card>
        <Text style={s.title}>Enlace para la familia</Text>
        {link ? (
          <>
            <Text style={s.text}>Activo hasta {when(link.expires_at)}.</Text>
            <Text style={s.muted}>
              {status.problem || (status.lastSentAt ? 'Compartiendo tu ubicación.' : 'Buscando tu ubicación…')} Deja la app abierta y la pantalla encendida.
            </Text>
            <Text style={s.muted} selectable>{familyUrl(appUrl(), link.token)}</Text>
            <ContactButtons contacts={contacts} text={share} />
            <Button title="Llegué bien" disabled={busy} onPress={() => finish(true)} />
            <Button title="Dejar de compartir" variant="danger" disabled={busy} onPress={() => finish(false)} />
          </>
        ) : (
          <>
            <Text style={s.muted}>Tu familia ve dónde vas sin crear cuenta. El enlace vence solo.</Text>
            <Chips options={HOURS.map((h) => [h, `${h} h`] as [number, string])} value={hours} onChange={setHours} />
            <Button title="Crear enlace" loading={busy} onPress={create} />
          </>
        )}
        {arrived && (
          <>
            <Text style={s.text}>Avisa que llegaste bien</Text>
            <ContactButtons contacts={contacts} text="Llegué bien. (Nk's Bikers)" />
          </>
        )}
      </Card>

      <Card>
        <Text style={s.title}>Contactos de emergencia</Text>
        <Text style={s.muted}>Hasta {MAX_CONTACTS}. Se guardan solo en este dispositivo y los usa el botón SOS.</Text>
        {contacts.map((c) => (
          <View key={c.phone} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[s.text, { flex: 1 }]}>{contactLabel(c)}{c.name ? ` · +${c.phone}` : ''}</Text>
            <Button title="Quitar" variant="ghost" onPress={() => run(async () => {
              const next = contacts.filter((x) => x.phone !== c.phone);
              await saveContacts(userId, next); setContacts(next);
            })} />
          </View>
        ))}
        <Field label="Nombre del contacto" value={name} onChangeText={setName} maxLength={40} />
        <Field label="WhatsApp con código de país" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+503 7000 0000" maxLength={20} />
        <Button title="Agregar contacto" variant="ghost" disabled={busy || !phone.trim()} onPress={() => run(async () => {
          const next = withContact(contacts, name, phone);
          await saveContacts(userId, next);
          setContacts(next); setName(''); setPhone('');
        })} />
      </Card>

      {incidents && (
        <Card>
          <Text style={s.title}>Registro de incidentes</Text>
          <Text style={s.muted}>
            {event ? 'Quedará ligado a esta rodada: lo ven quien organiza y el líder.' : 'Solo tú lo ves.'} No escribas datos médicos ni de otras personas.
          </Text>
          <Chips options={Object.entries(INCIDENTS) as [IncidentKind, string][]} value={kind} onChange={setKind} />
          <Field label="Qué pasó (opcional)" value={note} onChangeText={setNote} maxLength={300} multiline />
          <Button title="Registrar con mi ubicación" variant="ghost" disabled={busy} onPress={() => run(async () => {
            await family.addIncident(kind, note, event, true);
            setNote(''); setInfo('Incidente registrado.'); await loadIncidents();
          })} />
          {incidents.map((i) => (
            <View key={i.id} style={{ gap: 4 }}>
              <Text style={s.text}>{INCIDENTS[i.kind]} · {when(i.at)}</Text>
              {!!i.note && <Text style={s.muted}>{i.note}</Text>}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {i.lat !== null && i.lon !== null && <View style={{ flex: 1 }}><Button title="Ver lugar" variant="ghost" onPress={() => openExternal(mapLink(i.lat!, i.lon!))} /></View>}
                <View style={{ flex: 1 }}>
                  <Button title="Borrar" variant="ghost" onPress={() => confirm('Borrar incidente', 'No se puede deshacer.', 'Borrar',
                    () => run(async () => { await family.deleteIncident(i.id); await loadIncidents(); }))} />
                </View>
              </View>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
