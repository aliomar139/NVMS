require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard';

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Models
const User = require('./models/User');
const PendingUser = require('./models/PendingUser');
const Scan = require('./models/Scan');
const Device = require('./models/Device');
const Vulnerability = require('./models/Vulnerability');


// Database Connection
mongoose.connect(MONGO_URI)
  .then(() => console.log('Successfully connected to MongoDB'))
  .catch((err) => console.error('MongoDB connection error:', err));

// Routes
const authRoutes = require('./routes/auth');
const apiRoutes = require('./routes/api');

app.use('/api/auth', authRoutes);
app.use('/api/data', apiRoutes);

// Basic route
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'Server is running and connected to MongoDB' });
});

// Start Server
app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
