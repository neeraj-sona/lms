const express = require('express');
const router = express.Router();
const db = require('../database');

// Middleware to verify token (simplified for admin routes protection)
// In a real app, we'd check req.headers.authorization here.

// GET /dashboard-stats
router.get('/dashboard-stats', (req, res) => {
    const stats = {};

    // Executing queries in parallel
    const queries = [
        new Promise((resolve, reject) => db.get("SELECT count(*) as count FROM users WHERE role='student'", (err, row) => err ? reject(err) : resolve({ students: row.count }))),
        new Promise((resolve, reject) => db.get("SELECT count(*) as count FROM coordinators", (err, row) => err ? reject(err) : resolve({ coordinators: row.count }))),
        new Promise((resolve, reject) => db.get("SELECT count(*) as count FROM stacks", (err, row) => err ? reject(err) : resolve({ stacks: row.count })))
    ];

    Promise.all(queries)
        .then(results => {
            const data = results.reduce((acc, curr) => ({ ...acc, ...curr }), {});
            res.json(data);
        })
        .catch(err => {
            res.status(500).json({ error: err.message });
        });
});

// GET /coordinators
router.get('/coordinators', (req, res) => {
    db.all("SELECT * FROM coordinators", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// POST /coordinators (Add new)
router.post('/coordinators', (req, res) => {
    const { name, email, stack, status } = req.body;
    if (!name || !email) {
        return res.status(400).json({ error: "Name and Email are required" });
    }

    // Check if duplicate email
    db.get("SELECT id FROM coordinators WHERE email = ?", [email], (err, row) => {
        if (row) return res.status(400).json({ error: "Coordinator with this email already exists" });

        const sql = "INSERT INTO coordinators (name, email, stack, status, student_count, image_url) VALUES (?, ?, ?, ?, 0, 'https://via.placeholder.com/150')";
        db.run(sql, [name, email, stack || 'Unassigned', status || 'Active'], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ message: "Coordinator added", id: this.lastID });
        });
    });
});

// PUT /coordinators/:id (Update)
router.put('/coordinators/:id', (req, res) => {
    const { id } = req.params;
    const { name, email, stack, status } = req.body;

    const sql = "UPDATE coordinators SET name = ?, email = ?, stack = ?, status = ? WHERE id = ?";
    db.run(sql, [name, email, stack, status, id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: "Coordinator not found" });
        res.json({ message: "Coordinator updated" });
    });
});

// PUT /coordinators/:id/archive (Archive)
router.put('/coordinators/:id/archive', (req, res) => {
    const { id } = req.params;
    const sql = "UPDATE coordinators SET status = 'Archived' WHERE id = ?";
    db.run(sql, [id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: "Coordinator not found" });
        res.json({ message: "Coordinator archived" });
    });
});

// GET /stacks
router.get('/stacks', (req, res) => {
    db.all("SELECT * FROM stacks", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// GET /students
router.get('/students', (req, res) => {
    const { coordinator_id } = req.query;
    let sql = "SELECT users.id, users.first_name, users.last_name, users.email, users.phone, users.created_at, coordinators.name as coordinator_name FROM users LEFT JOIN coordinators ON users.assigned_coordinator_id = coordinators.id WHERE users.role = 'student'";
    const params = [];

    if (coordinator_id) {
        sql += " AND users.assigned_coordinator_id = ?";
        params.push(coordinator_id);
    }

    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// GET /coordinators/:id (Get single)
router.get('/coordinators/:id', (req, res) => {
    const { id } = req.params;
    db.get("SELECT * FROM coordinators WHERE id = ?", [id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: "Coordinator not found" });
        res.json(row);
    });
});

// POST /create-stack
router.post('/create-stack', (req, res) => {
    const { name, modules } = req.body;

    if (!name) {
        return res.status(400).json({ error: "Stack name is required" });
    }

    // Transaction-like wrapper using serialize
    db.serialize(() => {
        db.run("BEGIN TRANSACTION");

        // 1. Create Stack
        db.run("INSERT INTO stacks (name, status, module_count) VALUES (?, 'Active', ?)", [name, modules ? modules.length : 0], function (err) {
            if (err) {
                db.run("ROLLBACK");
                return res.status(500).json({ error: err.message });
            }

            const stackId = this.lastID;

            if (!modules || modules.length === 0) {
                db.run("COMMIT");
                return res.status(201).json({ message: "Empty stack created", stackId });
            }

            // 2. Insert Modules
            let modulesProcessed = 0;
            let capturedError = null;

            modules.forEach((mod, index) => {
                db.run("INSERT INTO modules (stack_id, title, order_index) VALUES (?, ?, ?)", [stackId, mod.title, index], function (err) {
                    if (err) capturedError = err;
                    if (capturedError) return;

                    const moduleId = this.lastID;

                    // 3. Insert Tasks
                    if (mod.tasks && mod.tasks.length > 0) {
                        const taskStmt = db.prepare("INSERT INTO module_tasks (module_id, description) VALUES (?, ?)");
                        mod.tasks.forEach(task => {
                            taskStmt.run(moduleId, task.description);
                        });
                        taskStmt.finalize();
                    }

                    // 4. Insert Resources
                    if (mod.resources && mod.resources.length > 0) {
                        const resStmt = db.prepare("INSERT INTO module_resources (module_id, title, url, type) VALUES (?, ?, ?, ?)");
                        mod.resources.forEach(r => {
                            resStmt.run(moduleId, r.title, r.url, r.type);
                        });
                        resStmt.finalize();
                    }

                    modulesProcessed++;
                    if (modulesProcessed === modules.length) {
                        if (capturedError) {
                            db.run("ROLLBACK");
                            return res.status(500).json({ error: capturedError.message });
                        }
                        db.run("COMMIT");
                        res.status(201).json({ message: "Stack created successfully", stackId });
                    }
                });
            });

            // Handle case where loop might not trigger callback if empty (handled above) 
            // but for safety in async mixing:
            // SQLite serialize forces sequential execution of db.run, but the callbacks are async in Node event loop.
            // However, inside serialize(), it schedules them. 
            // This nested callback logic is fragile for production but okay for this simple SQLite wrapper usage.
        });
    });
});

module.exports = router;
