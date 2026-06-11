require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

// Fail fast if the JWT signing secret is missing — without it, tokens would
// fall back to a guessable hardcoded value, so we refuse to start instead.
if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET is not set. Add it to your .env file before starting the server.');
  process.exit(1);
}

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
const { verifyToken } = require('./middleware/auth');

// Auth routes (login/signup) are public; everything under /api/data now
// requires a valid JWT.
app.use('/api/auth', authRoutes);
app.use('/api/data', verifyToken, apiRoutes);

// Basic route
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'Server is running and connected to MongoDB' });
});

// Start Server
app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
