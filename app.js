const container = document.getElementById('devices-container');
const modal = document.getElementById('session-modal');
const addDeviceModal = document.getElementById('add-device-modal');

let devices = [];
let currentCategory = 'all';
let currentSelectedDeviceId = null;
let lastPlayedAlerts = {}; // To prevent audio spam

// Initial Seed Data
const SEED_DEVICES = [
    { id: 1, name: "PC-1", type: "PC", status: "available", session: null },
    { id: 2, name: "PC-2", type: "PC", status: "available", session: null },
    { id: 3, name: "PC-3", type: "PC", status: "available", session: null },
    { id: 4, name: "PS-1", type: "PS5", status: "available", session: null },
    { id: 5, name: "PS-2", type: "PS5", status: "available", session: null }
];

// Web Audio API for synthesizing Beep sound
const AudioContext = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioContext();

function playBeep(isExpired = false) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    // Expired sound is slightly different (higher pitch and longer)
    oscillator.type = isExpired ? 'square' : 'sine';
    oscillator.frequency.value = isExpired ? 1000 : 800;
    
    const duration = isExpired ? 0.4 : 0.2;

    gainNode.gain.setValueAtTime(1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    oscillator.start(audioCtx.currentTime);
    oscillator.stop(audioCtx.currentTime + duration);
}

// Data Management
function loadDevices() {
    const saved = localStorage.getItem('lounge_devices');
    if (!saved) {
        localStorage.setItem('lounge_devices', JSON.stringify(SEED_DEVICES));
        return JSON.parse(JSON.stringify(SEED_DEVICES));
    }
    return JSON.parse(saved);
}

function saveDevices(devicesList) {
    localStorage.setItem('lounge_devices', JSON.stringify(devicesList));
}

function formatTime(ms) {
    if (ms < 0) ms = 0;
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    
    if (h > 0) {
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function renderDevices() {
    container.innerHTML = '';
    
    const filteredDevices = devices.filter(d => {
        if (currentCategory === 'all') return true;
        return d.type === currentCategory;
    });

    filteredDevices.forEach(device => {
        const card = document.createElement('div');
        card.className = 'device-card';
        card.id = `device-${device.id}`;
        
        let indicatorColor = 'var(--color-offline)';
        let btnHtml = '';
        let timerHtml = '<div class="timer">--:--</div>';
        const typeIcon = device.type === 'PC' ? '💻' : '🎮';
        
        if (device.status === 'available') {
            indicatorColor = 'var(--color-available)';
            btnHtml = `<button class="btn btn-start" onclick="openModal(${device.id}, '${device.name}')">بدء الجلسة</button>`;
        } else if (device.status === 'busy') {
            indicatorColor = 'var(--color-busy)';
            btnHtml = `<button class="btn btn-stop" onclick="stopSession(${device.id})">إيقاف</button>`;
            timerHtml = `<div class="timer" id="timer-${device.id}">00:00</div>`;
        }
        
        card.style.setProperty('--indicator-color', indicatorColor);
        
        card.innerHTML = `
            <button class="delete-device-btn" onclick="deleteDevice(${device.id})" title="حذف الجهاز">🗑️</button>
            <div class="device-icon">${typeIcon}</div>
            <div class="device-name">${device.name}</div>
            <div class="device-type">${device.type === 'PC' ? 'حاسبة (PC)' : 'بلايستيشن (PS)'}</div>
            ${timerHtml}
            ${btnHtml}
        `;
        
        container.appendChild(card);
    });
}

// Modal functions
window.openModal = function(deviceId, deviceName) {
    // Resume Audio Context on first user interaction if needed
    if (audioCtx.state === 'suspended') { audioCtx.resume(); }

    currentSelectedDeviceId = deviceId;
    document.getElementById('modal-device-name').innerText = `بدء جلسة لـ ${deviceName}`;
    document.getElementById('duration').value = '60';
    document.querySelector('input[name="sessionType"][value="fixed"]').checked = true;
    toggleDurationInput();
    modal.style.display = 'flex';
}

window.closeModal = function() {
    modal.style.display = 'none';
    currentSelectedDeviceId = null;
}

window.openAddDeviceModal = function() {
    document.querySelector('input[name="newDeviceType"][value="PC"]').checked = true;
    suggestDeviceName();
    addDeviceModal.style.display = 'flex';
    setTimeout(() => document.getElementById('new-device-name').focus(), 100);
}

window.closeAddDeviceModal = function() {
    addDeviceModal.style.display = 'none';
}

window.suggestDeviceName = function() {
    const type = document.querySelector('input[name="newDeviceType"]:checked').value;
    const prefix = type === 'PC' ? 'PC' : 'PS';
    const existing = devices.filter(d => d.name.startsWith(prefix));
    const nextNum = existing.length + 1;
    document.getElementById('new-device-name').value = `${prefix}-${nextNum}`;
}

window.deleteDevice = function(deviceId) {
    const device = devices.find(d => d.id === deviceId);
    if (!device) return;
    if (device.status === 'busy') {
        alert('لا يمكن حذف جهاز نشط. قم بإيقاف الجلسة أولاً.');
        return;
    }
    if (!confirm(`هل تريد حذف الجهاز "${device.name}"؟`)) return;
    devices = devices.filter(d => d.id !== deviceId);
    saveDevices(devices);
    renderDevices();
}

window.submitNewDevice = function() {
    const name = document.getElementById('new-device-name').value.trim();
    const type = document.querySelector('input[name="newDeviceType"]:checked').value;
    
    if (!name) {
        alert('الرجاء إدخال اسم الجهاز');
        return;
    }
    
    // Generate new ID
    const newId = devices.length > 0 ? Math.max(...devices.map(d => d.id)) + 1 : 1;
    
    const newDevice = {
        id: newId,
        name: name,
        type: type,
        status: 'available',
        session: null
    };
    
    devices.push(newDevice);
    saveDevices(devices);
    closeAddDeviceModal();
    renderDevices();
}

window.toggleDurationInput = function() {
    const type = document.querySelector('input[name="sessionType"]:checked').value;
    const durationGroup = document.getElementById('duration-group');
    if (type === 'fixed') {
        durationGroup.style.display = 'block';
    } else {
        durationGroup.style.display = 'none';
    }
}

// Category Control (Sidebar)
window.toggleSidebarNav = function() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('collapsed');
}

window.setCategory = function(category) {
    currentCategory = category;
    
    // Update active class
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`nav-${category}`).classList.add('active');
    
    // Update title
    const titles = {
        'all': 'إدارة الصالة - جميع الأجهزة',
        'PC': 'إدارة الصالة - قسم الحاسبات 💻',
        'PS5': 'إدارة الصالة - قسم البلايستيشن 🎮'
    };
    document.getElementById('page-title').innerText = titles[category];
    
    renderDevices();
}

// Actions
window.submitSession = function() {
    if (!currentSelectedDeviceId) return;
    
    const type = document.querySelector('input[name="sessionType"]:checked').value;
    const durationMin = document.getElementById('duration').value;
    
    const deviceIndex = devices.findIndex(d => d.id === currentSelectedDeviceId);
    if (deviceIndex > -1) {
        const now = Date.now();
        devices[deviceIndex].status = 'busy';
        devices[deviceIndex].session = {
            type: type,
            start_time: now,
            durationMinutes: type === 'fixed' ? parseInt(durationMin) : null,
            target_end_time: type === 'fixed' ? now + (parseInt(durationMin) * 60 * 1000) : null
        };
        
        saveDevices(devices);
        closeModal();
        renderDevices();
        
        // Force immediate tick update so the timer isn't "00:00" for 1 second
        tick();
    }
}

window.stopSession = function(deviceId) {
    const deviceIndex = devices.findIndex(d => d.id === deviceId);
    if (deviceIndex > -1) {
        devices[deviceIndex].status = 'available';
        devices[deviceIndex].session = null;
        delete lastPlayedAlerts[deviceId];
        saveDevices(devices);
        renderDevices();
    }
}

// Local Heartbeat System
function tick() {
    const now = Date.now();
    devices.forEach(device => {
        if (device.status === 'busy' && device.session) {
            const card = document.getElementById(`device-${device.id}`);
            const timerEl = document.getElementById(`timer-${device.id}`);
            
            if (!card || !timerEl) return;
            
            card.classList.remove('anim-warning', 'anim-expired');
            
            if (device.session.type === 'fixed') {
                const remaining = device.session.target_end_time - now;
                
                if (remaining <= 0) {
                    // Expired
                    card.classList.add('anim-expired');
                    card.style.setProperty('--indicator-color', 'var(--color-expired)');
                    timerEl.innerText = "انتهى الوقت!";
                    
                    // Play expired beep every 2 seconds
                    const secKey = Math.floor(now / 2000);
                    if (lastPlayedAlerts[device.id] !== `expired_${secKey}`) {
                        playBeep(true);
                        lastPlayedAlerts[device.id] = `expired_${secKey}`;
                    }
                } else {
                    timerEl.innerText = formatTime(remaining);
                    
                    if (remaining <= 5 * 60 * 1000) { // 5 minutes warning
                        card.classList.add('anim-warning');
                        card.style.setProperty('--indicator-color', 'var(--color-warning)');
                        
                        // Play warning beep every 30 seconds
                        const halfMinKey = Math.floor(remaining / 30000);
                        if (lastPlayedAlerts[device.id] !== `warning_${halfMinKey}`) {
                            playBeep(false);
                            lastPlayedAlerts[device.id] = `warning_${halfMinKey}`;
                        }
                    } else {
                        card.style.setProperty('--indicator-color', 'var(--color-busy)');
                    }
                }
            } else if (device.session.type === 'open') {
                const elapsed = now - device.session.start_time;
                timerEl.innerText = formatTime(elapsed);
                card.style.setProperty('--indicator-color', 'var(--color-busy)');
            }
        }
    });
}

// Start sequence
const savedTheme = localStorage.getItem('lounge_theme');
if (savedTheme === 'light') {
    document.body.classList.add('light-theme');
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) themeIcon.innerText = '🌙';
}

devices = loadDevices();
renderDevices();
tick(); // First immediate tick
setInterval(tick, 1000); // Ticking every second

// Theme Toggle Function
window.toggleTheme = function() {
    const body = document.body;
    const themeIcon = document.getElementById('theme-icon');
    
    body.classList.toggle('light-theme');
    
    if (body.classList.contains('light-theme')) {
        themeIcon.innerText = '🌙';
        localStorage.setItem('lounge_theme', 'light');
    } else {
        themeIcon.innerText = '☀️';
        localStorage.setItem('lounge_theme', 'dark');
    }
}

window.onclick = function(event) {
    // Disabled closing on clicking outside the modal
    // if (event.target == modal) {
    //     closeModal();
    // }
}
