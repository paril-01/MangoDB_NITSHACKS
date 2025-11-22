import axios from 'axios';
import Constants from 'expo-constants';

const apiUrl = (Constants.expoConfig?.extra as any)?.apiUrl || 'http://localhost:3000/api/v1';

export const api = axios.create({ baseURL: apiUrl });

export function setAuthToken(token?: string) {
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
}
