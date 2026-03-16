const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const User = require('../models/User');
const Policy = require('../models/Policy');

router.get('/devices', async (req, res) => {
  try {
    const devices = await Device.find();
    res.json(devices);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/scans', async (req, res) => {
  try {
    const scans = await Scan.find().populate('devices').populate('triggered_by', 'name email');
    res.json(scans);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/vulnerabilities', async (req, res) => {
  try {
    const vulns = await Vulnerability.find().populate('device_id').populate('scan_id');
    res.json(vulns);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password_hash');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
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
    res.status(500).json({ error: error.message });
  }
});

router.put('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'analyst', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password_hash');
    
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ message: 'User deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Policies
router.get('/policies', async (req, res) => {
  try {
    const policies = await Policy.find();
    res.json(policies);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/policies', async (req, res) => {
  try {
    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ port, protocol });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }
    
    const newPolicy = new Policy(req.body);
    await newPolicy.save();
    res.status(201).json(newPolicy);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/policies/:id', async (req, res) => {
  try {
    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ 
      port, 
      protocol, 
      _id: { $ne: req.params.id } 
    });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }

    const updatedPolicy = await Policy.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!updatedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }
    res.json(updatedPolicy);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/policies/:id', async (req, res) => {
  try {
    const deletedPolicy = await Policy.findByIdAndDelete(req.params.id);
    if (!deletedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }
    res.json({ message: 'Policy deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
