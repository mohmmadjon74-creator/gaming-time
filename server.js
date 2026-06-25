const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const cors = require('cors');

const db = require('./database');
const startHeartbeat = require('./heartbeat');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/devices', (req, res) => {
    db.all(`SELECT * FROM devices`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.post('/api/sessions/start', (req, res) => {
    const { device_id, type, durationMinutes } = req.body;
    
    db.get(`SELECT status FROM devices WHERE id = ?`, [device_id], (err, row) => {
        if (err || !row) return res.status(404).json({ error: "Device not found" });
        if (row.status !== 'available') return res.status(400).json({ error: "Device is not available" });
        
        const now = Date.now();
        let targetEndTime = null;
        if (type === 'fixed' && durationMinutes) {
            targetEndTime = now + (durationMinutes * 60 * 1000);
        }

        db.run(`INSERT INTO sessions (device_id, start_time, target_end_time, type, status) VALUES (?, ?, ?, ?, 'active')`, 
        [device_id, now, targetEndTime, type], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            
            db.run(`UPDATE devices SET status = 'busy' WHERE id = ?`, [device_id], () => {
                const sessionData = { 
                    id: this.lastID, device_id, start_time: now, target_end_time: targetEndTime, type, status: 'active' 
                };
                io.emit('session_started', sessionData);
                res.json(sessionData);
            });
        });
    });
});

app.post('/api/sessions/stop', (req, res) => {
    const { device_id } = req.body;
    db.get(`SELECT id FROM sessions WHERE device_id = ? AND status = 'active'`, [device_id], (err, session) => {
        if (!session) return res.status(404).json({ error: "No active session found" });
        db.run(`UPDATE sessions SET status = 'finished' WHERE id = ?`, [session.id], (err) => {
            db.run(`UPDATE devices SET status = 'available' WHERE id = ?`, [device_id], () => {
                io.emit('session_stopped', { device_id, session_id: session.id });
                res.json({ message: "Session stopped", device_id });
            });
        });
    });
});

startHeartbeat(io, db);

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
