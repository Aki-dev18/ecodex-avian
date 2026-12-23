//import react hooks, auth context, and authentication stylesheet
import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

//canonical Malaysian states & federal territories with offline-safe fallback coordinates
const MALAYSIA_STATES = [
  { name: 'Johor', defaultCity: 'Johor Bahru', lat: 1.4927, lng: 103.7414 },
  { name: 'Kedah', defaultCity: 'Alor Setar', lat: 6.1184, lng: 100.3685 },
  { name: 'Kelantan', defaultCity: 'Kota Bharu', lat: 6.1254, lng: 102.2381 },
  { name: 'Melaka', defaultCity: 'Melaka City', lat: 2.1896, lng: 102.2501 },
  { name: 'Negeri Sembilan', defaultCity: 'Seremban', lat: 2.7258, lng: 101.9424 },
  { name: 'Pahang', defaultCity: 'Kuantan', lat: 3.8126, lng: 103.3256 },
  { name: 'Perak', defaultCity: 'Ipoh', lat: 4.5975, lng: 101.0901 },
  { name: 'Perlis', defaultCity: 'Kangar', lat: 6.4449, lng: 100.2048 },
  { name: 'Pulau Pinang', defaultCity: 'George Town', lat: 5.4141, lng: 100.3288 },
  { name: 'Sabah', defaultCity: 'Kota Kinabalu', lat: 5.9804, lng: 116.0735 },
  { name: 'Sarawak', defaultCity: 'Kuching', lat: 1.5533, lng: 110.3592 },
  { name: 'Selangor', defaultCity: 'Shah Alam', lat: 3.0738, lng: 101.5183 },
  { name: 'Terengganu', defaultCity: 'Kuala Terengganu', lat: 5.3117, lng: 103.1324 },
  { name: 'Wilayah Persekutuan Kuala Lumpur', defaultCity: 'Kuala Lumpur', lat: 3.1390, lng: 101.6869 },
  { name: 'Wilayah Persekutuan Labuan', defaultCity: 'Labuan', lat: 5.2831, lng: 115.2308 },
  { name: 'Wilayah Persekutuan Putrajaya', defaultCity: 'Putrajaya', lat: 2.9264, lng: 101.6964 },
];

//get today's local date in YYYY-MM-DD format for the date picker
function getTodayDateString() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

//extract numeric user id from jwt payload safely
function getTokenUserId(token) {
  if (!token) return null;
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized));
    const subId = Number(payload?.sub ?? payload?.user_id);
    return Number.isInteger(subId) && subId > 0 ? subId : null;
  } catch {
    return null;
  }
}

//parse fetch responses as json while surfacing readable errors
async function parseJsonSafe(res, fallbackLabel) {
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`${fallbackLabel} returned non-JSON (${res.status}).`);
  }
  if (!res.ok) {
    throw new Error(data.error || `${fallbackLabel} failed (${res.status}).`);
  }
  return data;
}

export default function BirdUpload({ onSightingSaved }) {
  //get authenticated user and token for api requests
  const { user, token } = useAuth();
  const tokenUserId = getTokenUserId(token);
  const currentUserId = tokenUserId ?? user?.user_id ?? user?.id ?? null;

  //track selected photo, mode ('camera' | 'gallery'), preview, and gps state
  const [file, setFile] = useState(null);
  const [scanMode, setScanMode] = useState(null);
  const [preview, setPreview] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsFailed, setGpsFailed] = useState(false);

  //track identification results, Bird_Info depth card, and saving states
  const [status, setStatus] = useState('');
  const [topMatch, setTopMatch] = useState(null);
  const [uploadedFilename, setUploadedFilename] = useState('');
  const [birdInfo, setBirdInfo] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  //track optional manual logging form state (Gallery / Scanner-Only Mode)
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualState, setManualState] = useState('Pulau Pinang');
  const [manualLocation, setManualLocation] = useState('');
  const [manualDate, setManualDate] = useState(getTodayDateString);
  const [isManualSaving, setIsManualSaving] = useState(false);
  const [isManuallySaved, setIsManuallySaved] = useState(false);

  //track desktop breakpoint so form, buttons, and labels scale up on laptops
  const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= 768);

  //store refs for hidden file inputs and pending gps lookup
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const gpsPromiseRef = useRef(null);

  const todayStr = getTodayDateString();

  //listen for viewport changes to keep desktop sizing responsive
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  //revoke temporary object url when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  //capture current gps coordinates (Live Field Mode only)
  const captureGPS = () => {
    const promise = new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        setGpsFailed(true);
        setGpsStatus('Geolocation is not supported by your browser.');
        reject(new Error('Geolocation not supported'));
        return;
      }

      setGpsFailed(false);
      setGpsStatus('📍 Capturing live GPS location...');

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude.toFixed(6),
            lng: position.coords.longitude.toFixed(6),
          };
          setLatitude(coords.lat);
          setLongitude(coords.lng);
          setGpsStatus(`📍 Live GPS captured (${coords.lat}, ${coords.lng})`);
          resolve(coords);
        },
        (error) => {
          setGpsFailed(true);
          setGpsStatus(`Could not auto-capture GPS (${error.message}). Enter manually:`);
          reject(error);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    gpsPromiseRef.current = promise;
    return promise;
  };

  //fetch Bird_Info depth card data for a predicted species name
  const fetchBirdInfo = async (speciesName) => {
    try {
      const res = await fetch(`/api/bird-info/${encodeURIComponent(speciesName)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };

  //update preview and mode when user snaps a photo or selects from gallery
  const handleFileChange = (e, mode) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (preview) URL.revokeObjectURL(preview);
    setFile(selected);
    setScanMode(mode);
    setPreview(URL.createObjectURL(selected));

    //reset previous scan & manual log state
    setTopMatch(null);
    setUploadedFilename('');
    setBirdInfo(null);
    setStatus('');
    setSaveStatus('');
    setShowManualForm(false);
    setIsManuallySaved(false);
    setManualLocation('');
    setManualDate(getTodayDateString());
    setLatitude('');
    setLongitude('');
    setGpsFailed(false);
    gpsPromiseRef.current = null;

    if (mode === 'camera') {
      //Live Field Mode: capture real-time GPS automatically
      captureGPS().catch(() => {});
    } else {
      //Scanner-Only Mode: do NOT grab current GPS or auto-log
      setGpsStatus('🔍 Scanner-Only Mode — Photo will be identified without auto-logging.');
    }
  };

  //run predict.py + fetch Bird_Info; auto-save only in Live Field Mode
  const handleUpload = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!file) {
      setStatus('Please take or select a bird photo first.');
      return;
    }

    const isLiveField = scanMode === 'camera';

    if (isLiveField && !currentUserId) {
      setStatus('Please sign in before logging a live sighting.');
      return;
    }

    let lat = latitude;
    let lng = longitude;

    if (isLiveField && (!lat || !lng)) {
      try {
        setStatus('Waiting for live GPS location...');
        const coords = await (gpsPromiseRef.current || captureGPS());
        lat = coords.lat;
        lng = coords.lng;
      } catch {
        setStatus('Live GPS is required in Take Photo mode. Allow location access or enter coordinates below.');
        return;
      }
    }

    const formData = new FormData();
    formData.append('photo', file);
    if (isLiveField) {
      formData.append('latitude', lat);
      formData.append('longitude', lng);
    }

    setIsSubmitting(true);
    try {
      setStatus('Analyzing photo...');
      setTopMatch(null);
      setBirdInfo(null);
      setSaveStatus('');
      setShowManualForm(false);
      setIsManuallySaved(false);

      const res = await fetch('/api/sightings/identify', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await parseJsonSafe(res, 'Identification');

      const preds = data.predictions || [];
      if (preds.length === 0) {
        throw new Error('No bird species could be identified.');
      }

      const bestMatch = [...preds].sort((a, b) => b.confidence - a.confidence)[0];
      setTopMatch(bestMatch);
      setUploadedFilename(data.filename || '');
      setStatus('');

      //load Bird_Info depth card (etymology, Malaysia habitats, living conditions)
      const info = await fetchBirdInfo(bestMatch.species);
      setBirdInfo(info);

      if (isLiveField) {
        //Live Field Mode: auto-log immediately with live GPS & current timestamp
        setSaveStatus('Auto-logging live sighting...');
        const saveRes = await fetch('/api/sightings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            user_id: currentUserId,
            species_name: bestMatch.species,
            scientific_name: bestMatch.scientific_name || info?.scientific_name,
            image_path: `uploads/${data.filename}`,
            confidence_score: bestMatch.confidence,
            latitude: parseFloat(lat),
            longitude: parseFloat(lng),
          }),
        });
        await parseJsonSafe(saveRes, 'Saving sighting');

        setSaveStatus('✅ Live sighting auto-logged to database');
        onSightingSaved?.();
      } else {
        //Scanner-Only Mode: do NOT auto-save
        setSaveStatus('ℹ️ Scanner-Only Mode: Not saved to the map.');
      }
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  //handle optional manual sighting submission in Gallery / Scanner-Only Mode
  const handleManualSave = async () => {
    if (isManualSaving || isManuallySaved || !topMatch) return;

    if (!currentUserId) {
      setSaveStatus('Please sign in before logging a sighting.');
      return;
    }

    const selectedStateObj = MALAYSIA_STATES.find((s) => s.name === manualState);
    if (!selectedStateObj) {
      setSaveStatus('Please select a valid Malaysian state.');
      return;
    }

    if (!manualDate) {
      setSaveStatus('Please pick the date you saw this bird.');
      return;
    }

    const cityToSave = manualLocation.trim() || selectedStateObj.defaultCity;

    setIsManualSaving(true);
    try {
      setSaveStatus('Saving manual sighting...');
      const saveRes = await fetch('/api/sightings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          user_id: currentUserId,
          species_name: topMatch.species,
          scientific_name: topMatch.scientific_name || birdInfo?.scientific_name,
          image_path: `uploads/${uploadedFilename}`,
          confidence_score: topMatch.confidence,
          latitude: selectedStateObj.lat,
          longitude: selectedStateObj.lng,
          city: cityToSave,
          state: selectedStateObj.name,
          observed_at: manualDate,
        }),
      });
      await parseJsonSafe(saveRes, 'Manual sighting');

      setIsManuallySaved(true);
      setShowManualForm(false);
      setSaveStatus(`✅ Logged manually (${cityToSave}, ${selectedStateObj.name} on ${manualDate})`);
      onSightingSaved?.();
    } catch (err) {
      setSaveStatus(`Error: ${err.message}`);
    } finally {
      setIsManualSaving(false);
    }
  };

  const hasDepthDetails =
    birdInfo &&
    (birdInfo.etymology ||
      birdInfo.common_states ||
      birdInfo.living_conditions ||
      birdInfo.conservation_notes);

  return (
    <form
      onSubmit={handleUpload}
      style={{
        padding: isDesktop ? '36px 32px' : '24px',
        maxWidth: isDesktop ? '680px' : '480px',
        width: '100%',
        margin: '0 auto',
        textAlign: 'center',
      }}
    >
      {/*render section heading with larger desktop scale*/}
      <h2
        style={{
          textAlign: 'center',
          marginTop: 0,
          fontSize: isDesktop ? '2rem' : '1.4rem',
        }}
      >
        Bird Identifier
      </h2>

      {/*hidden file inputs for live camera capture vs gallery scanner*/}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => handleFileChange(e, 'camera')}
        style={{ display: 'none' }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleFileChange(e, 'gallery')}
        style={{ display: 'none' }}
      />

      {/*render primary two-mode action buttons*/}
      <div
        className="upload-btn-row"
        style={{
          gap: isDesktop ? '14px' : '10px',
        }}
      >
        <button
          type="button"
          className="auth-button upload-action-btn"
          disabled={isSubmitting}
          onClick={() => {
            if (cameraInputRef.current) cameraInputRef.current.value = '';
            cameraInputRef.current?.click();
          }}
          style={{
            padding: isDesktop ? '14px 20px' : undefined,
            fontSize: isDesktop ? '1.08rem' : undefined,
          }}
        >
          📷 Take Photo
        </button>
        <button
          type="button"
          className="auth-button upload-action-btn"
          disabled={isSubmitting}
          onClick={() => {
            if (galleryInputRef.current) galleryInputRef.current.value = '';
            galleryInputRef.current?.click();
          }}
          style={{
            padding: isDesktop ? '14px 20px' : undefined,
            fontSize: isDesktop ? '1.08rem' : undefined,
          }}
        >
          🖼️ Choose from Gallery
        </button>
      </div>

      {/*render active mode indicator*/}
      {scanMode && (
        <p
          style={{
            margin: isDesktop ? '12px 0 0' : '10px 0 0',
            fontSize: isDesktop ? '0.95rem' : '0.85rem',
            opacity: 0.85,
          }}
        >
          <strong>Mode:</strong>{' '}
          {scanMode === 'camera'
            ? 'Live Field Mode (Auto-GPS & Auto-Log)'
            : 'Scanner-Only Mode (No Auto-Save)'}
        </p>
      )}

      {/*render selected bird photo preview*/}
      {preview && (
        <div>
          <img
            src={preview}
            alt="Selected bird preview"
            style={{
              maxWidth: '100%',
              maxHeight: isDesktop ? '420px' : '320px',
              marginTop: isDesktop ? '18px' : '12px',
              borderRadius: '8px',
            }}
          />
        </div>
      )}

      {/*render gps or scanner mode feedback text*/}
      {gpsStatus && (
        <p
          style={{
            margin: isDesktop ? '16px 0 8px' : '12px 0 6px',
            fontSize: isDesktop ? '1.05rem' : '0.9rem',
          }}
        >
          {gpsStatus}
        </p>
      )}

      {/*render manual coordinate inputs only when live gps fails in Take Photo mode*/}
      {scanMode === 'camera' && gpsFailed && (
        <div style={{ marginTop: '8px', display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <input
            type="number"
            step="any"
            placeholder="Latitude"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            style={{
              width: '45%',
              padding: isDesktop ? '12px 14px' : undefined,
              fontSize: isDesktop ? '1rem' : undefined,
            }}
          />
          <input
            type="number"
            step="any"
            placeholder="Longitude"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            style={{
              width: '45%',
              padding: isDesktop ? '12px 14px' : undefined,
              fontSize: isDesktop ? '1rem' : undefined,
            }}
          />
        </div>
      )}

      {/*render submit button once a photo is selected*/}
      {file && (
        <div>
          <button
            type="submit"
            className="auth-button"
            disabled={isSubmitting}
            style={{
              width: '100%',
              marginTop: isDesktop ? '20px' : '16px',
              padding: isDesktop ? '14px 20px' : undefined,
              fontSize: isDesktop ? '1.08rem' : undefined,
            }}
          >
            {isSubmitting
              ? 'Processing...'
              : scanMode === 'camera'
              ? 'Identify & Log Sighting'
              : 'Scan & Identify Bird'}
          </button>
        </div>
      )}

      {/*render request or validation status message*/}
      {status && (
        <p style={{ fontSize: isDesktop ? '1.05rem' : undefined }}>
          {status}
        </p>
      )}

      {/*render identified bird result + Bird_Info depth card*/}
      {topMatch && (
        <div
          style={{
            marginTop: '16px',
            padding: isDesktop ? '22px' : '16px',
            borderRadius: '10px',
            border: '1px solid #444',
            textAlign: 'left',
          }}
        >
          <div style={{ textAlign: 'center' }}>
            <p
              style={{
                margin: '0 0 6px',
                fontSize: isDesktop ? '1rem' : '0.85rem',
                opacity: 0.8,
              }}
            >
              Identified Bird
            </p>
            <h3 style={{ margin: '0 0 4px', fontSize: isDesktop ? '1.5rem' : undefined }}>
              {topMatch.species}
            </h3>
            {(birdInfo?.scientific_name || topMatch.scientific_name) && (
              <p style={{ margin: '0 0 6px', fontStyle: 'italic', opacity: 0.85 }}>
                {birdInfo?.scientific_name || topMatch.scientific_name}
              </p>
            )}
            <p style={{ margin: '0 0 10px', fontSize: isDesktop ? '1.05rem' : undefined }}>
              Confidence: <strong>{topMatch.confidence}%</strong>
              {birdInfo?.conservation_status ? ` • ${birdInfo.conservation_status}` : ''}
            </p>
          </div>

          {/*Species Depth Card sourced from Bird_Info*/}
          <div
            style={{
              marginTop: '12px',
              paddingTop: '12px',
              borderTop: '1px solid rgba(128, 128, 128, 0.35)',
              fontSize: isDesktop ? '0.98rem' : '0.9rem',
              lineHeight: 1.5,
            }}
          >
            <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
              📚 Species Depth Card
            </p>

            {hasDepthDetails ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {birdInfo.etymology && (
                  <div>
                    <strong>Etymology:</strong> {birdInfo.etymology}
                  </div>
                )}
                {birdInfo.common_states && (
                  <div>
                    <strong>Malaysia Habitats / States:</strong> {birdInfo.common_states}
                  </div>
                )}
                {birdInfo.living_conditions && (
                  <div>
                    <strong>Living Conditions:</strong> {birdInfo.living_conditions}
                  </div>
                )}
                {birdInfo.conservation_notes && (
                  <div>
                    <strong>Conservation Notes:</strong> {birdInfo.conservation_notes}
                  </div>
                )}
              </div>
            ) : (
              <p style={{ margin: 0, opacity: 0.75 }}>
                No Malaysian habitat or etymology notes are recorded in <code>Bird_Info</code> for
                this species yet.
              </p>
            )}
          </div>

          {/*save status feedback*/}
          {saveStatus && (
            <p
              style={{
                margin: '14px 0 0',
                textAlign: 'center',
                fontSize: isDesktop ? '1rem' : '0.9rem',
                fontWeight: 600,
              }}
            >
              {saveStatus}
            </p>
          )}

          {/*optional manual logging trigger for Scanner-Only (Gallery) Mode*/}
          {scanMode === 'gallery' && !isManuallySaved && !showManualForm && (
            <div style={{ marginTop: '14px', textAlign: 'center' }}>
              <button
                type="button"
                className="auth-button"
                onClick={() => setShowManualForm(true)}
                style={{
                  width: '100%',
                  padding: isDesktop ? '12px 18px' : '10px 14px',
                  fontSize: isDesktop ? '1rem' : '0.95rem',
                }}
              >
                📍 Log Sighting Manually
              </button>
            </div>
          )}

          {/*manual sighting location & date form*/}
          {scanMode === 'gallery' && showManualForm && !isManuallySaved && (
            <div
              style={{
                marginTop: '14px',
                paddingTop: '12px',
                borderTop: '1px solid rgba(128, 128, 128, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <p style={{ margin: 0, fontWeight: 700, fontSize: isDesktop ? '1rem' : '0.92rem' }}>
                Where and when did you actually see this bird?
              </p>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.9rem' }}>
                <span>State</span>
                <select
                  value={manualState}
                  onChange={(e) => setManualState(e.target.value)}
                  style={{
                    padding: '10px',
                    borderRadius: '6px',
                    fontSize: isDesktop ? '1rem' : '0.95rem',
                  }}
                >
                  {MALAYSIA_STATES.map((st) => (
                    <option key={st.name} value={st.name}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.9rem' }}>
                <span>Specific Location / City (Optional)</span>
                <input
                  type="text"
                  placeholder="e.g., Kinabalu Park, Batu Maung, KLCC Park"
                  value={manualLocation}
                  onChange={(e) => setManualLocation(e.target.value)}
                  style={{
                    padding: '10px',
                    borderRadius: '6px',
                    fontSize: isDesktop ? '1rem' : '0.95rem',
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.9rem' }}>
                <span>Date Observed</span>
                <input
                  type="date"
                  max={todayStr}
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  style={{
                    padding: '10px',
                    borderRadius: '6px',
                    fontSize: isDesktop ? '1rem' : '0.95rem',
                  }}
                />
              </label>

              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="auth-button"
                  disabled={isManualSaving}
                  onClick={handleManualSave}
                  style={{ flex: 1, padding: '10px 14px' }}
                >
                  {isManualSaving ? 'Saving...' : 'Save Sighting'}
                </button>
                <button
                  type="button"
                  className="auth-button"
                  disabled={isManualSaving}
                  onClick={() => setShowManualForm(false)}
                  style={{ flex: 1, padding: '10px 14px', opacity: 0.8 }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}