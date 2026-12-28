import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { s } from '../components/ui';
import { isConfigured, openedFromRecovery, supabase } from '../lib/supabase';
import AuthScreen from '../screens/AuthScreen';
import ChecklistScreen from '../screens/ChecklistScreen';
import GarageScreen from '../screens/GarageScreen';
import HistoryScreen from '../screens/HistoryScreen';
import LiveScreen from '../screens/LiveScreen';
import NewPasswordScreen from '../screens/NewPasswordScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RideDetailScreen from '../screens/RideDetailScreen';
import RideScreen from '../screens/RideScreen';
import RoutesScreen from '../screens/RoutesScreen';
import { colors } from '../theme';
import { UserIdContext } from './session';

export type RootStack = { Inicio: undefined; Recorrido: { id: string }; 'Mi garaje': undefined };

const LAST_USER = 'auth:last-user';
const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.primary, background: colors.bg, card: colors.card, border: colors.border, text: colors.text } };

const icon = (symbol: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 20 }}>{symbol}</Text>;

function Tabs() {
  return (
    <Tab.Navigator screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <Tab.Screen name="Rodar" component={RideScreen} options={{ tabBarIcon: icon('◉') }} />
      <Tab.Screen name="En vivo" component={LiveScreen} options={{ tabBarIcon: icon('◎') }} />
      <Tab.Screen name="Rutas" component={RoutesScreen} options={{ tabBarIcon: icon('⌖') }} />
      <Tab.Screen name="Checklist" component={ChecklistScreen} options={{ tabBarIcon: icon('☑') }} />
      <Tab.Screen name="Historial" component={HistoryScreen} options={{ tabBarIcon: icon('≡') }} />
      <Tab.Screen name="Perfil" component={ProfileScreen} options={{ tabBarIcon: icon('☻') }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const [userId, setUserId] = useState<string | null>();

  const [recovering, setRecovering] = useState(openedFromRecovery);

  // Sin señal el token puede no renovarse: se conserva la sesión hasta un cierre explícito.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Fuera del callback para no bloquear el cliente de autenticación.
      setTimeout(async () => {
        if (session) {
          await AsyncStorage.setItem(LAST_USER, session.user.id);
          setUserId(session.user.id);
        } else if (event === 'SIGNED_OUT') {
          await AsyncStorage.removeItem(LAST_USER);
          setUserId(null);
        } else if (event === 'INITIAL_SESSION') {
          setUserId(await AsyncStorage.getItem(LAST_USER));
        }
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!isConfigured) {
    return <View style={[s.screen, s.content, { justifyContent: 'center' }]}><Text style={s.title}>Falta configurar Supabase</Text><Text style={s.text}>Completa el archivo .env (ver README) y reinicia la app.</Text></View>;
  }
  if (userId === undefined) return <View style={[s.screen, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;
  if (!userId) return <AuthScreen />;
  if (recovering) return <NewPasswordScreen onDone={() => setRecovering(false)} />;

  return (
    <UserIdContext.Provider value={userId}>
      <NavigationContainer theme={theme}>
        <Stack.Navigator>
          <Stack.Screen name="Inicio" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Mi garaje" component={GarageScreen} />
          <Stack.Screen name="Recorrido" component={RideDetailScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </UserIdContext.Provider>
  );
}
