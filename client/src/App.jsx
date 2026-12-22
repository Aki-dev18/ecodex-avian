import { useState, useEffect, useMemo } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import BirdUpload from './components/BirdUpload';
import MapView from './components/MapView';
import logoImg from './assets/logo.jpeg';
import './styles/auth.css';
import './App.css';

//pick random unique entries for daily/session discovery quests
function pickRandomUnique(items, count) {
  if (!items || items.length === 0 || count <= 0) {
    return [];
  }
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

//compute badge tiers based on discovered species percentage
function badgeTier(numberOfCatch, numberOfSpecies) {
  const percent =
    numberOfSpecies > 0 ? Math.round((numberOfCatch / numberOfSpecies) * 100) : 0;

  const tier0 = [
    {
      name: 'Novice Observer',
      description: 'Use EcoDex for the first time',
      rarity: 'Common',
      image: '/tier0.png',
    },
  ];

  const tiers = [
    { threshold: 1, name: 'Trail Scout', description: 'Discover 1% of all bird species', rarity: 'Uncommon', image: '/tier1.png', lockedImage: '/tier1-locked.png' },
    { threshold: 5, name: 'Canopy Watcher', description: 'Discover 5% of all bird species', rarity: 'Rare', image: '/tier2.png', lockedImage: '/tier2-locked.png' },
    { threshold: 10, name: 'Habitat Tracker', description: 'Discover 10% of all bird species', rarity: 'Epic', image: '/tier3.png', lockedImage: '/tier3-locked.png' },
    { threshold: 25, name: 'Species Archivist', description: 'Discover 25% of all bird species', rarity: 'Legendary', image: '/tier4.png', lockedImage: '/tier4-locked.png' },
    { threshold: 50, name: 'Avian Warden', description: 'Discover 50% of all bird species', rarity: 'Mythic', image: '/tier5.png', lockedImage: '/tier5-locked.png' },
    { threshold: 75, name: 'Master Chronicler', description: 'Discover 75% of all bird species', rarity: 'Exotic', image: '/tier6.png', lockedImage: '/tier6-locked.png' },
    { threshold: 100, name: 'EcoDex Guardian', description: 'Discover 100% of all bird species', rarity: 'Transcendent', image: '/tier7.png', lockedImage: '/tier7-locked.png' },
  ].map((t) =>
    percent >= t.threshold
      ? [{ name: t.name, description: t.description, rarity: t.rarity, image: t.image }]
      : [{ name: 'Locked', description: t.description, rarity: '???', image: t.lockedImage }]
  );

  return [tier0, ...tiers];
}

function AppContent() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState('login');
  const [showProfile, setShowProfile] = useState(false);

  //track EcoDex modal visibility and fetched dex data
  const [isDexOpen, setIsDexOpen] = useState(false);
  const [species, setSpecies] = useState([]);
  const [userDex, setUserDex] = useState([]);

  const currentUserID = user?.user_id ?? user?.id ?? 1;

  //fetch species catalog and user dex entries when logged in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function loadDexData() {
      try {
        const [speciesRes, dexRes] = await Promise.all([
          fetch('/api/species'),
          fetch(`/api/user_dex/${currentUserID}`),
        ]);

        if (!speciesRes.ok || !dexRes.ok) {
          throw new Error(`API error: ${speciesRes.status} / ${dexRes.status}`);
        }

        const [speciesData, dexData] = await Promise.all([
          speciesRes.json(),
          dexRes.json(),
        ]);

        if (!cancelled) {
          setSpecies(Array.isArray(speciesData) ? speciesData : []);
          setUserDex(Array.isArray(dexData) ? dexData : []);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load EcoDex data:', err);
        }
      }
    }

    loadDexData();
    return () => {
      cancelled = true;
    };
  }, [user, currentUserID]);

  //close EcoDex popup on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsDexOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const { caughtMap, questTargets, badge } = useMemo(() => {
    const validID = new Set(species.map((s) => s.speciesID ?? s.species_id));
    const filteredDex =
      validID.size > 0
        ? userDex.filter((entry) => {
            const sid = entry.speciesID ?? entry.species_id;
            return sid != null && validID.has(sid);
          })
        : userDex;

    const map = new Map(
      filteredDex
        .map((entry) => [entry.speciesID ?? entry.species_id, entry])
        .filter(([sid]) => sid != null)
    );

    const undiscovered = species.filter(
      (sp) => !map.has(sp.speciesID ?? sp.species_id)
    );

    return {
      caughtMap: map,
      questTargets: pickRandomUnique(undiscovered, 3),
      badge: badgeTier(map.size, species.length),
    };
  }, [species, userDex]);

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

  //render EcoDex modal overlay (quests, badges, species grid)
  const renderDexModal = () =>
    isDexOpen && (
      <div
        className="dex-modal-backdrop"
        onClick={() => setIsDexOpen(false)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dexModalTitle"
      >
        {/*rely on App.css media queries for responsive modal sizing*/}
        <div className="dex-modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="dex-modal-header">
            <h2 id="dexModalTitle">EcoDex</h2>
            <button
              type="button"
              className="dex-close-button"
              aria-label="Close popup"
              onClick={() => setIsDexOpen(false)}
            >
              &times;
            </button>
          </div>
          <div className="dex-modal-body">
            <div className="dex-quest">
              <p>
                <strong>Quests</strong>
              </p>
              <p>
                Quest 1:{' '}
                {questTargets[0]
                  ? `Find a ${questTargets[0].commonName ?? questTargets[0].common_name}`
                  : 'None available'}
              </p>
              <p>
                Quest 2:{' '}
                {questTargets[1]
                  ? `Find a ${questTargets[1].commonName ?? questTargets[1].common_name}`
                  : 'None available'}
              </p>
              <p>
                Quest 3:{' '}
                {questTargets[2]
                  ? `Find a ${questTargets[2].commonName ?? questTargets[2].common_name}`
                  : 'None available'}
              </p>
            </div>
            <div className="dex-badge">
              <p>
                <strong>Badges</strong>
              </p>
              <div className="badge-grid">
                {badge.map((tierBadge, index) => {
                  const b = tierBadge[0];
                  const isLocked = b.name === 'Locked';

                  return (
                    <div key={index} className={`badge-card ${isLocked ? 'locked' : ''}`}>
                      <img src={b.image} alt={b.name} className="badge-image" />
                      <div>
                        <strong>{b.name}</strong>
                      </div>
                      <div>Rarity: {b.rarity}</div>
                      <div>{b.description}</div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p>
              <strong>Species Discovered:</strong> {caughtMap.size}
            </p>

            <div className="dex-grid">
              {species.map((sp) => {
                const sid = sp.speciesID ?? sp.species_id;
                const commonName = sp.commonName ?? sp.common_name;
                const scientificName = sp.scientificName ?? sp.scientific_name;
                const caught = caughtMap.get(sid);
                const firstCaught = caught?.firstCaught ?? caught?.first_caught;
                const sightingCount = caught?.sightingCount ?? caught?.sighting_count ?? 0;

                return (
                  <div key={sid} className={`dex-card ${caught ? '' : 'locked'}`}>
                    <div>
                      <strong>{caught ? commonName : '???'}</strong>
                    </div>
                    <div>
                      <em>{caught ? scientificName : 'Undiscovered'}</em>
                    </div>
                    <div>Status: {caught ? sp.conservation_status : 'Unknown'}</div>
                    <div>
                      First sighting:{' '}
                      {firstCaught ? new Date(firstCaught).toLocaleDateString() : 'Unknown'}
                    </div>
                    <div>Sightings: {caught ? sightingCount : 0}</div>
                    <div>Description: {caught ? sp.description : 'Unknown'}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );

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

        {/* Pass current user ID for community radar pin filtering */}
        <MapView currentUserID={currentUserID} />
        {renderDexModal()}
      </div>
    );
  }

  // Main EcoDex screen once logged in (matches LoginPage layout)
  return (
    <div className="auth-page">
      <main className="auth-center-panel home-center-panel">
        {/* Top-right user profile and EcoDex modal buttons */}
        <div className="home-topbar">
          <button
            type="button"
            onClick={() => setIsDexOpen(true)}
            className="home-profile-btn"
            aria-label="Open EcoDex"
            title="Open EcoDex"
          >
            📖 EcoDex
          </button>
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

      {/* Pass current user ID for community radar pin filtering */}
      <MapView currentUserID={currentUserID} />
      {renderDexModal()}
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