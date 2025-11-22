import React from 'react';
import MapView, { Marker } from 'react-native-maps';

export default function IncidentsMapScreen({ route }: any) {
  const items = (route.params?.items || []) as any[];
  const markers = items.filter(i => typeof i.lat === 'number' && typeof i.lng === 'number');
  const initial = markers[0] || { lat: 20.5937, lng: 78.9629 }; // India center fallback

  return (
    <MapView style={{ flex: 1 }} initialRegion={{ latitude: initial.lat, longitude: initial.lng, latitudeDelta: 5, longitudeDelta: 5 }}>
      {markers.map(m => (
        <Marker key={m.id} coordinate={{ latitude: m.lat, longitude: m.lng }} title={m.type || 'incident'} description={m.description} />
      ))}
    </MapView>
  );
}
