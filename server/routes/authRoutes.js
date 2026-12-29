import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/authMiddleware.js';

function getRank(speciesUnlocked) {
  if (speciesUnlocked >= 15) return 'Field Ornithologist';
  if (speciesUnlocked >= 5) return 'Trail Birder';
  return 'Novice Spotter';
}

function formatUser(row) {
  return {
    ...row,
    share_public_map: Boolean(row.share_public_map),
    rank: getRank(row.species_unlocked ?? 0),
  };
}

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

    const user = formatUser({
      user_id: newUserId,
      username: cleanUsername,
      email: normalizedEmail,
      share_public_map: true,
      total_sightings: 0,
      species_unlocked: 0,
    });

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
      `SELECT
         u.user_id,
         u.username,
         u.email,
         u.password_hash,
         u.share_public_map,
         u.created_at,
         (SELECT COUNT(*) FROM Sightings s WHERE s.user_id = u.user_id) AS total_sightings,
         (SELECT COUNT(*) FROM User_Dex d WHERE d.user_id = u.user_id) AS species_unlocked
       FROM Users u
       WHERE u.email = ?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    const record = rows[0];
    if (!record || !(await bcrypt.compare(password, record.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { password_hash, ...safeRecord } = record;
    const user = formatUser(safeRecord);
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
         u.share_public_map,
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
    res.json({ user: formatUser(rows[0]) });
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

    // Only update share_public_map if the frontend sent it
    if (typeof req.body.share_public_map === 'boolean') {
      await pool.execute(
        'UPDATE Users SET username = ?, share_public_map = ? WHERE user_id = ?',
        [cleanUsername, req.body.share_public_map ? 1 : 0, req.user.user_id]
      );
    } else {
      await pool.execute(
        'UPDATE Users SET username = ? WHERE user_id = ?',
        [cleanUsername, req.user.user_id]
      );
    }

    const [rows] = await pool.execute(
      `SELECT
         u.user_id,
         u.username,
         u.email,
         u.share_public_map,
         u.created_at,
         (SELECT COUNT(*) FROM Sightings s WHERE s.user_id = u.user_id) AS total_sightings,
         (SELECT COUNT(*) FROM User_Dex d WHERE d.user_id = u.user_id) AS species_unlocked
       FROM Users u
       WHERE u.user_id = ?
       LIMIT 1`,
      [req.user.user_id]
    );

    res.json({ user: formatUser(rows[0]) });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// PUT /api/auth/password — change the logged-in user's password
router.put('/password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: 'Current password and new password are required.' });
    }
    if (newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'New password must be at least 8 characters.' });
    }

    const [rows] = await pool.execute(
      'SELECT password_hash FROM Users WHERE user_id = ? LIMIT 1',
      [req.user.user_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await pool.execute('UPDATE Users SET password_hash = ? WHERE user_id = ?', [
      newHash,
      req.user.user_id,
    ]);

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

// DELETE /api/auth/me — delete the logged-in user's account and related data
router.delete('/me', requireAuth, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute('DELETE FROM Sightings WHERE user_id = ?', [
      req.user.user_id,
    ]);
    await conn.execute('DELETE FROM User_Dex WHERE user_id = ?', [
      req.user.user_id,
    ]);
    const [result] = await conn.execute(
      'DELETE FROM Users WHERE user_id = ?',
      [req.user.user_id]
    );

    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'User not found.' });
    }

    await conn.commit();
    res.json({ message: 'Account deleted successfully.' });
  } catch (err) {
    await conn.rollback();
    console.error('Delete account error:', err);
    res.status(500).json({ error: 'Failed to delete account.' });
  } finally {
    conn.release();
  }
});

export default router;