import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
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

// Auth routes
app.use('/api/auth', authRoutes);

// Upload storage for bird photos
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Serve uploaded bird sighting photos statically for MapView modal
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  },
});

// Fetch all sightings joined with species info (for MapView)
app.get('/api/sightings', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        s.sighting_id,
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
      ORDER BY s.observed_at DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Database query error:', err);
    res.status(500).json({ error: 'Failed to fetch sightings from MySQL' });
  }
});

// Save identified sighting to MySQL
app.post('/api/sightings', async (req, res) => {
  const {
    user_id = 1,
    species_name,
    scientific_name,
    image_path,
    confidence_score,
    latitude,
    longitude,
    city: bodyCity,
    state: bodyState,
  } = req.body;

  if (!species_name || !image_path || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'Missing required sighting fields.' });
  }

  let city = bodyCity || 'Unknown City';
  let state = bodyState || 'Unknown State';

  if (!bodyCity || !bodyState) {
    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
        { headers: { 'User-Agent': 'EcoDex-Avian/1.0' } }
      );
      if (geoRes.ok) {
        const geo = await geoRes.json();
        const addr = geo.address || {};
        city = addr.city || addr.town || addr.village || addr.county || city;
        state = addr.state || state;
      }
    } catch {
      // Keep fallback labels if offline or rate-limited
    }
  }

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
      `INSERT INTO Sightings (user_id, species_id, image_path, confidence_score, latitude, longitude, city, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [user_id, speciesId, image_path, confidence_score, latitude, longitude, city, state]
    );

    res.status(201).json({
      message: 'Sighting saved to database!',
      sighting_id: result.insertId,
      species_id: speciesId,
      city,
      state,
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: 'Failed to save sighting to database.' });
  }
});

// Fetch species catalog for EcoDex modal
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

// Aggregate discovered species for a user from Sightings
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

    server.on('error', (err) => {
      console.error('Server error:', err);
    });
  } catch (err) {
    console.error('Startup failed:', err);
    process.exit(1);
  }
}

start();