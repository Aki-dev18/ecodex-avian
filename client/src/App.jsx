import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import BirdUpload from './components/BirdUpload';
import MapView from './components/MapView';

function AppContent() {
  const { user, loading } = useAuth();
  const [view, setView] = useState('login');

  if (loading) {
    return (
      <div className="auth-container">
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '2rem' }}>
      <h1 style={{ margin: 0, color: '#1e293b' }}>EcoDex: Avian</h1>
      <p style={{ color: '#64748b' }}>Upload a bird photo or tap the compass in the bottom-right corner.</p>

      {user ? (
        <ProfilePage onLogout={() => setView('login')} />
      ) : view === 'register' ? (
        <RegisterPage onSwitchToLogin={() => setView('login')} onSuccess={() => {}} />
      ) : (
        <LoginPage onSwitchToRegister={() => setView('register')} onSuccess={() => {}} />
      )}

      <BirdUpload />
      <MapView />
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}