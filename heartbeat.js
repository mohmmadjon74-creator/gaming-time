function startHeartbeat(io, db) {
    setInterval(() => {
        db.all(`SELECT s.*, d.name as device_name FROM sessions s JOIN devices d ON s.device_id = d.id WHERE s.status = 'active'`, [], (err, sessions) => {
            if (err) return;

            const now = Date.now();
            const updates = [];

            sessions.forEach(session => {
                if (session.type === 'fixed') {
                    const remainingMs = session.target_end_time - now;
                    let alertType = 'none';

                    if (remainingMs <= 5 * 60 * 1000 && remainingMs > 0) {
                        alertType = 'warning';
                    } else if (remainingMs <= 0) {
                        alertType = 'expired';
                    }

                    updates.push({
                        device_id: session.device_id,
                        session_id: session.id,
                        type: 'fixed',
                        remaining_time_ms: remainingMs < 0 ? 0 : remainingMs,
                        alert_type: alertType
                    });

                } else if (session.type === 'open') {
                    const elapsedMs = now - session.start_time;
                    updates.push({
                        device_id: session.device_id,
                        session_id: session.id,
                        type: 'open',
                        elapsed_time_ms: elapsedMs,
                        alert_type: 'none'
                    });
                }
            });

            if (updates.length > 0) {
                io.emit('heartbeat', updates);
            }
        });
    }, 1000);
}

module.exports = startHeartbeat;
