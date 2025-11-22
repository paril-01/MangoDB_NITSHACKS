import React, { useState } from 'react';
import { View, Text, TextInput, Button, Alert, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../utils/api';
import HeaderImage from '../components/HeaderImage';

export default function IncidentCreateScreen({ navigation }: any) {
  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);

  const pickImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images });
    if (!res.canceled) setImage(res.assets[0]);
  };

  const doUpload = async () => {
    if (!image) return null;
    setUploading(true);
    try {
      const filename = image.fileName || 'photo.jpg';
      const presign = await api.post('/media/presign', { filename, contentType: image.mimeType || 'image/jpeg' });
      const putUrl = presign.data.putUrl;
      const resp = await fetch(image.uri);
      const blob = await resp.blob();
      try {
        await fetch(putUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': image.mimeType || 'image/jpeg' } });
        const key = presign.data.key as string;
        return key;
      } catch {
        // Fallback to proxy upload
        const form = new FormData();
        form.append('file', {
          // @ts-ignore RN blob type
          uri: image.uri,
          type: image.mimeType || 'image/jpeg',
          name: filename,
        } as any);
        const up = await fetch((api.defaults.baseURL || '') + '/media/upload', {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: form as any,
        });
        const json = await up.json();
        return json.key as string;
      }
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    try {
      let mediaUrls: string[] = [];
      if (image) {
        const key = await doUpload();
        if (key) mediaUrls = [key];
      }
      const payload: any = {
        type: type || undefined,
        description: description || undefined,
        lat: lat ? Number(lat) : undefined,
        lng: lng ? Number(lng) : undefined,
        mediaUrls,
      };
      const res = await api.post('/incidents', payload);
      if (res.data.ok) {
        Alert.alert('Incident reported');
        setType(''); setDescription(''); setLat(''); setLng(''); setImage(null);
      } else {
        Alert.alert('Error', res.data.error || '');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || '');
    }
  };

  return (
    <View style={{ padding: 16, gap: 12 }}>
      <HeaderImage />
      <Text>Type</Text>
      <TextInput value={type} onChangeText={setType} style={{ borderWidth: 1, padding: 8 }} />
      <Text>Description</Text>
      <TextInput value={description} onChangeText={setDescription} style={{ borderWidth: 1, padding: 8 }} />
      <Text>Latitude</Text>
      <TextInput value={lat} onChangeText={setLat} keyboardType="decimal-pad" style={{ borderWidth: 1, padding: 8 }} />
      <Text>Longitude</Text>
      <TextInput value={lng} onChangeText={setLng} keyboardType="decimal-pad" style={{ borderWidth: 1, padding: 8 }} />
      {image && (
        <View style={{ alignItems: 'center' }}>
          <Image source={{ uri: image.uri }} style={{ width: 200, height: 200 }} />
        </View>
      )}
      <Button title="Pick image" onPress={pickImage} />
      <Button title={uploading ? 'Uploading...' : 'Submit Incident'} onPress={submit} disabled={uploading} />
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
        <Button title="View Incidents" onPress={() => navigation.navigate('IncidentsList')} />
      </View>
    </View>
  );
}
