import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import jwtDecode from 'jwt-decode';
import { setAuthToken } from '../utils/api';

type JwtPayload = { sub?: string; role?: 'citizen' | 'officer' | 'admin'; exp?: number };

type AuthState = {
  token?: string;
  role?: 'citizen' | 'officer' | 'admin';
  userId?: string;
};

type AuthContextType = AuthState & {
  setToken: (t?: string) => Promise<void>;
  clear: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  setToken: async () => {},
  clear: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({});

  useEffect(() => {
    (async () => {
      const saved = await SecureStore.getItemAsync('auth_token');
      if (saved) await applyToken(saved);
    })();
  }, []);

  const applyToken = async (token?: string) => {
    if (!token) {
      setAuthToken(undefined);
      setState({});
      await SecureStore.deleteItemAsync('auth_token');
      return;
    }
    setAuthToken(token);
    let role: any;
    let sub: any;
    try {
      const decoded = jwtDecode<JwtPayload>(token);
      role = decoded.role;
      sub = decoded.sub;
    } catch {}
    setState({ token, role, userId: sub });
    await SecureStore.setItemAsync('auth_token', token);
  };

  const value = useMemo<AuthContextType>(() => ({
    token: state.token,
    role: state.role,
    userId: state.userId,
    setToken: applyToken,
    clear: async () => applyToken(undefined),
  }), [state]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
