const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const app = express();
app.use(cors());
app.use(express.json());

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
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  },
});

// POST /api/sightings/identify
app.post('/api/sightings/identify', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No photo uploaded.' });
  }

  const latitude = req.body.latitude ? parseFloat(req.body.latitude) : null;
  const longitude = req.body.longitude ? parseFloat(req.body.longitude) : null;
  console.log('Received GPS:', { latitude, longitude });

  const scriptPath = path.join(__dirname, '../ml-engine/predict.py');
  const pythonProcess = spawn('python', [scriptPath, req.file.path]);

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
        location: { latitude, longitude},
        predictions,
      });
    } catch (parseErr) {
      console.error('Failed to parse Python output:', stdoutData);
      res.status(500).json({ error: 'Invalid response from ML engine.' });
    }
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));