import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';
import pool from './config/db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed.'));
  },
});

// Normalize common Malaysian state aliases so geocoder labels match State_Bird_Info
const MALAYSIA_STATE_ALIASES = {
  penang: 'Pulau Pinang',
  'pulau pinang': 'Pulau Pinang',
  malacca: 'Melaka',
  melaka: 'Melaka',
  'kuala lumpur': 'Wilayah Persekutuan Kuala Lumpur',
  'wp kuala lumpur': 'Wilayah Persekutuan Kuala Lumpur',
  'wilayah persekutuan kuala lumpur': 'Wilayah Persekutuan Kuala Lumpur',
  labuan: 'Wilayah Persekutuan Labuan',
  'wp labuan': 'Wilayah Persekutuan Labuan',
  'wilayah persekutuan labuan': 'Wilayah Persekutuan Labuan',
  putrajaya: 'Wilayah Persekutuan Putrajaya',
  'wp putrajaya': 'Wilayah Persekutuan Putrajaya',
  'wilayah persekutuan putrajaya': 'Wilayah Persekutuan Putrajaya',
};

function normalizeMalaysiaState(rawState) {
  const cleaned = String(rawState || '').trim();
  if (!cleaned) return '';
  const key = cleaned.toLowerCase();
  return MALAYSIA_STATE_ALIASES[key] || cleaned;
}

// Upload and identify bird photo using ml-engine/predict.py
app.post('/api/sightings/identify', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No photo uploaded.' });
    }

    const pythonCmd = process.env.PYTHON_BIN || 'python';
    const scriptPath = path.join(__dirname, '..', 'ml-engine', 'predict.py');
    const imagePath = req.file.path;

    const stdout = await new Promise((resolve, reject) => {
      const proc = spawn(pythonCmd, [scriptPath, imagePath], { windowsHide: true });
      let out = '';
      let errOut = '';

      proc.stdout.on('data', (chunk) => {
        out += chunk.toString();
      });
      proc.stderr.on('data', (chunk) => {
        errOut += chunk.toString();
      });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(errOut.trim() || `Python exited with code ${code}`));
        } else {
          resolve(out.trim());
        }
      });
    });

    const parsed = JSON.parse(stdout);
    if (parsed?.error) {
      return res.status(500).json({ error: parsed.error });
    }

    res.json({
      filename: req.file.filename,
      predictions: parsed,
    });
  } catch (err) {
    console.error('Identify error:', err);
    res.status(500).json({ error: 'Failed to identify bird photo.' });
  }
});

// Fetch species details and Bird_Info depth card by common name
app.get('/api/bird-info/:species_name', async (req, res) => {
  try {
    const speciesName = decodeURIComponent(req.params.species_name || '').trim();
    if (!speciesName) {
      return res.status(400).json({ error: 'Species name is required.' });
    }

    const [rows] = await pool.query(
      `
      SELECT
        sp.species_id,
        sp.common_name,
        sp.scientific_name,
        sp.conservation_status,
        sp.description,
        bi.etymology,
        bi.living_conditions,
        bi.common_states,
        bi.conservation_notes
      FROM Species sp
      LEFT JOIN Bird_Info bi ON sp.species_id = bi.species_id
      WHERE LOWER(sp.common_name) = LOWER(?)
      LIMIT 1
      `,
      [speciesName]
    );

    if (rows.length === 0) {
      return res.json({
        found: false,
        common_name: speciesName,
        scientific_name: null,
        conservation_status: null,
        description: null,
        etymology: null,
        living_conditions: null,
        common_states: null,
        conservation_notes: null,
      });
    }

    res.json({ found: true, ...rows[0] });
  } catch (err) {
    console.error('Bird info query error:', err);
    res.status(500).json({ error: 'Failed to load bird info.' });
  }
});

// Fetch anonymous community sightings from other users within an optional radius
app.get('/api/sightings/community', async (req, res) => {
  try {
    let tokenUserId = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ') && process.env.JWT_SECRET) {
      try {
        const payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
        const subId = Number(payload?.sub ?? payload?.user_id);
        if (Number.isInteger(subId) && subId > 0) {
          tokenUserId = subId;
        }
      } catch {
        return res.status(401).json({ error: 'Invalid or expired authentication token.' });
      }
    }

    const queryUserId = Number(req.query.current_user_id ?? req.query.user_id);
    const currentUserId =
      tokenUserId ?? (Number.isInteger(queryUserId) && queryUserId > 0 ? queryUserId : 0);

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radiusKm = Math.min(Math.max(Number(req.query.radius_km) || 5, 0.5), 100);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

    let distanceSelect = 'NULL AS distance_km';
    let havingSql = '';
    const params = [];

    if (hasCoords) {
      distanceSelect = `
        (6371 * ACOS(
          LEAST(1, GREATEST(-1,
            COS(RADIANS(?)) * COS(RADIANS(s.latitude)) *
            COS(RADIANS(s.longitude) - RADIANS(?)) +
            SIN(RADIANS(?)) * SIN(RADIANS(s.latitude))
          ))
        )) AS distance_km
      `;
      params.push(lat, lng, lat);
      havingSql = 'HAVING distance_km <= ?';
    }

    params.push(currentUserId);
    if (hasCoords) {
      params.push(radiusKm);
    }

    // Return only species and location fields so community pins stay anonymous
    const [rows] = await pool.query(
      `
      SELECT
        s.sighting_id,
        sp.common_name,
        s.latitude,
        s.longitude,
        s.city,
        s.state,
        ${distanceSelect}
      FROM Sightings s
      JOIN Species sp ON s.species_id = sp.species_id
      WHERE s.user_id != ?
      ${havingSql}
      ORDER BY distance_km ASC
      LIMIT 100
      `,
      params
    );

    res.json(rows);
  } catch (err) {
    console.error('Community sightings query error:', err);
    res.status(500).json({ error: 'Failed to load community sightings.' });
  }
});

app.get('/api/sightings', async (req, res) => {
  try {
    const userId = Number(req.query.user_id);
    const params = [];
    let whereSql = '';

    if (Number.isInteger(userId) && userId > 0) {
      whereSql = 'WHERE s.user_id = ?';
      params.push(userId);
    }

    const [rows] = await pool.query(
      `
      SELECT
        s.sighting_id,
        s.user_id,
        s.image_path,
        sp.common_name,
        sp.scientific_name,
        sp.conservation_status,
        s.confidence_score,
        s.latitude,
        s.longitude,
        s.city,
        s.state,
        DATE_FORMAT(s.observed_at, '%Y-%m-%d %H:%i:%s') AS observed_at
      FROM Sightings s
      JOIN Species sp ON s.species_id = sp.species_id
      ${whereSql}
      ORDER BY s.observed_at DESC
      `,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error('Database query error:', err);
    res.status(500).json({ error: 'Failed to fetch sightings from MySQL' });
  }
});

app.post('/api/sightings', async (req, res) => {
  const {
    user_id,
    species_name,
    scientific_name,
    image_path,
    confidence_score,
    latitude,
    longitude,
    city: bodyCity,
    state: bodyState,
    observed_at,
  } = req.body;

  // Prefer authenticated user ID from Bearer token if provided
  let tokenUserId = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ') && process.env.JWT_SECRET) {
    try {
      const payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
      const subId = Number(payload?.sub ?? payload?.user_id);
      if (Number.isInteger(subId) && subId > 0) {
        tokenUserId = subId;
      }
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  }

  const bodyUserId = Number(user_id);
  const resolvedUserId = tokenUserId ?? bodyUserId;

  if (!Number.isInteger(resolvedUserId) || resolvedUserId <= 0) {
    return res.status(400).json({ error: 'Valid authenticated user_id is required.' });
  }

  if (tokenUserId && Number.isInteger(bodyUserId) && bodyUserId > 0 && bodyUserId !== tokenUserId) {
    return res.status(403).json({ error: 'user_id does not match authenticated user.' });
  }

  if (!species_name || !image_path || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'Missing required sighting fields.' });
  }

  // Validate optional manual sighting date (YYYY-MM-DD or YYYY-MM-DD HH:MM:SS)
  let normalizedObservedAt = null;
  if (observed_at) {
    const rawDate = String(observed_at).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      normalizedObservedAt = `${rawDate} 12:00:00`;
    } else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(rawDate)) {
      const cleaned = rawDate.replace('T', ' ');
      normalizedObservedAt = cleaned.length === 16 ? `${cleaned}:00` : cleaned;
    } else {
      return res.status(400).json({ error: 'Invalid observed_at date format.' });
    }
  }

  let city = bodyCity ? String(bodyCity).trim() : '';
  let state = bodyState ? normalizeMalaysiaState(bodyState) : '';

  // Only reverse-geocode missing city/state fields so manual selections are preserved
  if (!city || !state) {
    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
        { headers: { 'User-Agent': 'EcoDex-Avian/1.0' } }
      );
      if (geoRes.ok) {
        const geo = await geoRes.json();
        const addr = geo.address || {};
        if (!city) {
          city = addr.city || addr.town || addr.village || addr.county || '';
        }
        if (!state && addr.state) {
          state = normalizeMalaysiaState(addr.state);
        }
      }
    } catch {}
  }

  city = city || 'Unknown City';
  state = state || 'Unknown State';

  try {
    const [existing] = await pool.query(
      'SELECT species_id, scientific_name FROM Species WHERE LOWER(common_name) = LOWER(?)',
      [species_name]
    );

    let speciesId;
    if (existing.length > 0) {
      speciesId = existing[0].species_id;
      if (scientific_name && existing[0].scientific_name === 'Pending') {
        await pool.query(
          'UPDATE Species SET scientific_name = ? WHERE species_id = ?',
          [scientific_name, speciesId]
        );
      }
    } else {
      const [insertSpecies] = await pool.query(
        'INSERT INTO Species (common_name, scientific_name) VALUES (?, ?)',
        [species_name, scientific_name || 'Unverified']
      );
      speciesId = insertSpecies.insertId;
    }

    const [result] = await pool.query(
      `INSERT INTO Sightings (user_id, species_id, image_path, confidence_score, latitude, longitude, city, state, observed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
      [resolvedUserId, speciesId, image_path, confidence_score, latitude, longitude, city, state, normalizedObservedAt]
    );

    res.status(201).json({
      message: 'Sighting saved to database!',
      sighting_id: result.insertId,
      species_id: speciesId,
      user_id: resolvedUserId,
      city,
      state,
      observed_at: normalizedObservedAt,
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: 'Failed to save sighting to database.' });
  }
});

// Fetch state-level avian summary for the map's (i) popup
app.get('/api/state-info/:state_name', async (req, res) => {
  try {
    const decoded = decodeURIComponent(req.params.state_name || '').trim();
    if (!decoded) {
      return res.status(400).json({ error: 'State name is required.' });
    }

    const normalized = normalizeMalaysiaState(decoded);
    const [rows] = await pool.query(
      `
      SELECT
        state_name,
        living_conditions_summary,
        common_birds_summary,
        updated_at
      FROM State_Bird_Info
      WHERE LOWER(state_name) = LOWER(?) OR LOWER(state_name) = LOWER(?)
      LIMIT 1
      `,
      [normalized, decoded]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: `No state bird info found for "${decoded}".` });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error('State info query error:', err);
    res.status(500).json({ error: 'Failed to load state bird info.' });
  }
});

app.get('/api/species', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        species_id AS speciesID,
        common_name AS commonName,
        scientific_name AS scientificName,
        conservation_status,
        description
      FROM Species
      ORDER BY common_name ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Species query error:', err);
    res.status(500).json({ error: 'Failed to load species' });
  }
});

app.get('/api/user_dex/:user_id', async (req, res) => {
  try {
    const requestedId = Number(req.params.user_id);
    const [rows] = await pool.query(
      `SELECT
        user_id AS userID,
        species_id AS speciesID,
        MIN(observed_at) AS firstCaught,
        COUNT(*) AS sightingCount
      FROM Sightings
      WHERE user_id = ? AND species_id IS NOT NULL
      GROUP BY user_id, species_id`,
      [requestedId]
    );
    res.json(rows);
  } catch (err) {
    console.error('User dex query error:', err);
    res.status(500).json({ error: 'Failed to load user dex' });
  }
});

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  try {
    const conn = await pool.getConnection();
    console.log('MySQL connected successfully.');
    conn.release();

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`EcoDex API server running on http://localhost:${PORT}`);
    });

    server.on('error', (err) => console.error('Server error:', err));
  } catch (err) {
    console.error('Startup failed:', err);
    process.exit(1);
  }
}

start();