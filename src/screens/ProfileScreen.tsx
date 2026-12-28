import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../navigation';
import { Image, Platform, ScrollView } from 'react-native';
import { Button, Field, Notice, errorText, s } from '../components/ui';
import { confirm } from '../lib/confirm';
import { openPrivacy } from '../lib/links';
import { supabase } from '../lib/supabase';
import { useUserId } from '../navigation/session';
import { setSharing } from '../services/live';
import { deleteAccount } from '../services/account';
import { getActiveRide } from '../services/tracking';

export default function ProfileScreen() {
  const userId = useUserId();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [name, setName] = useState('');
  const [bike, setBike] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    supabase.from('profiles').select('display_name, bike').eq('id', userId).single().then(({ data, error: err }) => {
      if (err) return setError('No se pudo cargar tu perfil.');
      setName(data.display_name); setBike(data.bike); setLoaded(true);
    });
  }, [userId]);

  async function save() {
    setError(''); setInfo('');
    const { error: err } = await supabase.from('profiles')
      .update({ display_name: name.trim(), bike: bike.trim(), updated_at: new Date().toISOString() }).eq('id', userId);
    if (err) setError('No se pudo guardar. Revisa tu conexión.');
    else setInfo('Perfil guardado.');
  }

  async function signOut() {
    if (await getActiveRide()) return setError('Finaliza el recorrido en curso antes de cerrar sesión.');
    await setSharing(userId, false).catch(() => {});
    await supabase.auth.signOut();
  }

  const remove = () => confirm(
    'Eliminar mi cuenta',
    'Se borrarán tu perfil, checklist, rutas y recorridos. No se puede deshacer.',
    'Eliminar',
    async () => {
      if (await getActiveRide()) return setError('Finaliza el recorrido en curso primero.');
      deleteAccount(userId).catch((e) => setError(errorText(e)));
    },
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Image source={require('../../assets/logo.png')} style={{ width: 120, height: 120, alignSelf: 'center' }} accessibilityLabel="Logo de Nk's Bikers" />
      <Field label="Nombre o apodo" value={name} onChangeText={setName} maxLength={60} />
      <Field label="Tu moto (marca y modelo)" value={bike} onChangeText={setBike} maxLength={80} />
      <Notice text={error} />
      <Notice text={info} tone="success" />
      <Button title="Guardar" onPress={save} disabled={!loaded} />
      <Button title="Mi garaje" variant="ghost" onPress={() => nav.navigate('Mi garaje')} />
      <Button title="Cerrar sesión" variant="ghost" onPress={signOut} />
      {Platform.OS === 'web' && <Button title="Política de privacidad" variant="ghost" onPress={openPrivacy} />}
      <Button title="Eliminar mi cuenta" variant="danger" onPress={remove} />
    </ScrollView>
  );
}
