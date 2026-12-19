import { useState, useRef } from 'react';

export default function BirdUpload() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [status, setStatus] = useState('');
  const [predictions, setPredictions] = useState([]);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }

    setGpsStatus('Getting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setGpsStatus('GPS captured!');
      },
      (error) => {
        setGpsStatus(`Could not get GPS (${error.message}). You can enter it manually.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setPredictions([]);
    setStatus('');

    // Auto-capture GPS when a user snaps/picks a photo if not already set
    if (!latitude || !longitude) {
      handleGetLocation();
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setStatus('Please take or select a bird photo first.');
      return;
    }
    if (!latitude || !longitude) {
      setStatus('Please capture your GPS location (or enter coordinates) first.');
      return;
    }

    const formData = new FormData();
    formData.append('photo', file);
    formData.append('latitude', latitude);
    formData.append('longitude', longitude);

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

      {/* Hidden inputs: one forces rear camera, one opens gallery/files */}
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

      {/* Visible Camera & Gallery Buttons */}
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

      {/* GPS Capture Section */}
      <div style={{ marginTop: '16px' }}>
        <button type="button" onClick={handleGetLocation}>
          Get Current GPS
        </button>
        {gpsStatus && <p style={{ margin: '6px 0' }}>{gpsStatus}</p>}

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
      </div>

      {/* Submit Button */}
      <div>
        <button type="submit" style={{ marginTop: '16px' }}>
          Upload & Identify
        </button>
      </div>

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