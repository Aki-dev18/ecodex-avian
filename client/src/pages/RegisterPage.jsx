import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

export default function RegisterPage({ onSwitchToLogin, onSuccess }) {
  // Grab the register function from our shared memory box (AuthContext)
  const { register } = useAuth();

  // State to track what the user types into each input box
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // State for showing error messages and disabling the button while loading
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); // Prevent the browser from reloading the page
    setError('');
    setSubmitting(true);

    try {
      await register(username, email, password);
      if (onSuccess) onSuccess(); // Move to Profile/home after success
    } catch (err) {
      // Show the error message sent back by authRoutes.js
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Create Account</h2>
        <p className="auth-subtitle">Join Ecodex Avian to track your bird sightings.</p>

        {/* Show error box only if there is an error */}
        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <label>
            Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. izham_birdwatcher"
              maxLength={50}
              required
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              minLength={8}
              required
            />
          </label>

          <button type="submit" className="auth-button" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account?{' '}
          <button
            type="button"
            className="auth-link"
            onClick={onSwitchToLogin}
          >
            Log in
          </button>
        </p>
      </div>
    </div>
  );
}