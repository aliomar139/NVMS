const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'REMOVED';

// Register Route (optional, but good to have)
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: 'User already exists' });

    const password_hash = await bcrypt.hash(password, 10);
    const newUser = new User({ name, email, password_hash, role: role || 'admin' });
    await newUser.save();

    res.status(201).json({ message: 'User registered successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Login Route
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    
    // Auto-create test user if DB is empty and they are trying to login with an empty DB
    if (!user) {
      const userCount = await User.countDocuments();
      if (userCount === 0) {
        // Create an initial user if none exist
        const password_hash = await bcrypt.hash(password, 10);
        const newUser = new User({ 
          name: 'Admin User', 
          email: email, 
          password_hash, 
          role: 'admin' 
        });
        await newUser.save();
        
        // Return token for the newly created user
        const token = jwt.sign({ id: newUser._id, role: newUser.role }, JWT_SECRET, { expiresIn: '1d' });
        return res.json({ token, user: { id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role } });
      }
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Change Password Route
router.post('/change-password', async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Incorrect current password' });

    user.password_hash = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update Notification Preferences Route
router.put('/users/:id/preferences', async (req, res) => {
  try {
    const { notificationPreferences } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.notificationPreferences = { 
      ...user.notificationPreferences, 
      ...notificationPreferences 
    };
    
    await user.save();
    res.json({ message: 'Preferences updated successfully', notificationPreferences: user.notificationPreferences });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
