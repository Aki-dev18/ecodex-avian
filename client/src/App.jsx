import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';

function AppContent() {
  const { user, loading } = useAuth();
  // Controls whether a logged-out user sees 'login' or 'register'
  const [view, setView] = useState('login');

  // Show a brief message while AuthContext checks any saved token
  if (loading) {
    return (
      <div className="auth-container">
        <p>Loading...</p>
      </div>
    );
  }

  // If logged in, show the Profile page
  if (user) {
    return <ProfilePage onLogout={() => setView('login')} />;
  }

  // If logged out, toggle between Register and Login
  if (view === 'register') {
    return (
      <RegisterPage
        onSwitchToLogin={() => setView('login')}
        onSuccess={() => {}}
      />
    );
  }

  return (
    <LoginPage
      onSwitchToRegister={() => setView('register')}
      onSuccess={() => {}}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}