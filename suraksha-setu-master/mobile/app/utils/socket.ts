import { io, Socket } from 'socket.io-client';
import Constants from 'expo-constants';

let socket: Socket | null = null;

function ensureSocket() {
  if (socket) return socket;
  const apiUrl = (Constants.expoConfig?.extra as any)?.apiUrl || 'http://localhost:3000/api/v1';
  // derive origin without path
  const urlObj = new URL(apiUrl, 'http://localhost');
  const origin = `${urlObj.protocol}//${urlObj.host}`;
  socket = io(origin, { transports: ['websocket'] });
  return socket;
}

export function listenSocket(event: string, cb: (p: any) => void) {
  const s = ensureSocket();
  s.on(event, cb);
  return () => s.off(event, cb);
}
