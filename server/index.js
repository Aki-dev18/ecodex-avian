require('dotenv').config();

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ecodex_avian',
});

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

app.post('/api/sightings/identify', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No photo uploaded.' });
  }

  const latitude = req.body.latitude ? parseFloat(req.body.latitude) : null;
  const longitude = req.body.longitude ? parseFloat(req.body.longitude) : null;
  console.log('Received GPS:', { latitude, longitude });

  const scriptPath = path.join(__dirname, '../ml-engine/predict.py');
  const pythonPath = process.env.PYTHON_PATH || 'C:\\Users\\usedr\\anaconda3\\python.exe';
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

app.post('/api/sightings', async (req, res) => {
  const { user_id = 1, species_name, image_path, confidence_score, latitude, longitude } = req.body;

  if (!species_name || !image_path || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'Missing required sighting fields.' });
  }

  try {
    const [existing] = await db.query(
      'SELECT species_id FROM Species WHERE LOWER(common_name) = LOWER(?)',
      [species_name]
    );

    let speciesId;
    if (existing.length > 0) {
      speciesId = existing[0].species_id;
    } else {
      const [insertSpecies] = await db.query(
        'INSERT INTO Species (common_name, scientific_name) VALUES (?, ?)',
        [species_name, 'Pending']
      );
      speciesId = insertSpecies.insertId;
    }

    const [result] = await db.query(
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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));