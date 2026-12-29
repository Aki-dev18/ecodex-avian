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
import QuestModal from './components/QuestModal';


//Helper constants and function

const QUEST_UPLOAD_PREFIX = '/quest-uploads';

function extractUploadFilename(rawPath) {
  if (!rawPath) return null;
  const trimmed = String(rawPath).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const withoutQuery = trimmed.split(/[?#]/)[0];
  const normalized = withoutQuery.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : null;
}

function resolveSightingImageUrl(rawPath) {
  const filenameOrUrl = extractUploadFilename(rawPath);
  if (!filenameOrUrl) return null;
  if (/^https?:\/\//i.test(filenameOrUrl)) return filenameOrUrl;

  return `${QUEST_UPLOAD_PREFIX}/${encodeURIComponent(filenameOrUrl)}`;
}

//Milestone part
const MILESTONE_XP_REWARD = 100;

function getMilestoneTargetsKey(userId) {
  return `ecodex_milestone_targets_${userId}`;
}

function getMilestoneClaimedKey(userId) {
  return `ecodex_milestone_claimed_${userId}`;
}

function loadIdArray(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

// 5 minutes cooldown
const QUEST_COOLDOWN_MS = 5 * 60 * 1000; 

const QUEST_CATALOG = [
  { id: 'quiz', label: 'Bird Quiz (5 Qs)', xpReward: 10 },
  { id: 'puzzle', label: '3×3 Jigsaw Puzzle', xpReward: 25 },
  { id: 'puzzle_hard', label: '4×4 Sliding Puzzle', xpReward: 50 },
];

function shuffleQuests() {
  return pickRandomUnique(QUEST_CATALOG, QUEST_CATALOG.length);
}

function getCooldownStorageKey(userId) {
  return `ecodex_quest_cooldowns_${userId}`;
}

function loadCooldowns(userId) {
  try {
    const raw = localStorage.getItem(getCooldownStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatRemainingTime(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

//pick random unique entries for daily/session discovery milestone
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

//compute badge tiers based on the experience points (XP) the user has
function badgeTier(xp) {
  const tier0 = [
    {
      name: 'Novice Observer',
      description: 'Use EcoDex for the first time',
      rarity: 'Common',
      image: '/tier0.png',
    },
  ];

  const tiers = [
    { threshold: 100, name: 'Trail Scout', description: '100 XP to unlock', rarity: 'Uncommon', image: '/tier1.png', lockedImage: '/tier1-locked.png' },
    { threshold: 250, name: 'Canopy Watcher', description: '250 XP to unlock', rarity: 'Rare', image: '/tier2.png', lockedImage: '/tier2-locked.png' },
    { threshold: 500, name: 'Habitat Tracker', description: '500 XP to unlock', rarity: 'Epic', image: '/tier3.png', lockedImage: '/tier3-locked.png' },
    { threshold: 750, name: 'Species Archivist', description: '750 XP to unlock', rarity: 'Legendary', image: '/tier4.png', lockedImage: '/tier4-locked.png' },
    { threshold: 1000, name: 'Avian Warden', description: '1000 XP to unlock', rarity: 'Mythic', image: '/tier5.png', lockedImage: '/tier5-locked.png' },
    { threshold: 2500, name: 'Master Chronicler', description: '2500 XP to unlock', rarity: 'Exotic', image: '/tier6.png', lockedImage: '/tier6-locked.png' },
    { threshold: 5000, name: 'EcoDex Guardian', description: '5000 XP to unlock', rarity: 'Transcendent', image: '/tier7.png', lockedImage: '/tier7-locked.png' },
  ].map((t) =>
    xp >= t.threshold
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
  const [userXp, setUserXp] = useState(0);

  const currentUserID = user?.user_id ?? user?.id ?? 1;

  //fetch species catalog and user dex entries when logged in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function loadDexData() {
      try {
        const [speciesRes, dexRes, xpRes] = await Promise.all([
          fetch('/api/species'),
          fetch(`/api/user_dex/${currentUserID}`),
          fetch(`/api/user_xp/${currentUserID}`),
        ]);

        if (!speciesRes.ok || !dexRes.ok || !xpRes.ok) {
          throw new Error(`API error: ${speciesRes.status} / ${dexRes.status} / ${xpRes.status}`);
        }

        const [speciesData, dexData, xpData] = await Promise.all([
          speciesRes.json(),
          dexRes.json(),
          xpRes.json(),
        ]);

        if (!cancelled) {
          setSpecies(Array.isArray(speciesData) ? speciesData : []);
          setUserDex(Array.isArray(dexData) ? dexData : []);
          const xpRow = Array.isArray(xpData) ? xpData[0] : xpData;
          setUserXp(Number(xpRow?.userXP ?? xpRow?.userXp ?? xpRow?.user_xp ?? 0));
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

  
const [questOrder, setQuestOrder] = useState(() => shuffleQuests());
const [questCooldowns, setQuestCooldowns] = useState(() => loadCooldowns(currentUserID));
const [activeQuest, setActiveQuest] = useState(null);
const [now, setNow] = useState(() => Date.now());

//close EcoDex popup on Escape key
  useEffect(() => {
  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (activeQuest) {
      setActiveQuest(null);
    } else {
      setIsDexOpen(false);
    }
  };
  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [activeQuest]);

// Reload cooldowns if the logged-in user changes
useEffect(() => {
  setQuestCooldowns(loadCooldowns(currentUserID));
}, [currentUserID]);

// Reshuffle the order every time the EcoDex modal opens
useEffect(() => {
  if (isDexOpen) {
    setQuestOrder(shuffleQuests());
    setNow(Date.now());
  }
}, [isDexOpen]);

// Tick once per second while modal is open so cooldown labels stay live
useEffect(() => {
  if (!isDexOpen) return;
  const timer = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(timer);
}, [isDexOpen]);

async function handleQuestComplete(questId, earnedXp = 0) {
  const expiresAt = Date.now() + QUEST_COOLDOWN_MS;
  const safeXp = Math.max(0, Math.round(Number(earnedXp) || 0));

  setQuestCooldowns((prev) => {
    const next = { ...prev, [questId]: expiresAt };
    try {
      localStorage.setItem(getCooldownStorageKey(currentUserID), JSON.stringify(next));
    } catch {}
    return next;
  });

  if (safeXp > 0) {
    // Optimistic update so badges/XP counter respond immediately
    setUserXp((prev) => prev + safeXp);

    try {
      const res = await fetch(`/api/user_xp/${encodeURIComponent(currentUserID)}/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          xpDelta: safeXp,
          source: `quest:${questId}`,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const serverXp = data?.userXP ?? data?.userXp ?? data?.user_xp;
        if (typeof serverXp === 'number' && !Number.isNaN(serverXp)) {
          setUserXp(serverXp);
        }
      }
    } catch (err) {
      console.error('Failed to persist quest XP:', err);
    }
  }

  setActiveQuest(null);
}

  const [milestoneTargetIds, setMilestoneTargetIds] = useState(() =>
  loadIdArray(getMilestoneTargetsKey(currentUserID))
  );
  const [claimedMilestoneIds, setClaimedMilestoneIds] = useState(() =>
  loadIdArray(getMilestoneClaimedKey(currentUserID))
  );
  const [claimingMilestoneId, setClaimingMilestoneId] = useState(null);

  useEffect(() => {
  setMilestoneTargetIds(loadIdArray(getMilestoneTargetsKey(currentUserID)));
  setClaimedMilestoneIds(loadIdArray(getMilestoneClaimedKey(currentUserID)));
}, [currentUserID]);

async function handleClaimMilestone(speciesId) {
  const sid = Number(speciesId);
  if (!Number.isFinite(sid)) return;
  if (claimingMilestoneId !== null || claimedMilestoneIds.includes(sid)) return;

  setClaimingMilestoneId(sid);
  setUserXp((prev) => prev + MILESTONE_XP_REWARD);

  const nextClaimed = [...claimedMilestoneIds, sid];
  setClaimedMilestoneIds(nextClaimed);
  try {
    localStorage.setItem(getMilestoneClaimedKey(currentUserID), JSON.stringify(nextClaimed));
  } catch {}

  try {
    const res = await fetch(`/api/user_xp/${encodeURIComponent(currentUserID)}/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        xpDelta: MILESTONE_XP_REWARD,
        source: `milestone:${sid}`,
      }),
    });

    if (!res.ok) {
      throw new Error(`Milestone XP error: ${res.status}`);
    }

    const data = await res.json();
    const serverXp = data?.userXP ?? data?.userXp ?? data?.user_xp;
    if (typeof serverXp === 'number' && !Number.isNaN(serverXp)) {
      setUserXp(serverXp);
    }

    // Rotate this claimed target out of the locked list so a fresh undiscovered bird can fill its slot
    const remainingTargets = milestoneTargetIds.filter((id) => id !== sid);
    setMilestoneTargetIds(remainingTargets);
    try {
      localStorage.setItem(
        getMilestoneTargetsKey(currentUserID),
        JSON.stringify(remainingTargets)
      );
    } catch {}
  } catch (err) {
    console.error('Failed to claim milestone XP:', err);
    // Roll back optimistic state on failure
    setUserXp((prev) => Math.max(0, prev - MILESTONE_XP_REWARD));
    setClaimedMilestoneIds(claimedMilestoneIds);
    try {
      localStorage.setItem(
        getMilestoneClaimedKey(currentUserID),
        JSON.stringify(claimedMilestoneIds)
      );
    } catch {}
  } finally {
    setClaimingMilestoneId(null);
  }
}

const { caughtMap, questTargets, badge } = useMemo(() => {
  const speciesById = new Map();
  for (const sp of species) {
    const sid = Number(sp.speciesID ?? sp.species_id);
    if (Number.isFinite(sid)) speciesById.set(sid, sp);
  }

  const filteredDex =
    speciesById.size > 0
      ? userDex.filter((entry) => {
          const sid = Number(entry.speciesID ?? entry.species_id);
          return Number.isFinite(sid) && speciesById.has(sid);
        })
      : userDex;

  const map = new Map(
    filteredDex
      .map((entry) => [Number(entry.speciesID ?? entry.species_id), entry])
      .filter(([sid]) => Number.isFinite(sid))
  );

  const claimedSet = new Set(claimedMilestoneIds);
  const targets = [];
  const usedIds = new Set();

  // Keep existing locked targets (including ones just caught so user can claim)
  for (const id of milestoneTargetIds) {
    const sp = speciesById.get(id);
    if (sp && !claimedSet.has(id) && !usedIds.has(id)) {
      targets.push(sp);
      usedIds.add(id);
      if (targets.length === 3) break;
    }
  }

  // Fill remaining slots from undiscovered species
  if (targets.length < 3) {
    const undiscovered = species.filter((sp) => {
      const sid = Number(sp.speciesID ?? sp.species_id);
      return Number.isFinite(sid) && !map.has(sid) && !claimedSet.has(sid) && !usedIds.has(sid);
    });
    for (const sp of pickRandomUnique(undiscovered, 3 - targets.length)) {
      targets.push(sp);
    }
  }

  return {
    caughtMap: map,
    questTargets: targets,
    badge: badgeTier(userXp),
  };
}, [species, userDex, userXp, milestoneTargetIds, claimedMilestoneIds]);

useEffect(() => {
  if (!user || !species.length) return;
  const ids = questTargets
    .map((sp) => Number(sp.speciesID ?? sp.species_id))
    .filter(Number.isFinite);
  if (!ids.length) return;
  try {
    localStorage.setItem(getMilestoneTargetsKey(currentUserID), JSON.stringify(ids));
  } catch {}
}, [user, species.length, questTargets, currentUserID]);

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
  

  //render EcoDex modal overlay (milestone, quests, badges, species grid)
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
            <div
            className="dex-quest">
              <p>
                <strong>Quest</strong>
              </p>
              <div className="quest-list">
                {questOrder.map((quest) => {
                  const expiresAt = Number(questCooldowns[quest.id] || 0);
                  const remainingMs = expiresAt - now;
                  const onCooldown = remainingMs > 0;

                  return (
                    <div key={quest.id} className="quest-card">
                      <div>
                        <strong>{quest.label}</strong> (+{quest.xpReward} XP)
                      </div>
                      <button
                      type="button"
                      disabled={onCooldown}
                      onClick={() => setActiveQuest(quest)}
                      >
                        {onCooldown ? `Cooldown ${formatRemainingTime(remainingMs)}` : 'Start'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="dex-milestone">
              <p>
                <strong>Milestone</strong>
              </p>
              {questTargets.length === 0 ? (
              <p>None available</p>
              ) : (
              questTargets.map((target) => {
              const sid = Number(target.speciesID ?? target.species_id);
              const name = target.commonName ?? target.common_name;
              const isCaught = caughtMap.has(sid);
              const isClaimed = claimedMilestoneIds.includes(sid);
              const isClaiming = claimingMilestoneId === sid;

              return (
              <div key={sid} className="milestone-row">
                <span>
                  Find a {name} (+{MILESTONE_XP_REWARD} XP)
                </span>
                {isClaimed ? (
                <span>Claimed</span>
                ) : (
                <button
                type="button"
                disabled={!isCaught || isClaiming}
                onClick={() => handleClaimMilestone(sid)}
                >
                {isClaiming ? 'Claiming...' : isCaught ? 'Claim +100 XP' : 'Undiscovered'}
                </button>
                )}
              </div>
              );
              })
              )}
            </div>
            <div className="dex-badge">
              <p>
                <strong>Badges ({userXp} XP)</strong>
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
                const caughtImage = caught?.imagePath ?? caught?.image_path;
                const caughtImageUrl = caught ? resolveSightingImageUrl(caughtImage) : null;

                return (
                  <div key={sid} className={`dex-card ${caught ? '' : 'locked'}`}>
                    {caught && caughtImageUrl && (
                      <img
                      src={caughtImageUrl}
                      alt={commonName}
                      className="dex-card-image"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    )}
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
        <QuestModal
        quest={activeQuest}
        currentUserID={currentUserID}
        username={user.username || user.email || 'Observer'}
        species={species}
        resolveSightingImageUrl={resolveSightingImageUrl}
        onClose={() => setActiveQuest(null)}
        onComplete={(questId, earnedXp) => handleQuestComplete(questId, earnedXp)}
        />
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
      <QuestModal
      quest={activeQuest}
      currentUserID={currentUserID}
      username={user.username || user.email || 'Observer'}
      species={species}
      resolveSightingImageUrl={resolveSightingImageUrl}
      onClose={() => setActiveQuest(null)}
      onComplete={(questId, earnedXp) => handleQuestComplete(questId, earnedXp)}
      />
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