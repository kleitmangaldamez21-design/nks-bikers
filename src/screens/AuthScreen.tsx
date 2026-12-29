import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, Notice, s } from '../components/ui';
import { openPrivacy, webUrl } from '../lib/links';
import { supabase } from '../lib/supabase';

export default function AuthScreen() {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(''); setInfo('');
    if (register && !name.trim()) return setError('Escribe tu nombre o apodo.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe un correo válido.');
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    setBusy(true);
    const credentials = { email: email.trim(), password };
    const { data, error: err } = register
      ? await supabase.auth.signUp({ ...credentials, options: {
          data: { display_name: name.trim() },
          emailRedirectTo: webUrl(),
        } })
      : await supabase.auth.signInWithPassword(credentials);
    setBusy(false);
    if (err) return setError(register ? 'No se pudo crear la cuenta. Intenta de nuevo.' : 'No se pudo iniciar sesión. Revisa tus datos y tu conexión.');
    if (register && !data.session) {
      setInfo('Te enviamos un correo. Confírmalo y luego inicia sesión.');
      setRegister(false);
    }
  }

  async function recover() {
    setError(''); setInfo('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe tu correo y vuelve a tocar la opción.');
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: webUrl() });
    if (err) setError('No se pudo enviar el correo. Espera un momento e intenta de nuevo.');
    else setInfo('Si el correo tiene una cuenta, recibirás un enlace para cambiar la contraseña.');
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center' }]} keyboardShouldPersistTaps="handled">
          <Image source={require('../../assets/logo.png')} style={{ width: 140, height: 140, alignSelf: 'center' }} accessibilityLabel="Logo: fénix en llamas" />
          <Text style={[s.title, { textAlign: 'center', fontSize: 30 }]}>Nk&apos;s Bikers</Text>
          {register && <Field label="Nombre o apodo" value={name} onChangeText={setName} maxLength={60} />}
          <Field label="Correo" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry />
          <Notice text={error} />
          <Notice text={info} tone="success" />
          <Button title={register ? 'Crear cuenta' : 'Entrar'} onPress={submit} loading={busy} />
          <Button variant="ghost" title={register ? 'Ya tengo cuenta' : 'Crear cuenta nueva'} onPress={() => { setRegister(!register); setError(''); }} />
          {!register && Platform.OS === 'web' && <Text accessibilityRole="button" style={[s.muted, { textAlign: 'center', paddingVertical: 8 }]} onPress={recover}>Olvidé mi contraseña</Text>}
          {Platform.OS === 'web' && <Text style={[s.muted, { textAlign: 'center' }]} onPress={openPrivacy}>Política de privacidad</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
