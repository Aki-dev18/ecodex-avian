//import react state hook, auth context, brand logo, and auth stylesheet
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import logoImg from '../assets/logo.jpeg';
import '../styles/auth.css';

export default function LoginPage({ onSwitchToRegister, onSuccess }) {
  //get login handler from auth context
  const { login } = useAuth();

  //track form fields, error banner, and submission state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  //submit login credentials and handle errors
  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(email, password);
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
          style={{ gap: isDesktop ? '1rem' : undefined, marginBottom: isDesktop ? '2rem' : undefined }}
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

        {/*widen and pad login card on laptop screens*/}
        <div
          className="auth-card"
          style={{
            maxWidth: isDesktop ? '480px' : undefined,
            padding: isDesktop ? '40px' : undefined,
          }}
        >
          <h2 style={{ fontSize: isDesktop ? '1.85rem' : undefined }}>Welcome Back</h2>
          <p
            className="auth-subtitle"
            style={{ fontSize: isDesktop ? '1.05rem' : undefined }}
          >
            Log in to your Ecodex Avian account.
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
                placeholder="Enter your password"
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
              {submitting ? 'Logging in...' : 'Log In'}
            </button>
          </form>

          <p
            className="auth-footer"
            style={{ fontSize: isDesktop ? '1rem' : undefined }}
          >
            Don't have an account?{' '}
            <button
              type="button"
              className="auth-link"
              onClick={onSwitchToRegister}
              style={{ fontSize: isDesktop ? '1rem' : undefined }}
            >
              Register
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}