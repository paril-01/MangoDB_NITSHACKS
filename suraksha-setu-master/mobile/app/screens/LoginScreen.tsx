import React, { useState } from 'react';
import { View, Text, TextInput, Button, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import HeaderImage from '../components/HeaderImage';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const onLogin = async () => {
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data.ok) {
        await auth.setToken(res.data.token);
        navigation.replace('IncidentCreate');
      } else if (res.data.error === 'email_unconfirmed') {
        Alert.alert('Please confirm your email');
        navigation.navigate('Confirm', { email });
      } else {
        Alert.alert('Login failed', res.data.error || '');
      }
    } catch (e: any) {
      Alert.alert('Login error', e?.message || '');
    }
  };

  const onRegister = async () => {
    try {
      const res = await api.post('/auth/register', { email, password });
      if (res.data.ok) {
        Alert.alert('Registered. Check code/token.');
        navigation.navigate('Confirm', { email });
      } else {
        Alert.alert('Register error', res.data.error || '');
      }
    } catch (e: any) {
      Alert.alert('Register error', e?.message || '');
    }
  };

  return (
    <View style={{ padding: 16, gap: 12 }}>
      <HeaderImage />
      <Text>Email</Text>
      <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={{ borderWidth: 1, padding: 8 }} />
      <Text>Password</Text>
      <TextInput value={password} onChangeText={setPassword} secureTextEntry style={{ borderWidth: 1, padding: 8 }} />
      <Button title="Login" onPress={onLogin} />
      <Button title="Register" onPress={onRegister} />
    </View>
  );
}
