import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, Notice, s } from '../components/ui';
import { supabase } from '../lib/supabase';

export default function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    setBusy(true); setError('');
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError('No se pudo cambiar. Usa una contraseña distinta o pide un correo nuevo.');
    onDone();
  }

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Nueva contraseña</Text>
        <Field label="Contraseña nueva" value={password} onChangeText={setPassword} secureTextEntry />
        <Notice text={error} />
        <Button title="Guardar contraseña" onPress={save} loading={busy} />
        <Button variant="ghost" title="Cancelar" onPress={onDone} />
      </ScrollView>
    </SafeAreaView>
  );
}
