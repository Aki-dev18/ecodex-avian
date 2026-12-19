import { useState, useRef } from 'react';

export default function BirdUpload() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsFailed, setGpsFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [predictions, setPredictions] = useState([]);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const gpsPromiseRef = useRef(null);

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
    const selected = e.target.files[0];
    if (!selected) return;

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setPredictions([]);
    setStatus('');

    // Reset old coordinates and automatically capture fresh GPS for this photo
    setLatitude('');
    setLongitude('');
    captureGPS().catch(() => {});
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setStatus('Please take or select a bird photo first.');
      return;
    }

    let lat = latitude;
    let lng = longitude;

    // If GPS is still locking in the background, wait for it automatically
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

    try {
      setStatus('Analyzing photo...');
      setPredictions([]);

      const res = await fetch('/api/sightings/identify', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Identification failed');

      setPredictions(data.predictions || []);
      setStatus(
        `Top 3 matches found (Location: ${data.location.latitude}, ${data.location.longitude}):`
      );
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  };

  return (
    <form onSubmit={handleUpload} style={{ padding: '24px', maxWidth: '480px', margin: '0 auto' }}>
      <h2>Identify a Bird</h2>

      {/* Hidden inputs: rear camera vs gallery */}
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

      {/* Camera & Gallery Buttons */}
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '12px' }}>
        <button type="button" onClick={() => cameraInputRef.current.click()}>
          📷 Take Photo
        </button>
        <button type="button" onClick={() => galleryInputRef.current.click()}>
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

      {/* Automatic GPS Status (manual inputs only appear if GPS fails) */}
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

      {/* Submit Button */}
      {file && (
        <div>
          <button type="submit" style={{ marginTop: '16px' }}>
            Upload & Identify
          </button>
        </div>
      )}

      {status && <p>{status}</p>}

      {predictions.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {predictions.map((item) => (
            <li key={item.rank} style={{ marginBottom: '8px' }}>
              <strong>#{item.rank}:</strong> {item.species} ({item.confidence}%)
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}