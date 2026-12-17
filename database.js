const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'lounge.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
    } else {
        console.log('Connected to SQLite database.');
    }
});

// Create tables
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        status TEXT DEFAULT 'available' -- available, busy, disabled
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id INTEGER NOT NULL,
        start_time INTEGER NOT NULL,
        target_end_time INTEGER, -- null if open
        type TEXT NOT NULL, -- fixed, open
        status TEXT DEFAULT 'active', -- active, finished
        FOREIGN KEY (device_id) REFERENCES devices (id)
    )`);
});

// Seed data
db.get("SELECT COUNT(*) as count FROM devices", [], (err, row) => {
    if (!err && row.count === 0) {
        console.log('Seeding initial devices...');
        const stmt = db.prepare("INSERT INTO devices (name, type, status) VALUES (?, ?, ?)");
        stmt.run("PC-1", "PC", "available");
        stmt.run("PC-2", "PC", "available");
        stmt.run("PC-3", "PC", "available");
        stmt.run("PS-1", "PS5", "available");
        stmt.run("PS-2", "PS5", "available");
        stmt.finalize();
    }
});

module.exports = db;
