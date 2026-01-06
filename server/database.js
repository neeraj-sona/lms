const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// Ensure database directory exists
const dbPath = path.join(__dirname, 'makbig.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database ' + dbPath + ': ' + err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initDatabase();
    }
});

function initDatabase() {
    db.serialize(() => {
        // Users Table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            phone TEXT,
            guardian_phone TEXT,
            qualification TEXT,
            role TEXT DEFAULT 'student',
            assigned_coordinator_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(assigned_coordinator_id) REFERENCES coordinators(id)
        )`);

        // Migration for existing table (Safe to run every time if we check column existence, but sqlite doesn't support IF COLUMN EXISTS easily. 
        // We'll rely on the fact that for this session we can't easily validly migrate without a script. 
        // User instruction: Delete makbig.db to reset? No, that loses data.
        // I will add a specific run block to try add column.
        db.run("ALTER TABLE users ADD COLUMN assigned_coordinator_id INTEGER", (err) => {
            // Ignore error if column exists
        });

        // Coordinators Table
        db.run(`CREATE TABLE IF NOT EXISTS coordinators (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            stack TEXT,
            student_count INTEGER DEFAULT 0,
            status TEXT DEFAULT 'Active',
            image_url TEXT
        )`);

        // Stacks Table
        db.run(`CREATE TABLE IF NOT EXISTS stacks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            status TEXT DEFAULT 'Active',
            coordinator_count INTEGER DEFAULT 0,
            student_count INTEGER DEFAULT 0,
            module_count INTEGER DEFAULT 0
        )`);

        // Modules Table
        db.run(`CREATE TABLE IF NOT EXISTS modules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            stack_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            order_index INTEGER DEFAULT 0,
            FOREIGN KEY(stack_id) REFERENCES stacks(id) ON DELETE CASCADE
        )`);

        // Module Tasks Table
        db.run(`CREATE TABLE IF NOT EXISTS module_tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            module_id INTEGER NOT NULL,
            description TEXT NOT NULL,
            FOREIGN KEY(module_id) REFERENCES modules(id) ON DELETE CASCADE
        )`);

        // Module Resources Table
        db.run(`CREATE TABLE IF NOT EXISTS module_resources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            module_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            url TEXT NOT NULL,
            type TEXT NOT NULL, -- 'pdf' or 'video'
            FOREIGN KEY(module_id) REFERENCES modules(id) ON DELETE CASCADE
        )`);

        // Seed some initial data if empty
        db.get("SELECT count(*) as count FROM coordinators", [], (err, row) => {
            if (row && row.count === 0) {
                console.log("Seeding coordinators...");
                const stmt = db.prepare("INSERT INTO coordinators (name, email, stack, student_count, status, image_url) VALUES (?, ?, ?, ?, ?, ?)");
                stmt.run("Dr. Sarah Johnson", "s.johnson@makbig.edu", "Web Development", 18, "Active", "https://randomuser.me/api/portraits/women/44.jpg");
                stmt.run("Prof. Mike Chen", "m.chen@makbig.edu", "Data Science", 15, "Active", "https://randomuser.me/api/portraits/men/32.jpg");
                stmt.run("Dr. Raj Patel", "r.patel@makbig.edu", "Mobile Dev", 12, "Active", "https://randomuser.me/api/portraits/men/45.jpg");
                stmt.finalize();
            }
        });

        db.get("SELECT count(*) as count FROM stacks", [], (err, row) => {
            if (row && row.count === 0) {
                console.log("Seeding stacks...");
                const stmt = db.prepare("INSERT INTO stacks (name, status, coordinator_count, student_count, module_count) VALUES (?, ?, ?, ?, ?)");
                stmt.run("Web Development", "Active", 3, 62, 8);
                stmt.run("Data Science", "Active", 2, 45, 6);
                stmt.run("Mobile Development", "Draft", 1, 12, 4);
                stmt.finalize();
            }
        });
    });
}

module.exports = db;
