import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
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

// Upload photo and run Python bird classifier
app.post('/api/sightings/identify', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No photo uploaded.' });
  }

  const latitude = req.body.latitude ? parseFloat(req.body.latitude) : null;
  const longitude = req.body.longitude ? parseFloat(req.body.longitude) : null;
  console.log('Received GPS:', { latitude, longitude });

  const scriptPath = path.join(__dirname, '../ml-engine/predict.py');
  const pythonPath = process.env.PYTHON_PATH || 'python';
  const pythonProcess = spawn(pythonPath, [scriptPath, req.file.path]);

  pythonProcess.on('error', (err) => {
    console.error('Failed to start Python:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: `Failed to start Python: ${err.message}` });
    }
  });

  let stdoutData = '';
  let stderrData = '';

  pythonProcess.stdout.on('data', (chunk) => {
    stdoutData += chunk.toString();
  });

  pythonProcess.stderr.on('data', (chunk) => {
    stderrData += chunk.toString();
  });

  pythonProcess.on('close', (code) => {
    if (code !== 0) {
      console.error('Python error:', stderrData || stdoutData);
      return res.status(500).json({ error: 'Bird classification failed.' });
    }

    try {
      const predictions = JSON.parse(stdoutData.trim());
      res.json({
        message: 'Identification complete',
        filename: req.file.filename,
        location: { latitude, longitude },
        predictions,
      });
    } catch (parseErr) {
      console.error('Failed to parse Python output:', stdoutData);
      res.status(500).json({ error: 'Invalid response from ML engine.' });
    }
  });
});

// Save identified sighting to MySQL
app.post('/api/sightings', async (req, res) => {
  const { user_id = 1, species_name, image_path, confidence_score, latitude, longitude } = req.body;

  if (!species_name || !image_path || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'Missing required sighting fields.' });
  }

  try {
    const [existing] = await pool.query(
      'SELECT species_id FROM Species WHERE LOWER(common_name) = LOWER(?)',
      [species_name]
    );

    let speciesId;
    if (existing.length > 0) {
      speciesId = existing[0].species_id;
    } else {
      const [insertSpecies] = await pool.query(
        'INSERT INTO Species (common_name, scientific_name) VALUES (?, ?)',
        [species_name, 'Pending']
      );
      speciesId = insertSpecies.insertId;
    }

    const [result] = await pool.query(
      `INSERT INTO Sightings (user_id, species_id, image_path, confidence_score, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [user_id, speciesId, image_path, confidence_score, latitude, longitude]
    );

    res.status(201).json({
      message: 'Sighting saved to database!',
      sighting_id: result.insertId,
      species_id: speciesId,
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: 'Failed to save sighting to database.' });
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