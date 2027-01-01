// Lo que ve la familia al abrir el enlace: sin cuenta y solo mientras esté vigente.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import BikeMap from '../components/BikeMap';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { mapLink, openExternal, webUrl } from '../lib/links';
import { FamilyView, viewLink } from '../services/family';
import { colors } from '../theme';

const since = (seconds: number) => (seconds < 60 ? 'hace menos de un minuto' : seconds < 3600 ? `hace ${Math.floor(seconds / 60)} min` : `hace ${Math.floor(seconds / 3600)} h`);

export default function FamilyViewScreen({ token }: { token: string }) {
  const [view, setView] = useState<FamilyView | null>();
  const [error, setError] = useState('');

  useEffect(() => {
    const load = () => viewLink(token).then((v) => { setView(v); setError(''); }).catch((e) => setError(errorText(e)));
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [token]);

  const at = view?.lat != null && view.lon != null ? { lat: view.lat, lon: view.lon } : null;
  const who = view?.name || 'Motociclista';
  const lost = view?.status === 'active' && (view.age_s ?? 0) > 120;

  return (
    <View style={s.screen}>
      {at && (
        <View style={{ height: '55%' }}>
          <BikeMap center={[at.lon, at.lat]}
            pois={[{ id: 'rider', name: who, lngLat: [at.lon, at.lat], color: view!.sos ? colors.danger : colors.primary }]} />
        </View>
      )}
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.muted}>Nk's Bikers · seguimiento compartido</Text>
        <Notice text={error} />
        {view === undefined && !error && <Text style={s.muted}>Cargando…</Text>}
        {view === null && <Text style={s.title}>Este enlace ya no está disponible.</Text>}
        {view?.status === 'arrived' && <Text style={s.title}>✅ {who} llegó bien.</Text>}
        {view?.status === 'ended' && <Text style={s.title}>{who} dejó de compartir su ubicación.</Text>}
        {view?.status === 'active' && (
          <>
            <Text style={s.title}>{view.sos ? `🔴 ${who} pidió ayuda` : `${who} en camino`}</Text>
            {view.sos && <Text style={s.text}>Intenta comunicarte. Si no responde, llama a los servicios de emergencia.</Text>}
            <Card>
              <Text style={s.text}>
                {at ? `Última ubicación ${since(view.age_s ?? 0)}` : 'Aún no ha enviado su ubicación.'}
                {at && !lost && view.speed_kmh != null ? ` · ${Math.round(view.speed_kmh)} km/h` : ''}
                {view.battery != null ? ` · batería ${view.battery}%` : ''}
              </Text>
              {lost && <Text style={s.muted}>Sin ubicación reciente. Puede ser falta de señal o la pantalla apagada.</Text>}
              {at && <Button title="Abrir en mapas" onPress={() => openExternal(mapLink(at.lat, at.lon))} />}
            </Card>
          </>
        )}
        <Button title="Abrir Nk's Bikers" variant="ghost" onPress={() => { window.location.href = webUrl()!; window.location.reload(); }} />
      </ScrollView>
    </View>
  );
}
