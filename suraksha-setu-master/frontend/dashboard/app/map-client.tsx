"use client";
import { useEffect, useMemo, useState } from 'react';
import styles from './map-client.module.css';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:3000/api/v1';

export default function MapClient() {
  const [bbox, setBbox] = useState<[number, number, number, number]>([77.5, 12.8, 77.7, 13.0]);
  const [hotspots, setHotspots] = useState<Array<{lat:number;lng:number;count:number}>>([]);
  const [safespots, setSafespots] = useState<Array<{lat:number;lng:number;nearest:number;count:number}>>([]);

  const bboxStr = useMemo(() => bbox.join(','), [bbox]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const hs = await fetch(`${API_BASE}/geo/hotspots?delta=0.02&bbox=${bboxStr}&limit=200`).then(r=>r.json());
      const ss = await fetch(`${API_BASE}/geo/safe-spots?delta=0.02&bbox=${bboxStr}&limit=50`).then(r=>r.json());
      if (!cancelled) {
        if (hs.ok) setHotspots(hs.items);
        if (ss.ok) setSafespots(ss.items);
      }
    }
    load();
    const id = setInterval(load, 15000);
    return () => { cancelled = true; clearInterval(id); };
  }, [bboxStr]);

  return (
    <section>
      <h2>Map Overlays</h2>
      <p>Viewport bbox: {bboxStr}</p>
      <div className={styles.row}>
        <div>
          <h3>Hotspots ({hotspots.length})</h3>
          <ul>
            {hotspots.slice(0,10).map((h,i)=> (
              <li key={i}>{h.lat.toFixed(4)}, {h.lng.toFixed(4)} — {h.count}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Safe Spots ({safespots.length})</h3>
          <ul>
            {safespots.slice(0,10).map((s,i)=> (
              <li key={i}>{s.lat.toFixed(4)}, {s.lng.toFixed(4)} — nearest {Math.round(s.nearest)}m, cnt {s.count}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
