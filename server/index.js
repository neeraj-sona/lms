const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../'))); // Serve frontend files

// Routes (Placeholders for now)
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'MakBig Backend is running' });
});

// Auth Routes
const authRoutes = require('./routes/auth'); // We will create this next
app.use('/api/auth', authRoutes);

// Admin Routes
const adminRoutes = require('./routes/admin'); // We will create this next
app.use('/api/admin', adminRoutes);


app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
