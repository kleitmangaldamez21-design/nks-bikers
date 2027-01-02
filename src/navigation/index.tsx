import { ComponentProps, useEffect, useState } from 'react';
import Feather from '@expo/vector-icons/Feather';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNavigationContainerRef, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { s } from '../components/ui';
import { isConfigured, openedFromRecovery, supabase } from '../lib/supabase';
import { isDark } from '../lib/themeMode';
import { takePendingClub, takePendingEvent } from '../lib/pendingEvent';
import AuthScreen from '../screens/AuthScreen';
import ChecklistScreen from '../screens/ChecklistScreen';
import EventScreen from '../screens/EventScreen';
import EventsScreen from '../screens/EventsScreen';
import NewEventScreen from '../screens/NewEventScreen';
import HomeScreen from '../screens/HomeScreen';
import PassportScreen from '../screens/PassportScreen';
import TourScreen from '../screens/TourScreen';
import TourRouteScreen from '../screens/TourRouteScreen';
import AchievementsScreen from '../screens/AchievementsScreen';
import GroupRideScreen from '../screens/GroupRideScreen';
import FamilyViewScreen from '../screens/FamilyViewScreen';
import SafetyScreen from '../screens/SafetyScreen';
import { resumeLink, stopLinkLoop } from '../services/family';
import { tokenFromHash } from '../lib/family';
import ReplayScreen from '../screens/ReplayScreen';
import RideReportScreen from '../screens/RideReportScreen';
import { resumeGroupRide, stopLoop } from '../services/groupRide';
import GarageScreen from '../screens/GarageScreen';
import TripsScreen from '../screens/TripsScreen';
import TripScreen from '../screens/TripScreen';
import HistoryScreen from '../screens/HistoryScreen';
import LiveScreen from '../screens/LiveScreen';
import NewPasswordScreen from '../screens/NewPasswordScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RideDetailScreen from '../screens/RideDetailScreen';
import RideScreen from '../screens/RideScreen';
import RoutesScreen from '../screens/RoutesScreen';
import CommunityScreen from '../screens/CommunityScreen';
import SharedRouteScreen from '../screens/SharedRouteScreen';
import { colors } from '../theme';
import { UserIdContext } from './session';

export type RootStack = {
  Principal: { screen: string; params?: { invited: boolean } } | undefined; Checklist: undefined; Recorrido: { id: string }; 'Mi garaje': undefined;
  Perfil: undefined; 'Nueva salida': { id?: string } | undefined; Salida: { id: string }; Rodada: { id: string }; 'Informe rodada': { id: string }; 'Repetición': { id: string }; Seguridad: { event?: string } | undefined; Retos: undefined; Pasaporte: undefined; Misiones: undefined; 'Misión': { id: string };
  Comunidad: undefined; 'Ruta compartida': { id: string }; Viajes: undefined; Viaje: { id: string };
};

const navigation = createNavigationContainerRef<RootStack>();

// Enlace para la familia: se ve sin cuenta.
const followToken = Platform.OS === 'web' ? tokenFromHash(window.location.hash) : null;

const LAST_USER = 'auth:last-user';
const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator();
const theme = { ...DefaultTheme, dark: isDark, colors: { ...DefaultTheme.colors, primary: colors.ink, background: colors.bg, card: colors.bg, border: colors.border, text: colors.text } };

const icon = (name: ComponentProps<typeof Feather>['name']) =>
  ({ color }: { color: string }) => <Feather name={name} color={color} size={21} />;

function Tabs() {
  return (
    <Tab.Navigator screenOptions={({ navigation: tabs }) => ({
      headerRight: () => (
        <Pressable accessibilityRole="button" accessibilityLabel="Perfil" hitSlop={8} style={{ paddingHorizontal: 20 }}
          onPress={() => tabs.navigate('Perfil')}>
          <Feather name="user" color={colors.text} size={22} />
        </Pressable>
      ),
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 64, paddingTop: 6 },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
      headerStyle: { backgroundColor: colors.bg },
      headerShadowVisible: false,
      headerTitleStyle: { fontSize: 18, fontWeight: '700' },
    })}>
      <Tab.Screen name="Inicio" component={HomeScreen} options={{ tabBarIcon: icon('home') }} />
      <Tab.Screen name="Rodar" component={RideScreen} options={{ tabBarIcon: icon('navigation') }} />
      <Tab.Screen name="En vivo" component={LiveScreen} options={{ tabBarIcon: icon('radio') }} />
      <Tab.Screen name="Salidas" component={EventsScreen} options={{ tabBarIcon: icon('calendar') }} />
      <Tab.Screen name="Rutas" component={RoutesScreen} options={{ tabBarIcon: icon('map') }} />
      <Tab.Screen name="Historial" component={HistoryScreen} options={{ tabBarIcon: icon('clock') }} />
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
          stopLoop();
          stopLinkLoop();
          await AsyncStorage.removeItem(LAST_USER);
          setUserId(null);
        } else if (event === 'INITIAL_SESSION') {
          setUserId(await AsyncStorage.getItem(LAST_USER));
        }
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Si la app se cerró en modo rodada, se vuelve a compartir al abrirla.
  useEffect(() => {
    if (!userId || followToken) return;
    resumeGroupRide(userId).catch(() => {});
    resumeLink(userId).catch(() => {});
  }, [userId]);

  if (!isConfigured) {
    return <View style={[s.screen, s.content, { justifyContent: 'center' }]}><Text style={s.title}>Falta configurar Supabase</Text><Text style={s.text}>Completa el archivo .env (ver README) y reinicia la app.</Text></View>;
  }
  if (followToken) return <FamilyViewScreen token={followToken} />;
  if (userId === undefined) return <View style={[s.screen, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;
  if (!userId) return <AuthScreen />;
  if (recovering) return <NewPasswordScreen onDone={() => setRecovering(false)} />;

  return (
    <UserIdContext.Provider value={userId}>
      <NavigationContainer ref={navigation} theme={theme} onReady={() => {
        const id = takePendingEvent(); // se abrió desde un enlace de invitación
        if (takePendingClub()) navigation.navigate('Principal', { screen: 'En vivo', params: { invited: true } });
        if (id) navigation.navigate('Salida', { id });
      }}>
        <Stack.Navigator screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="Principal" component={Tabs} options={{ headerShown: false, title: 'Inicio' }} />
          <Stack.Screen name="Checklist" component={ChecklistScreen} />
          <Stack.Screen name="Perfil" component={ProfileScreen} />
          <Stack.Screen name="Mi garaje" component={GarageScreen} />
          <Stack.Screen name="Viajes" component={TripsScreen} options={{ title: 'Viajes y gastos' }} />
          <Stack.Screen name="Viaje" component={TripScreen} />
          <Stack.Screen name="Salida" component={EventScreen} />
          <Stack.Screen name="Rodada" component={GroupRideScreen} options={{ title: 'Modo rodada' }} />
          <Stack.Screen name="Informe rodada" component={RideReportScreen} options={{ title: 'Informe de participación' }} />
          <Stack.Screen name="Seguridad" component={SafetyScreen} options={{ title: 'Seguridad y familia' }} />
          <Stack.Screen name="Repetición" component={ReplayScreen} options={{ title: 'Repetición de la rodada' }} />
          <Stack.Screen name="Retos" component={AchievementsScreen} options={{ title: 'Retos y logros' }} />
          <Stack.Screen name="Pasaporte" component={PassportScreen} options={{ title: 'Pasaporte motociclista' }} />
          <Stack.Screen name="Misiones" component={TourScreen} options={{ title: 'Pasaporte de Rutas' }} />
          <Stack.Screen name="Misión" component={TourRouteScreen} options={{ title: 'Ruta' }} />
          <Stack.Screen name="Comunidad" component={CommunityScreen} />
          <Stack.Screen name="Ruta compartida" component={SharedRouteScreen} />
          <Stack.Screen name="Nueva salida" component={NewEventScreen} />
          <Stack.Screen name="Recorrido" component={RideDetailScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </UserIdContext.Provider>
  );
}
