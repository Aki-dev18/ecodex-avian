//import mapview component
import MapView from './components/MapView';

//render main app layout with map view
function App() {
  return (
    //set full-height container with light background and padding
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '2rem' }}>
      {/*display app title and prompt instruction*/}
      <h1 style={{ margin: 0, color: '#1e293b' }}>EcoDex: Avian</h1>
      <p style={{ color: '#64748b' }}>Tap the compass in the bottom-right corner.</p>

      {/*render independent map module*/}
      <MapView />
    </div>
  );
}

//export app component as default
export default App;