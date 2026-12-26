import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

function signToken(user) {
  return jwt.sign(
    { sub: user.user_id, username: user.username },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required.' });
    }
    if (username.trim().length > 50) {
      return res.status(400).json({ error: 'Username must be 50 characters or fewer.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const cleanUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const [existing] = await pool.execute(
      'SELECT user_id FROM Users WHERE email = ? OR username = ? LIMIT 1',
      [normalizedEmail, cleanUsername]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Email or username is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      'INSERT INTO Users (username, email, password_hash) VALUES (?, ?, ?)',
      [cleanUsername, normalizedEmail, passwordHash]
    );

    const newUserId = result.insertId;

    await pool.execute(
      `INSERT INTO User_XP (user_id, user_xp)
       VALUES (?, 0)
       ON DUPLICATE KEY UPDATE user_id = user_id`,
      [newUserId]
    );

    const user = {
      user_id: result.insertId,
      username: cleanUsername,
      email: normalizedEmail,
    };

    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const [rows] = await pool.execute(
      `SELECT user_id, username, email, password_hash, created_at
       FROM Users
       WHERE email = ?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    const record = rows[0];
    if (!record || !(await bcrypt.compare(password, record.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { password_hash, ...user } = record;
    res.json({ token: signToken(user), user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
         u.user_id,
         u.username,
         u.email,
         u.created_at,
         (SELECT COUNT(*) FROM Sightings s WHERE s.user_id = u.user_id) AS total_sightings,
         (SELECT COUNT(*) FROM User_Dex d WHERE d.user_id = u.user_id) AS species_unlocked
       FROM Users u
       WHERE u.user_id = ?
       LIMIT 1`,
      [req.user.user_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ user: rows[0] });
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// PUT /api/auth/me
router.put('/me', requireAuth, async (req, res) => {
  try {
    const cleanUsername = req.body.username?.trim();
    if (!cleanUsername || cleanUsername.length > 50) {
      return res.status(400).json({ error: 'Username must be between 1 and 50 characters.' });
    }

    const [taken] = await pool.execute(
      'SELECT user_id FROM Users WHERE username = ? AND user_id <> ? LIMIT 1',
      [cleanUsername, req.user.user_id]
    );
    if (taken.length > 0) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }

    await pool.execute('UPDATE Users SET username = ? WHERE user_id = ?', [
      cleanUsername,
      req.user.user_id,
    ]);

    const [rows] = await pool.execute(
      `SELECT
         u.user_id,
         u.username,
         u.email,
         u.created_at,
         (SELECT COUNT(*) FROM Sightings s WHERE s.user_id = u.user_id) AS total_sightings,
         (SELECT COUNT(*) FROM User_Dex d WHERE d.user_id = u.user_id) AS species_unlocked
       FROM Users u
       WHERE u.user_id = ?
       LIMIT 1`,
      [req.user.user_id]
    );

    res.json({ user: rows[0] });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

export default router;