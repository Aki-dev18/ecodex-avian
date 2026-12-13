import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// GET all sightings joined with species names for the MapView drawer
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

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`EcoDex API server running on http://localhost:${PORT}`);
});