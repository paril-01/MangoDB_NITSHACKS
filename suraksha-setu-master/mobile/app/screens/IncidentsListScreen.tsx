import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, Button, Alert } from 'react-native';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';

type Item = { id: string; type?: string; description?: string; lat?: number; lng?: number; createdAt?: string };

export default function IncidentsListScreen({ navigation }: any) {
  const { role } = useAuth();
  const [items, setItems] = useState<Item[]>([]);

  const load = async () => {
    try {
      const path = role === 'officer' || role === 'admin' ? '/incidents' : '/incidents/mine';
      const res = await api.get(path);
      if (res.data.ok) setItems(res.data.items || []);
    } catch (e: any) {
      Alert.alert('Error', e?.message || '');
    }
  };

  useEffect(() => { load(); }, [role]);

  return (
    <View style={{ flex: 1 }}>
      <Button title="Map" onPress={() => navigation.navigate('IncidentsMap', { items })} />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <View style={{ padding: 12, borderBottomWidth: 1 }}>
            <Text style={{ fontWeight: '600' }}>{item.type || 'incident'}</Text>
            <Text>{item.description}</Text>
            <Text>{item.createdAt}</Text>
          </View>
        )}
      />
    </View>
  );
}
