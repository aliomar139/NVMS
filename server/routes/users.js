// /api/data/users (the People page).
const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { requireAdmin, requireFeature } = require('../middleware/auth');

const router = express.Router();

router.get('/users', requireFeature('userManagement'), async (req, res) => {
  try {
    const users = await User.find().select('-password_hash');
    res.json(users);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/users', requireAdmin, async (req, res) => {
  try {
    const { name, password, role } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase(); // sign in looks for lower case
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const newUser = new User({ name, email, password_hash, role });
    await newUser.save();
    
    const userToReturn = newUser.toObject();
    delete userToReturn.password_hash;
    res.status(201).json(userToReturn);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'analyst', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { returnDocument: 'after' }
    ).select('-password_hash');
    
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(updatedUser);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ message: 'User deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
