import MapView from './components/MapView';

function App() {
  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '2rem' }}>
      <h1 style={{ margin: 0, color: '#1e293b' }}>EcoDex: Avian</h1>
      <p style={{ color: '#64748b' }}>Tap the compass in the bottom-right corner.</p>

      {/* Your independent Map module */}
      <MapView />
    </div>
  );
}

export default App;