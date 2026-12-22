import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

export default function ProfilePage({ onLogout }) {
  // Grab the logged-in user, updateProfile, and logout from AuthContext
  const { user, updateProfile, logout } = useAuth();

  // State for the "edit username" box
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // Track desktop breakpoint so profile typography and controls scale up on laptops
  const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= 768);

  // Listen for viewport resize to keep desktop scaling responsive
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keep the input box in sync if user data loads or updates
  useEffect(() => {
    if (user?.username) {
      setNewUsername(user.username);
    }
  }, [user]);

  async function handleSave(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);

    try {
      await updateProfile(newUsername);
      setMessage('Username updated!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleLogoutClick() {
    logout();
    if (onLogout) onLogout(); // Redirect back to LoginPage
  }

  // Safety check in case no user is loaded yet
  if (!user) {
    return null;
  }

  return (
    <div className="auth-container">
      {/* Scale profile card max-width and padding for laptop screens */}
      <div
        className="auth-card"
        style={{
          maxWidth: isDesktop ? '520px' : undefined,
          padding: isDesktop ? '44px' : undefined,
        }}
      >
        <h2 style={{ fontSize: isDesktop ? '1.85rem' : undefined }}>My Profile</h2>
        <p
          className="auth-subtitle"
          style={{ fontSize: isDesktop ? '1.05rem' : undefined }}
        >
          {user.email}
        </p>

        {/* Birdwatching stats from authRoutes.js (GET /api/auth/me) */}
        <div className="profile-stats" style={{ gap: isDesktop ? '16px' : undefined }}>
          <div className="stat-box" style={{ padding: isDesktop ? '18px' : undefined }}>
            <span
              className="stat-number"
              style={{ fontSize: isDesktop ? '2rem' : undefined }}
            >
              {user.total_sightings ?? 0}
            </span>
            <span
              className="stat-label"
              style={{ fontSize: isDesktop ? '0.95rem' : undefined }}
            >
              Sightings
            </span>
          </div>
          <div className="stat-box" style={{ padding: isDesktop ? '18px' : undefined }}>
            <span
              className="stat-number"
              style={{ fontSize: isDesktop ? '2rem' : undefined }}
            >
              {user.species_unlocked ?? 0}
            </span>
            <span
              className="stat-label"
              style={{ fontSize: isDesktop ? '0.95rem' : undefined }}
            >
              Species Unlocked
            </span>
          </div>
        </div>

        {/* Success / Error feedback */}
        {error && (
          <div
            className="auth-error"
            style={{ fontSize: isDesktop ? '1rem' : undefined }}
          >
            {error}
          </div>
        )}
        {message && (
          <div
            className="auth-success"
            style={{ fontSize: isDesktop ? '1rem' : undefined }}
          >
            {message}
          </div>
        )}

        {/* Edit username form */}
        <form onSubmit={handleSave} className="auth-form">
          <label style={{ fontSize: isDesktop ? '1rem' : undefined }}>
            Username
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              maxLength={50}
              required
              style={{
                padding: isDesktop ? '13px 15px' : undefined,
                fontSize: isDesktop ? '1.05rem' : undefined,
              }}
            />
          </label>

          <button
            type="submit"
            className="auth-button"
            disabled={saving}
            style={{
              padding: isDesktop ? '14px 18px' : undefined,
              fontSize: isDesktop ? '1.1rem' : undefined,
            }}
          >
            {saving ? 'Saving...' : 'Save Username'}
          </button>
        </form>

        <button
          type="button"
          className="auth-button logout-button"
          onClick={handleLogoutClick}
          style={{
            padding: isDesktop ? '14px 18px' : undefined,
            fontSize: isDesktop ? '1.1rem' : undefined,
          }}
        >
          Log Out
        </button>
      </div>
    </div>
  );
}