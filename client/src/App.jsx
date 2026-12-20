import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import BirdUpload from './components/BirdUpload';
import MapView from './components/MapView';
import logoImg from './assets/logo.jpeg';
import './styles/auth.css';

function AppContent() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState('login');
  const [showProfile, setShowProfile] = useState(false);

  if (loading) {
    return (
      <div className="auth-container">
        <p>Loading...</p>
      </div>
    );
  }

  // Separate Login / Register view when logged out
  if (!user) {
    if (authView === 'register') {
      return (
        <RegisterPage
          onSwitchToLogin={() => setAuthView('login')}
          onSuccess={() => {}}
        />
      );
    }

    return (
      <LoginPage
        onSwitchToRegister={() => setAuthView('register')}
        onSuccess={() => {}}
      />
    );
  }

  // Profile screen (optional toggle from top-right button)
  if (showProfile) {
    return (
      <div className="auth-page">
        <div className="auth-center-panel profile-center-panel">
          {/* Top-right back button matching the Dummy profile button position */}
          <div className="home-topbar">
            <button
              type="button"
              onClick={() => setShowProfile(false)}
              className="home-profile-btn"
            >
              ← Back to EcoDex
            </button>
          </div>

          <ProfilePage
            onLogout={() => {
              setShowProfile(false);
              setAuthView('login');
            }}
          />
        </div>

        {/* Keep the compass button anchored in the bottom-right corner */}
        <MapView />
      </div>
    );
  }

  // Main EcoDex screen once logged in (matches LoginPage layout)
  return (
    <div className="auth-page">
      <main className="auth-center-panel home-center-panel">
        {/* Top-right user profile button */}
        <div className="home-topbar">
          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="home-profile-btn"
          >
            {user.username || user.email || 'Profile'}
          </button>
        </div>

        {/* App logo, title, and subtitle */}
        <div className="login-brand">
          <img src={logoImg} alt="Ecodex Avian logo" className="login-logo" />
          <h1 className="login-title">Ecodex Avian</h1>
          <p className="auth-subtitle" style={{ marginBottom: 0, textAlign: 'center' }}>
            Upload a bird photo or tap the compass in the bottom-right corner.
          </p>
        </div>

        {/* Centered bird photo upload card */}
        <div className="home-upload-box">
          <BirdUpload />
        </div>
      </main>

      {/* Keep the compass button anchored in the bottom-right corner */}
      <MapView />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}