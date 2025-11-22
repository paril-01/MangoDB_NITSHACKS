import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import LoginScreen from './screens/LoginScreen';
import ConfirmScreen from './screens/ConfirmScreen';
import IncidentCreateScreen from './screens/IncidentCreateScreen';
import IncidentsListScreen from './screens/IncidentsListScreen';
import IncidentsMapScreen from './screens/IncidentsMapScreen';
import { listenSocket } from './utils/socket';
import { AuthProvider } from './context/AuthContext';

export type RootStackParamList = {
  Login: undefined;
  Confirm: { email: string } | undefined;
  IncidentCreate: undefined;
  IncidentsList: undefined;
  IncidentsMap: { items: any[] } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  useEffect(() => {
    const off = listenSocket('incident.created', (payload: any) => {
      // eslint-disable-next-line no-console
      console.log('Realtime incident.created', payload);
    });
    return () => { try { off(); } catch {} };
  }, []);

  return (
    <AuthProvider>
      <NavigationContainer>
        <StatusBar barStyle="dark-content" />
        <Stack.Navigator initialRouteName="Login">
          <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Login' }} />
          <Stack.Screen name="Confirm" component={ConfirmScreen} options={{ title: 'Confirm Email' }} />
          <Stack.Screen name="IncidentCreate" component={IncidentCreateScreen} options={{ title: 'Report Incident' }} />
          <Stack.Screen name="IncidentsList" component={IncidentsListScreen} options={{ title: 'Incidents' }} />
          <Stack.Screen name="IncidentsMap" component={IncidentsMapScreen} options={{ title: 'Map' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </AuthProvider>
  );
}
