"use client";
import { useEffect, useMemo, useState } from 'react';
import io from 'socket.io-client';

export function IncidentsClient() {
  const [items, setItems] = useState<any[]>([]);
  const socket = useMemo(() => io('http://localhost:3000'), []);

  useEffect(() => {
    socket.on('incident.created', (inc: any) => {
      setItems((prev) => [inc, ...prev].slice(0, 100));
    });
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return (
    <section>
      <h2>Live Incidents</h2>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <strong>{it.type || 'unknown'}</strong> — {it.description || ''} {it.lat && it.lng ? `@ ${it.lat}, ${it.lng}` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
