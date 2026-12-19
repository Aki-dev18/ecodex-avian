import { useState } from 'react';

export default function BirdUpload() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [status, setStatus] = useState('');
  const [predictions, setPredictions] = useState([]);

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setPredictions([]);
    setStatus('');
  };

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

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setStatus('Please select a bird photo first.');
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

      const res = await fetch('http://localhost:5000/api/sightings/identify', {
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
    <form onSubmit={handleUpload} style={{ padding: '24px' }}>
      <h2>Identify a Bird</h2>

      {/* Photo Picker */}
      <div>
        <input type="file" accept="image/*" onChange={handleFileChange} />
      </div>

      {preview && (
        <div>
          <img
            src={preview}
            alt="Selected bird preview"
            style={{ maxWidth: '300px', marginTop: '12px' }}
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
          />
          <input
            type="number"
            step="any"
            placeholder="Longitude"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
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