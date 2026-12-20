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
      <div className="auth-card">
        <h2>My Profile</h2>
        <p className="auth-subtitle">{user.email}</p>

        {/* Birdwatching stats from authRoutes.js (GET /api/auth/me) */}
        <div className="profile-stats">
          <div className="stat-box">
            <span className="stat-number">{user.total_sightings ?? 0}</span>
            <span className="stat-label">Sightings</span>
          </div>
          <div className="stat-box">
            <span className="stat-number">{user.species_unlocked ?? 0}</span>
            <span className="stat-label">Species Unlocked</span>
          </div>
        </div>

        {/* Success / Error feedback */}
        {error && <div className="auth-error">{error}</div>}
        {message && <div className="auth-success">{message}</div>}

        {/* Edit username form */}
        <form onSubmit={handleSave} className="auth-form">
          <label>
            Username
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              maxLength={50}
              required
            />
          </label>

          <button type="submit" className="auth-button" disabled={saving}>
            {saving ? 'Saving...' : 'Save Username'}
          </button>
        </form>

        <button
          type="button"
          className="auth-button logout-button"
          onClick={handleLogoutClick}
        >
          Log Out
        </button>
      </div>
    </div>
  );
}