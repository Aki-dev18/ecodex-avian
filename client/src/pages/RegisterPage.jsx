//import react hooks, auth context, brand logo, and auth stylesheet
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import logoImg from '../assets/logo.jpeg';
import '../styles/auth.css';

export default function RegisterPage({ onSwitchToLogin, onSuccess }) {
  //get register action from auth context
  const { register } = useAuth();

  //track registration form fields
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  //track error message, submission state, and desktop viewport
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  //track desktop breakpoint so brand mark, inputs, and buttons scale up on laptops
  const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= 768);

  //listen for window resize to keep desktop scaling responsive
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  //submit new account registration and handle errors
  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await register(username, email, password);
      if (onSuccess) onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      {/*scale center panel padding for laptop viewports*/}
      <div
        className="auth-center-panel"
        style={{ padding: isDesktop ? '3.5rem 3rem' : undefined }}
      >
        {/*scale brand logo and title up on desktop*/}
        <div
          className="login-brand"
          style={{
            gap: isDesktop ? '1rem' : undefined,
            marginBottom: isDesktop ? '2rem' : undefined,
          }}
        >
          <img
            src={logoImg}
            alt="Ecodex Avian logo"
            className="login-logo"
            style={{
              width: isDesktop ? '112px' : undefined,
              height: isDesktop ? '112px' : undefined,
            }}
          />
          <h1
            className="login-title"
            style={{ fontSize: isDesktop ? '2.5rem' : undefined }}
          >
            Ecodex Avian
          </h1>
        </div>

        {/*widen and pad registration card on laptop screens*/}
        <div
          className="auth-card"
          style={{
            maxWidth: isDesktop ? '480px' : undefined,
            padding: isDesktop ? '40px' : undefined,
          }}
        >
          <h2 style={{ fontSize: isDesktop ? '1.85rem' : undefined }}>Create Account</h2>
          <p
            className="auth-subtitle"
            style={{ fontSize: isDesktop ? '1.05rem' : undefined }}
          >
            Join Ecodex Avian to track your bird sightings.
          </p>

          {error && (
            <div
              className="auth-error"
              style={{ fontSize: isDesktop ? '1rem' : undefined }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            <label style={{ fontSize: isDesktop ? '1rem' : undefined }}>
              Username
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. izham_birdwatcher"
                maxLength={50}
                required
                style={{
                  padding: isDesktop ? '13px 15px' : undefined,
                  fontSize: isDesktop ? '1.05rem' : undefined,
                }}
              />
            </label>

            <label style={{ fontSize: isDesktop ? '1rem' : undefined }}>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                style={{
                  padding: isDesktop ? '13px 15px' : undefined,
                  fontSize: isDesktop ? '1.05rem' : undefined,
                }}
              />
            </label>

            <label style={{ fontSize: isDesktop ? '1rem' : undefined }}>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                minLength={8}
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
              disabled={submitting}
              style={{
                padding: isDesktop ? '14px 18px' : undefined,
                fontSize: isDesktop ? '1.1rem' : undefined,
              }}
            >
              {submitting ? 'Creating account...' : 'Register'}
            </button>
          </form>

          <p
            className="auth-footer"
            style={{ fontSize: isDesktop ? '1rem' : undefined }}
          >
            Already have an account?{' '}
            <button
              type="button"
              className="auth-link"
              onClick={onSwitchToLogin}
              style={{ fontSize: isDesktop ? '1rem' : undefined }}
            >
              Log in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}