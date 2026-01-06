const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const db = require('../database');

const SECRET_KEY = 'supersecretkey_dev_only'; // In prod, use ENV variable

// Configure Multer for profile picture uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Save to a public/uploads directory (ensure this exists)
        cb(null, path.join(__dirname, '../../uploads'));
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Register Route
router.post('/register', upload.single('profilePic'), async (req, res) => {
    const { firstName, lastName, email, password, phone, guardianPhone, qualification } = req.body;

    // Simple validation
    if (!firstName || !lastName || !email || !password) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
        const fullName = `${firstName} ${lastName}`;

        const stmt = db.prepare(`INSERT INTO users (first_name, last_name, email, password, phone, guardian_phone, qualification, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`);

        stmt.run(firstName, lastName, email, hashedPassword, phone, guardianPhone, qualification, function (err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(409).json({ error: "Email already exists" });
                }
                return res.status(500).json({ error: err.message });
            }

            res.status(201).json({ message: "User registered successfully", userId: this.lastID });
        });
        stmt.finalize();

    } catch (error) {
        res.status(500).json({ error: "Server error during registration" });
    }
});

// Login Route
router.post('/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required" });
    }

    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (!user) return res.status(401).json({ error: "Invalid credentials" });

        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ error: "Invalid credentials" });

        // Create Token
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role, name: `${user.first_name} ${user.last_name}` },
            SECRET_KEY,
            { expiresIn: '1h' }
        );

        res.json({ token, user: { id: user.id, name: `${user.first_name} ${user.last_name}`, email: user.email, role: user.role } });
    });
});

module.exports = router;
