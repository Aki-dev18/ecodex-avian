import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

const AVATAR_OPTIONS = [
  { id: 'initials', label: 'Initials', emoji: null },
  { id: 'kingfisher', label: 'Kingfisher', emoji: '🐦' },
  { id: 'eagle', label: 'Eagle', emoji: '🦅' },
  { id: 'owl', label: 'Owl', emoji: '🦉' },
  { id: 'parrot', label: 'Parrot', emoji: '🦜' },
  { id: 'duck', label: 'Duck', emoji: '🦆' },
];

function toDateInputValue(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toISOString().slice(0, 10);
}

function getRankProgress(speciesUnlocked = 0) {
  const count = Number(speciesUnlocked) || 0;
  if (count < 5) {
    return {
      currentRank: 'Novice Spotter',
      nextRank: 'Trail Birder',
      current: count,
      target: 5,
      percent: Math.min(100, Math.round((count / 5) * 100)),
    };
  }
  if (count < 15) {
    return {
      currentRank: 'Trail Birder',
      nextRank: 'Field Ornithologist',
      current: count,
      target: 15,
      percent: Math.min(100, Math.round(((count - 5) / 10) * 100)),
    };
  }
  return {
    currentRank: 'Field Ornithologist',
    nextRank: null,
    current: count,
    target: count,
    percent: 100,
  };
}

export default function ProfilePage({ onLogout }) {
  const { user, token, updateProfile, changePassword, deleteAccount, logout } =
    useAuth();

  const [activeTab, setActiveTab] = useState('sightings');

  // Avatar state
  const avatarStorageKey = user ? `ecodex_avatar_${user.user_id}` : null;
  const [selectedAvatar, setSelectedAvatar] = useState('initials');

  // Profile state
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [sharePublicMap, setSharePublicMap] = useState(
    user?.share_public_map ?? true
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Sightings state
  const [sightings, setSightings] = useState([]);
  const [loadingSightings, setLoadingSightings] = useState(true);
  const [sightingsError, setSightingsError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteSightingId, setConfirmDeleteSightingId] = useState(null);
  const [editForm, setEditForm] = useState({
    city: '',
    state: '',
    observed_at: '',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwMessage, setPwMessage] = useState('');
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Delete Account state
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!avatarStorageKey) return;
    const saved = localStorage.getItem(avatarStorageKey);
    if (saved) setSelectedAvatar(saved);
  }, [avatarStorageKey]);

  useEffect(() => {
    if (user) {
      setNewUsername(user.username || '');
      setSharePublicMap(user.share_public_map ?? true);
    }
  }, [user]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!pwMessage) return;
    const timer = setTimeout(() => setPwMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [pwMessage]);

  useEffect(() => {
    async function fetchSightings() {
      if (!token) return;
      setLoadingSightings(true);
      setSightingsError('');

      try {
        const res = await fetch('/api/sightings/mine', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load sightings.');
        }
        setSightings(data.sightings || []);
      } catch (err) {
        setSightingsError(err.message);
      } finally {
        setLoadingSightings(false);
      }
    }

    fetchSightings();
  }, [token]);

  const { personalStats, speciesCounts, firstSightingIds } = useMemo(() => {
    const sCounts = {};
    const locCounts = {};
    const earliestBySpecies = {};
    let latestTime = 0;

    for (const s of sightings) {
      const spKey = s.species_id ?? s.common_name;
      const spLabel = s.common_name || `Species #${s.species_id}`;
      if (!sCounts[spKey]) {
        sCounts[spKey] = { count: 0, label: spLabel };
      }
      sCounts[spKey].count += 1;

      const loc = [s.city, s.state].filter(Boolean).join(', ');
      if (loc) locCounts[loc] = (locCounts[loc] || 0) + 1;

      const t = s.observed_at ? new Date(s.observed_at).getTime() : 0;
      if (t > latestTime) latestTime = t;

      if (
        !earliestBySpecies[spKey] ||
        (t > 0 && t < earliestBySpecies[spKey].time)
      ) {
        earliestBySpecies[spKey] = { id: s.sighting_id, time: t };
      }
    }

    let mostSpotted = '—';
    let maxSp = 0;
    for (const entry of Object.values(sCounts)) {
      if (entry.count > maxSp) {
        maxSp = entry.count;
        mostSpotted = entry.label;
      }
    }

    let topLocation = '—';
    let maxLoc = 0;
    for (const [loc, count] of Object.entries(locCounts)) {
      if (count > maxLoc) {
        maxLoc = count;
        topLocation = loc;
      }
    }

    return {
      personalStats: {
        mostSpotted,
        topLocation,
        lastDate:
          latestTime > 0 ? new Date(latestTime).toLocaleDateString() : '—',
      },
      speciesCounts: sCounts,
      firstSightingIds: new Set(
        Object.values(earliestBySpecies).map((item) => item.id)
      ),
    };
  }, [sightings]);

  const filteredSightings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sightings.filter((s) => {
      if (!q) return true;
      return (
        (s.common_name || '').toLowerCase().includes(q) ||
        (s.scientific_name || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.state || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const timeA = a.observed_at ? new Date(a.observed_at).getTime() : 0;
      const timeB = b.observed_at ? new Date(b.observed_at).getTime() : 0;
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [sightings, searchQuery, sortOrder]);

  function handleAvatarSelect(avatarId) {
    setSelectedAvatar(avatarId);
    if (avatarStorageKey) localStorage.setItem(avatarStorageKey, avatarId);
  }

  async function handleSave(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);

    try {
      await updateProfile(newUsername, sharePublicMap);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(s) {
    setEditingId(s.sighting_id);
    setConfirmDeleteSightingId(null);
    setEditForm({
      city: s.city || '',
      state: s.state || '',
      observed_at: toDateInputValue(s.observed_at),
    });
    setSightingsError('');
  }

  async function handleUpdateSighting(sightingId) {
    setSightingsError('');
    try {
      const res = await fetch(`/api/sightings/${sightingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          city: editForm.city,
          state: editForm.state,
          observed_at: editForm.observed_at || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update sighting.');

      setSightings((prev) =>
        prev.map((s) => (s.sighting_id === sightingId ? data.sighting : s))
      );
      setEditingId(null);
    } catch (err) {
      setSightingsError(err.message);
    }
  }

  async function handleDeleteSighting(sightingId) {
    setSightingsError('');
    try {
      const res = await fetch(`/api/sightings/${sightingId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete sighting.');

      setSightings((prev) =>
        prev.filter((s) => s.sighting_id !== sightingId)
      );
      setConfirmDeleteSightingId(null);
    } catch (err) {
      setSightingsError(err.message);
    }
  }

  function handleExportCsv() {
    if (sightings.length === 0) return;

    const headers = [
      'Sighting ID',
      'Common Name',
      'Scientific Name',
      'City',
      'State',
      'Observed At',
      'Confidence Score',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = sightings.map((s) =>
      [
        s.sighting_id,
        s.common_name || `Species #${s.species_id}`,
        s.scientific_name || '',
        s.city || '',
        s.state || '',
        s.observed_at ? new Date(s.observed_at).toISOString().slice(0, 10) : '',
        s.confidence_score ?? '',
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ecodex-my-sightings.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwMessage('');
    setPwError('');
    setSavingPw(true);

    try {
      const msg = await changePassword(currentPassword, newPassword);
      setPwMessage(msg || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPw(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleteError('');
    setDeleting(true);

    try {
      await deleteAccount();
      if (onLogout) onLogout();
    } catch (err) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  }

  function handleLogoutClick() {
    logout();
    if (onLogout) onLogout();
  }

  if (!user) return null;

  const rankProgress = getRankProgress(user.species_unlocked);
  const currentAvatarObj =
    AVATAR_OPTIONS.find((a) => a.id === selectedAvatar) || AVATAR_OPTIONS[0];
  const userInitial = (user.username || user.email || '?')
    .charAt(0)
    .toUpperCase();

  return (
    <div className="profile-shell">
      {/* Header */}
      <header className="profile-header">
        <div className="profile-header-left">
          <button
            type="button"
            className="profile-avatar-btn"
            title="Edit avatar in Profile tab"
            onClick={() => setActiveTab('profile')}
          >
            {currentAvatarObj.emoji || userInitial}
          </button>

          <div className="profile-identity">
            <h2>{user.username}</h2>
            <p className="profile-email">{user.email}</p>
            <div className="profile-rank-row">
              <span className="profile-rank-pill">
                {user.rank || rankProgress.currentRank}
              </span>
              <div className="profile-progress-track">
                <div
                  className="profile-progress-fill"
                  style={{ width: `${rankProgress.percent}%` }}
                />
              </div>
              <span className="profile-progress-text">
                {rankProgress.nextRank
                  ? `${rankProgress.current}/${rankProgress.target} to ${rankProgress.nextRank}`
                  : 'Max rank'}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn-danger"
          onClick={handleLogoutClick}
        >
          Log out
        </button>
      </header>

      {/* Metrics Strip */}
      <section className="profile-metrics">
        <div className="metric-card">
          <div className="metric-label">Sightings</div>
          <div className="metric-value">{user.total_sightings ?? 0}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Species Unlocked</div>
          <div className="metric-value">{user.species_unlocked ?? 0}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Most Spotted</div>
          <div className="metric-value">{personalStats.mostSpotted}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Top Location</div>
          <div className="metric-value">{personalStats.topLocation}</div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <nav className="profile-tabs" aria-label="Profile sections">
        <button
          type="button"
          className={`profile-tab ${activeTab === 'sightings' ? 'active' : ''}`}
          onClick={() => setActiveTab('sightings')}
        >
          Sightings ({sightings.length})
        </button>
        <button
          type="button"
          className={`profile-tab ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          Profile
        </button>
        <button
          type="button"
          className={`profile-tab ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          Security
        </button>
      </nav>

      {/* TAB 1: SIGHTINGS */}
      {activeTab === 'sightings' && (
        <section className="profile-panel">
          <div className="profile-panel-header">
            <h3>My Sightings</h3>
            {sightings.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={handleExportCsv}
              >
                Export CSV
              </button>
            )}
          </div>

          {sightings.length > 0 && (
            <div className="sightings-toolbar">
              <input
                type="text"
                className="profile-input"
                placeholder="Search bird, city, or state..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, minWidth: '180px' }}
              />
              <select
                className="profile-input"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                style={{ width: 'auto' }}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
          )}

          {sightingsError && <div className="auth-error">{sightingsError}</div>}

          {loadingSightings ? (
            <p className="profile-email">Loading sightings...</p>
          ) : sightings.length === 0 ? (
            <p className="profile-email">
              No sightings logged yet. Once you identify a bird, it will appear
              here.
            </p>
          ) : filteredSightings.length === 0 ? (
            <p className="profile-email">No sightings match your search.</p>
          ) : (
            <div className="sightings-table">
              {filteredSightings.map((s) => {
                const spKey = s.species_id ?? s.common_name;
                const spCount = speciesCounts[spKey]?.count || 1;
                const isFirstSpot = firstSightingIds.has(s.sighting_id);

                return (
                  <div key={s.sighting_id} className="sighting-row">
                    <div className="sighting-row-left">
                      {s.image_path && (
                        <img
                          src={s.image_path}
                          alt={s.common_name || 'Bird'}
                          className="sighting-row-thumb"
                        />
                      )}

                      <div>
                        <div className="sighting-title-row">
                          <strong>
                            {s.common_name || `Species #${s.species_id}`}
                          </strong>
                          {isFirstSpot && (
                            <span className="badge-first">First Spot</span>
                          )}
                          {spCount > 1 && (
                            <span className="badge-repeat">×{spCount}</span>
                          )}
                        </div>
                        <div className="sighting-sub">
                          {[s.city, s.state].filter(Boolean).join(', ') ||
                            'Unknown location'}{' '}
                          •{' '}
                          {s.observed_at
                            ? new Date(s.observed_at).toLocaleDateString()
                            : 'No date'}
                        </div>
                      </div>
                    </div>

                    {editingId === s.sighting_id ? (
                      <div className="sighting-row-actions">
                        <input
                          type="text"
                          className="profile-input"
                          placeholder="City"
                          value={editForm.city}
                          onChange={(e) =>
                            setEditForm({ ...editForm, city: e.target.value })
                          }
                          style={{ width: '110px' }}
                        />
                        <input
                          type="text"
                          className="profile-input"
                          placeholder="State"
                          value={editForm.state}
                          onChange={(e) =>
                            setEditForm({ ...editForm, state: e.target.value })
                          }
                          style={{ width: '110px' }}
                        />
                        <input
                          type="date"
                          className="profile-input"
                          value={editForm.observed_at}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              observed_at: e.target.value,
                            })
                          }
                          style={{ width: '140px' }}
                        />
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => handleUpdateSighting(s.sighting_id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="sighting-row-actions">
                        {confirmDeleteSightingId === s.sighting_id ? (
                          <>
                            <button
                              type="button"
                              className="btn-danger"
                              onClick={() =>
                                handleDeleteSighting(s.sighting_id)
                              }
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => setConfirmDeleteSightingId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => startEdit(s)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-danger-outline"
                              onClick={() =>
                                setConfirmDeleteSightingId(s.sighting_id)
                              }
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PROFILE SETTINGS */}
      {activeTab === 'profile' && (
        <section className="profile-panel">
          <div className="profile-panel-header">
            <h3>Profile Settings</h3>
          </div>

          {error && <div className="auth-error">{error}</div>}
          {message && <div className="auth-success">{message}</div>}

          <form onSubmit={handleSave} className="profile-form">
            <div className="profile-field">
              <label>Avatar</label>
              <div className="avatar-picker-row">
                {AVATAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    className={`avatar-option-btn ${
                      selectedAvatar === opt.id ? 'selected' : ''
                    }`}
                    onClick={() => handleAvatarSelect(opt.id)}
                  >
                    {opt.emoji || userInitial}
                  </button>
                ))}
              </div>
            </div>

            <div className="profile-field">
              <label htmlFor="username-input">Username</label>
              <input
                id="username-input"
                type="text"
                className="profile-input"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                maxLength={50}
                required
              />
            </div>

            <label className="profile-checkbox-row">
              <input
                type="checkbox"
                checked={sharePublicMap}
                onChange={(e) => setSharePublicMap(e.target.checked)}
              />
              Share anonymous pins on public map
            </label>

            <div>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: SECURITY */}
      {activeTab === 'security' && (
        <section className="profile-panel">
          <div className="profile-panel-header">
            <h3>Change Password</h3>
          </div>

          {pwError && <div className="auth-error">{pwError}</div>}
          {pwMessage && <div className="auth-success">{pwMessage}</div>}

          <form onSubmit={handlePasswordSubmit} className="profile-form">
            <div className="profile-field">
              <label htmlFor="current-pw">Current password</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  id="current-pw"
                  type={showCurrentPw ? 'text' : 'password'}
                  className="profile-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowCurrentPw((prev) => !prev)}
                >
                  {showCurrentPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="profile-field">
              <label htmlFor="new-pw">New password (min 8 characters)</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  id="new-pw"
                  type={showNewPw ? 'text' : 'password'}
                  className="profile-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowNewPw((prev) => !prev)}
                >
                  {showNewPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div>
              <button type="submit" className="btn-primary" disabled={savingPw}>
                {savingPw ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>

          {/* Single solid red button that opens the confirmation popup */}
          <div className="danger-zone-single">
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                setDeleteError('');
                setConfirmDelete(true);
              }}
            >
              Delete account
            </button>
          </div>

          {/* Delete Account Confirmation Popup Modal */}
          {confirmDelete && (
            <div
              className="modal-backdrop"
              onClick={() => !deleting && setConfirmDelete(false)}
            >
              <div
                className="modal-card"
                onClick={(e) => e.stopPropagation()}
              >
                <h3>Delete account?</h3>
                <p className="modal-text">
                  This action is <strong>permanent</strong> and cannot be
                  undone. Deleting your account will remove:
                </p>
                <ul className="modal-list">
                  <li>Your profile ({user.username}) and login credentials</li>
                  <li>All logged sightings ({user.total_sightings ?? 0})</li>
                  <li>
                    Your unlocked species progress ({user.species_unlocked ?? 0})
                  </li>
                </ul>

                {deleteError && <div className="auth-error">{deleteError}</div>}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleDeleteAccount}
                    disabled={deleting}
                  >
                    {deleting ? 'Deleting...' : 'Yes, delete account'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}