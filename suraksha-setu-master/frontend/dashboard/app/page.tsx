import { IncidentsClient } from './incidents-client';
import ClientUI from './ui-client';
import MapClient from './map-client';

export default function Page() {
  return (
    <main>
      <h1>SurakshaSetu Dashboard</h1>
      <p>Real-time heatmap and alerts will appear here.</p>
      <ClientUI />
      <MapClient />
      <IncidentsClient />
    </main>
  );
}
