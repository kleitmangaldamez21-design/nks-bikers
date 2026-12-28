import { Camera, GeoJSONSource, Layer, Map, Marker, UserLocation } from '@maplibre/maplibre-react-native';
import { StyleSheet, View } from 'react-native';
import { bounds } from '../lib/geo';
import { MapPin, POI_COLOR } from '../lib/poi';
import { LngLat } from '../services/routes';
import { colors } from '../theme';

const STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';
const SAN_SALVADOR: LngLat = [-89.2182, 13.6929];

export default function BikeMap({ line = [], markers = [], follow = false, showUser = false, onLongPress, guide = [], pois = [], center, fitGuide = true }: {
  line?: LngLat[]; markers?: LngLat[]; follow?: boolean; showUser?: boolean;
  onLongPress?: (point: LngLat) => void;
  guide?: LngLat[]; pois?: MapPin[]; center?: LngLat; fitGuide?: boolean;
}) {
  const fit = !follow && line.length > 1;
  return (
    <Map style={{ flex: 1 }} mapStyle={STYLE_URL}
      onLongPress={(e) => onLongPress?.(e.nativeEvent.lngLat as LngLat)}>
      <Camera
        initialViewState={{ center: SAN_SALVADOR, zoom: 11 }}
        center={center}
        trackUserLocation={follow ? 'default' : undefined}
        zoom={follow ? 15 : undefined}
        bounds={fit ? bounds(line) : undefined}
        padding={fit ? { top: 40, bottom: 40, left: 40, right: 40 } : undefined}
      />
      {guide.length > 1 && (
        <GeoJSONSource id="guide" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: guide } }}>
          <Layer id="guide-layer" type="line" paint={{ 'line-color': '#2E9BFF', 'line-width': 7, 'line-opacity': 0.7 }} />
        </GeoJSONSource>
      )}
      {pois.map((p) => (
        <Marker key={p.id} lngLat={p.lngLat}>
          <View style={[st.dot, { backgroundColor: p.color ?? POI_COLOR[p.kind!] }]} />
        </Marker>
      ))}
      {line.length > 1 && (
        <GeoJSONSource id="line" data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }}>
          <Layer id="line-layer" type="line" paint={{ 'line-color': colors.primary, 'line-width': 5 }} />
        </GeoJSONSource>
      )}
      {markers.map((m, i) => (
        <Marker key={`${i}-${m[0]}-${m[1]}`} lngLat={m}>
          <View style={st.dot} />
        </Marker>
      ))}
      {showUser && <UserLocation />}
    </Map>
  );
}

const st = StyleSheet.create({
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary, borderWidth: 3, borderColor: '#fff' },
});
