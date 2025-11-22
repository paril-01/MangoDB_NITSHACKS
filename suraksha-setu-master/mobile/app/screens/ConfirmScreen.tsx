import React, { useState } from 'react';
import { View, Text, TextInput, Button, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { api } from '../utils/api';

type Props = NativeStackScreenProps<RootStackParamList, 'Confirm'>;

export default function ConfirmScreen({ route, navigation }: Props) {
  const initialEmail = route.params?.email || '';
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');

  const onConfirmCode = async () => {
    try {
      const res = await api.post('/auth/confirm', { email, code });
      if (res.data.ok) {
        Alert.alert('Confirmed. Please login.');
        navigation.replace('Login');
      } else {
        Alert.alert('Error', res.data.error || '');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || '');
    }
  };

  const onConfirmToken = async () => {
    try {
      const res = await api.post('/auth/confirm/token', { token });
      if (res.data.ok) {
        Alert.alert('Confirmed. Please login.');
        navigation.replace('Login');
      } else {
        Alert.alert('Error', res.data.error || '');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || '');
    }
  };

  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text>Email</Text>
      <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={{ borderWidth: 1, padding: 8 }} />
      <Text>Code</Text>
      <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" style={{ borderWidth: 1, padding: 8 }} />
      <Button title="Confirm by code" onPress={onConfirmCode} />
      <Text>Or token</Text>
      <TextInput value={token} onChangeText={setToken} autoCapitalize="none" style={{ borderWidth: 1, padding: 8 }} />
      <Button title="Confirm by token" onPress={onConfirmToken} />
    </View>
  );
}
