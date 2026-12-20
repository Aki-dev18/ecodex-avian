import BirdUpload from './components/BirdUpload';
import MapView from './components/MapView';

export default function App() {
  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '2rem' }}>
      <h1 style={{ margin: 0, color: '#1e293b' }}>EcoDex: Avian</h1>
      <p style={{ color: '#64748b' }}>Upload a bird photo or tap the compass in the bottom-right corner.</p>

      <BirdUpload />
      <MapView />
    </main>
  );
}