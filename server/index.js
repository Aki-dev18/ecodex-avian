//import needed packages
import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import dotenv from 'dotenv';

//load environment variables from .env
dotenv.config();

//initialize express app and middleware
const app = express();
app.use(cors());
app.use(express.json());

//create reusable mysql connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  allowPublicKeyRetrieval: true,
});

//fetch all sightings joined with species info
app.get('/api/sightings', async (req, res) => {
  try {
    //query sightings and species tables sorted by newest first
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
    //send query results back as json
    res.json(rows);
  } catch (err) {
    //log error and return 500 status if query fails
    console.error('Database query error:', err);
    res.status(500).json({ error: 'Failed to fetch sightings from MySQL' });
  }
});

//start server on configured port or 5000
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`EcoDex API server running on http://localhost:${PORT}`);
});