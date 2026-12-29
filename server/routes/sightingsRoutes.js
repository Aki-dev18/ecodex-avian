import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

// GET /api/sightings/mine — fetch all sightings for the logged-in user
router.get('/mine', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
         s.sighting_id,
         s.user_id,
         s.species_id,
         s.image_path,
         s.confidence_score,
         s.latitude,
         s.longitude,
         s.city,
         s.state,
         s.observed_at,
         sp.common_name,
         sp.scientific_name
       FROM sightings s
       LEFT JOIN species sp ON s.species_id = sp.species_id
       WHERE s.user_id = ?
       ORDER BY s.observed_at DESC, s.sighting_id DESC`,
      [req.user.user_id]
    );

    res.json({ sightings: rows });
  } catch (err) {
    console.error('Fetch my sightings error:', err);
    res.status(500).json({ error: 'Failed to load sightings.' });
  }
});

// PUT /api/sightings/:id — update one of the user's own sightings
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const sightingId = Number(req.params.id);
    if (!Number.isInteger(sightingId) || sightingId <= 0) {
      return res.status(400).json({ error: 'Invalid sighting ID.' });
    }

    const { city, state, observed_at } = req.body;

    const [result] = await pool.execute(
      `UPDATE sightings
       SET city = ?, state = ?, observed_at = ?
       WHERE sighting_id = ? AND user_id = ?`,
      [
        city?.trim() || null,
        state?.trim() || null,
        observed_at || null,
        sightingId,
        req.user.user_id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Sighting not found.' });
    }

    const [rows] = await pool.execute(
      `SELECT
         s.sighting_id,
         s.user_id,
         s.species_id,
         s.image_path,
         s.confidence_score,
         s.latitude,
         s.longitude,
         s.city,
         s.state,
         s.observed_at,
         sp.common_name,
         sp.scientific_name
       FROM sightings s
       LEFT JOIN species sp ON s.species_id = sp.species_id
       WHERE s.sighting_id = ? AND s.user_id = ?
       LIMIT 1`,
      [sightingId, req.user.user_id]
    );

    res.json({ sighting: rows[0] });
  } catch (err) {
    console.error('Update sighting error:', err);
    res.status(500).json({ error: 'Failed to update sighting.' });
  }
});

// DELETE /api/sightings/:id — delete one of the user's own sightings
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const sightingId = Number(req.params.id);
    if (!Number.isInteger(sightingId) || sightingId <= 0) {
      return res.status(400).json({ error: 'Invalid sighting ID.' });
    }

    const [result] = await pool.execute(
      'DELETE FROM sightings WHERE sighting_id = ? AND user_id = ?',
      [sightingId, req.user.user_id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Sighting not found.' });
    }

    res.json({ message: 'Sighting deleted.' });
  } catch (err) {
    console.error('Delete sighting error:', err);
    res.status(500).json({ error: 'Failed to delete sighting.' });
  }
});

export default router;