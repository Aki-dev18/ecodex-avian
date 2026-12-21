import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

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

export default function BirdUpload() {
  const { user, token } = useAuth();
  const tokenUserId = getTokenUserId(token);
  const currentUserId = tokenUserId ?? user?.user_id ?? user?.id ?? null;

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsFailed, setGpsFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [topMatch, setTopMatch] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const gpsPromiseRef = useRef(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const captureGPS = () => {
    const promise = new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        setGpsFailed(true);
        setGpsStatus('Geolocation is not supported by your browser.');
        reject(new Error('Geolocation not supported'));
        return;
      }

      setGpsFailed(false);
      setGpsStatus('📍 Capturing GPS location...');

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude.toFixed(6),
            lng: position.coords.longitude.toFixed(6),
          };
          setLatitude(coords.lat);
          setLongitude(coords.lng);
          setGpsStatus(`📍 Location captured (${coords.lat}, ${coords.lng})`);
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

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (preview) URL.revokeObjectURL(preview);
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setTopMatch(null);
    setStatus('');
    setSaveStatus('');

    setLatitude('');
    setLongitude('');
    captureGPS().catch(() => {});
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!file) {
      setStatus('Please take or select a bird photo first.');
      return;
    }
    if (!currentUserId) {
      setStatus('Please sign in before saving a sighting.');
      return;
    }

    let lat = latitude;
    let lng = longitude;

    if (!lat || !lng) {
      try {
        setStatus('Waiting for GPS location...');
        const coords = await (gpsPromiseRef.current || captureGPS());
        lat = coords.lat;
        lng = coords.lng;
      } catch {
        setStatus('GPS is required. Please allow location access or enter coordinates below.');
        return;
      }
    }

    const formData = new FormData();
    formData.append('photo', file);
    formData.append('latitude', lat);
    formData.append('longitude', lng);

    setIsSubmitting(true);
    try {
      setStatus('Analyzing photo...');
      setTopMatch(null);
      setSaveStatus('');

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
      setStatus('');

      setSaveStatus('Saving sighting...');
      const saveRes = await fetch('/api/sightings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          user_id: currentUserId,
          species_name: bestMatch.species,
          scientific_name: bestMatch.scientific_name,
          image_path: `uploads/${data.filename}`,
          confidence_score: bestMatch.confidence,
          latitude: parseFloat(lat),
          longitude: parseFloat(lng),
        }),
      });
      const saveData = await parseJsonSafe(saveRes, 'Saving sighting');

      setSaveStatus('✅ Saved to database');
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleUpload}
      style={{ padding: '24px', maxWidth: '480px', margin: '0 auto', textAlign: 'center' }}
    >
      <h2 style={{ textAlign: 'center', marginTop: 0 }}>Bird Identifier</h2>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div className="upload-btn-row">
        <button
          type="button"
          className="auth-button upload-action-btn"
          disabled={isSubmitting}
          onClick={() => cameraInputRef.current.click()}
        >
          📷 Take Photo
        </button>
        <button
          type="button"
          className="auth-button upload-action-btn"
          disabled={isSubmitting}
          onClick={() => galleryInputRef.current.click()}
        >
          🖼️ Choose from Gallery
        </button>
      </div>

      {preview && (
        <div>
          <img
            src={preview}
            alt="Selected bird preview"
            style={{ maxWidth: '100%', maxHeight: '320px', marginTop: '12px', borderRadius: '8px' }}
          />
        </div>
      )}

      {gpsStatus && <p style={{ margin: '12px 0 6px', fontSize: '0.9rem' }}>{gpsStatus}</p>}

      {gpsFailed && (
        <div style={{ marginTop: '8px', display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <input
            type="number"
            step="any"
            placeholder="Latitude"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            style={{ width: '45%' }}
          />
          <input
            type="number"
            step="any"
            placeholder="Longitude"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            style={{ width: '45%' }}
          />
        </div>
      )}

      {file && (
        <div>
          <button
            type="submit"
            className="auth-button"
            disabled={isSubmitting}
            style={{ width: '100%', marginTop: '16px' }}
          >
            {isSubmitting ? 'Processing...' : 'Upload & Identify'}
          </button>
        </div>
      )}

      {status && <p>{status}</p>}

      {topMatch && (
        <div
          style={{
            marginTop: '16px',
            padding: '16px',
            borderRadius: '8px',
            border: '1px solid #444',
          }}
        >
          <p style={{ margin: '0 0 6px', fontSize: '0.85rem', opacity: 0.8 }}>
            Identified Bird
          </p>
          <h3 style={{ margin: '0 0 4px' }}>{topMatch.species}</h3>
          <p style={{ margin: '0 0 10px' }}>Confidence: {topMatch.confidence}%</p>

          {saveStatus && <p style={{ margin: 0 }}>{saveStatus}</p>}
        </div>
      )}
    </form>
  );
}