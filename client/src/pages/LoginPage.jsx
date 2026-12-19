import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

export default function LoginPage({ onSwitchToRegister, onSuccess }) {
  // Grab the login function from our shared memory box (AuthContext)
  const { login } = useAuth();

  // State to track what the user types
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // State for error message and loading button
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); // Prevent page reload
    setError('');
    setSubmitting(true);

    try {
      await login(email, password);
      if (onSuccess) onSuccess(); // Move to Profile/home after success
    } catch (err) {
      // Show the error sent back by authRoutes.js (e.g. "Invalid email or password.")
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Welcome Back</h2>
        <p className="auth-subtitle">Log in to your Ecodex Avian account.</p>

        {/* Show error box only if there is an error */}
        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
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
              placeholder="Enter your password"
              required
            />
          </label>

          <button type="submit" className="auth-button" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Log In'}
          </button>
        </form>

        <p className="auth-footer">
          Don't have an account?{' '}
          <button
            type="button"
            className="auth-link"
            onClick={onSwitchToRegister}
          >
            Register
          </button>
        </p>
      </div>
    </div>
  );
}