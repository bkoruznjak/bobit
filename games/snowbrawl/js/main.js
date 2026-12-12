import { GAME_VERSION, GAME_MODES, MAPS, WEAPONS } from './config.js?v=1.0.6';
import { sound } from './audio.js?v=1.0.6';
import { ObserverNetwork, PlayerNetwork } from './net.js?v=1.0.6';
import { GameEngine } from './engine.js?v=1.0.6';
import { ArenaRenderer } from './renderer.js?v=1.0.6';
import { PhoneController } from './controller.js?v=1.0.6';

const $ = (id) => document.getElementById(id);

const screens = {
    role: $('screen-role'),
    observer: $('screen-observer'),
    playerJoin: $('screen-player-join'),
    playerLobby: $('screen-player-lobby'),
    playerController: $('screen-player-controller')
};

function showScreen(key) {
    Object.entries(screens).forEach(([k, el]) => {
        el.hidden = k !== key;
    });
}

// ==========================================
// OBSERVER (TV MONITOR) MODE
// ==========================================
let observerNet = null;
let engine = null;
let renderer = null;
let rafId = null;
let lastFrameTime = 0;
let hudSyncAccum = 0;

function startObserver() {
    sound.unlock();
    showScreen('observer');

    const canvas = $('arena-canvas');
    renderer = new ArenaRenderer(canvas);
    engine = new GameEngine((reason, targetPeerId) => {
        if (reason === 'roster' || reason === 'phase') {
            syncLobbyToAll();
            updateObserverOverlays();
        } else if (reason === 'hud' && targetPeerId) {
            const hud = engine.getPlayerHud(targetPeerId);
            if (hud) observerNet?.sendTo(targetPeerId, hud);
        }
    });

    observerNet = new ObserverNetwork({
        onReady: (roomCode) => {
            $('obs-room-code').textContent = roomCode;
            $('obs-pause-room-code').textContent = roomCode;
            const joinUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
            $('obs-join-url').textContent = joinUrl;
            const qrContainer = $('obs-qr');
            const pauseQr = $('obs-pause-qr');
            qrContainer.innerHTML = '';
            pauseQr.innerHTML = '';
            if (typeof window.QRCode !== 'undefined') {
                new window.QRCode(qrContainer, {
                    text: joinUrl,
                    width: 156,
                    height: 156,
                    colorDark: '#0f172a',
                    colorLight: '#ffffff'
                });
                new window.QRCode(pauseQr, {
                    text: joinUrl,
                    width: 136,
                    height: 136,
                    colorDark: '#0f172a',
                    colorLight: '#ffffff'
                });
            }
            updateObserverOverlays();
        },
        onPlayerConnected: () => {
            // Wait for 'join' message with player name
        },
        onPlayerDisconnected: (peerId) => {
            engine.removePlayer(peerId);
        },
        onMessage: (peerId, msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'bye') {
                engine.removePlayer(peerId);
                return;
            }
            engine.touchPlayer(peerId);
            if (msg.type === 'hb' || msg.type === 'pong') {
                return;
            }
            if (msg.type === 'hello') {
                const abandoned = engine.getAbandonedSlots();
                if (abandoned.length > 0) {
                    observerNet.sendTo(peerId, {
                        type: 'abandoned_slots',
                        slots: abandoned
                    });
                } else {
                    const p = engine.addPlayer(peerId, msg.name);
                    observerNet.sendTo(peerId, {
                        type: 'welcome',
                        playerId: p.id,
                        color: p.color,
                        name: p.name
                    });
                    syncLobbyToAll();
                    updateObserverOverlays();
                }
            } else if (msg.type === 'join') {
                const p = engine.addPlayer(peerId, msg.name);
                observerNet.sendTo(peerId, {
                    type: 'welcome',
                    playerId: p.id,
                    color: p.color,
                    name: p.name
                });
                syncLobbyToAll();
                updateObserverOverlays();
            } else if (msg.type === 'reclaim') {
                const p = engine.reclaimPlayer(msg.oldPlayerId, peerId);
                if (p) {
                    observerNet.sendTo(peerId, {
                        type: 'welcome',
                        playerId: p.id,
                        color: p.color,
                        name: p.name
                    });
                    syncLobbyToAll();
                    const hud = engine.getPlayerHud(peerId);
                    if (hud) observerNet.sendTo(peerId, hud);
                    updateObserverOverlays();
                }
            } else if (msg.type === 'ready') {
                engine.setPlayerReady(peerId, msg.ready);
            } else if (msg.type === 'set_mode') {
                engine.setGameMode(peerId, msg.modeId);
            } else if (msg.type === 'set_map') {
                engine.setMap(peerId, msg.mapId);
            } else if (msg.type === 'play_again') {
                engine.returnToLobby(peerId);
            } else if (msg.type === 'toggle_pause') {
                engine.togglePause(peerId);
            } else if (msg.type === 'input') {
                engine.handleInput(peerId, msg);
            }
        },
        onError: (errMsg) => {
            $('obs-status').textContent = errMsg;
        }
    });

    observerNet.start();

    lastFrameTime = performance.now();
    const loop = (now) => {
        const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
        lastFrameTime = now;

        engine.update(dt);
        renderer.render(engine);

        // Periodic HUD sync to phones during play
        if (engine.phase === 'playing') {
            hudSyncAccum += dt;
            if (hudSyncAccum >= 0.2) {
                hudSyncAccum = 0;
                for (const peerId of engine.players.keys()) {
                    const hud = engine.getPlayerHud(peerId);
                    if (hud) observerNet.sendTo(peerId, hud);
                }
            }
        }

        rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
}

function syncLobbyToAll() {
    if (!observerNet || !engine) return;
    observerNet.broadcast({
        type: 'lobby_state',
        ...engine.getLobbySnapshot()
    });
}

function updateObserverOverlays() {
    const lobbyOverlay = $('obs-lobby-overlay');
    const pauseOverlay = $('obs-pause-overlay');
    const victoryOverlay = $('obs-victory-overlay');
    const topControls = $('obs-top-controls');
    const snap = engine.getLobbySnapshot();

    lobbyOverlay.hidden = snap.phase !== 'lobby';
    pauseOverlay.hidden = snap.phase !== 'paused';
    victoryOverlay.hidden = snap.phase !== 'victory';
    // Hide top-corner sound/fullscreen during active play so corners stay completely clear
    topControls.hidden = snap.phase === 'playing' || snap.phase === 'countdown';

    // Mode & Map label
    const modeObj = GAME_MODES.find(m => m.id === snap.modeId) || GAME_MODES[1];
    const mapObj = MAPS.find(m => m.id === snap.mapId) || MAPS[0];
    $('obs-mode-badge').textContent = `${mapObj.label}  •  ${modeObj.label}`;

    // Pause overlay scoreboard
    if (snap.phase === 'paused') {
        $('obs-paused-by').textContent = snap.pausedByName ? `Paused by ${snap.pausedByName}` : 'Paused';
        $('obs-pause-mode').textContent = `Mode: ${modeObj.label}`;
        const pauseBoard = $('obs-pause-scores');
        pauseBoard.innerHTML = '';
        const sorted = [...snap.players].sort((a, b) => b.frags - a.frags);
        for (const p of sorted) {
            const li = document.createElement('li');
            li.className = 'player-pill';
            li.innerHTML = `
                <span class="swatch" style="background:${p.color.hex}"></span>
                <span class="pname">${escapeHtml(p.name)}</span>
                <span class="pready is-ready">${p.frags} Frags</span>
            `;
            pauseBoard.appendChild(li);
        }
    }

    // Player list
    const listEl = $('obs-player-list');
    listEl.innerHTML = '';
    if (snap.players.length === 0) {
        listEl.innerHTML = '<li class="empty-hint">Waiting for players to scan QR or enter room code...</li>';
    } else {
        for (const p of snap.players) {
            const li = document.createElement('li');
            li.className = 'player-pill';
            const isHost = p.id === snap.hostPeerId;
            li.innerHTML = `
                <span class="swatch" style="background:${p.color.hex}"></span>
                <span class="pname">${escapeHtml(p.name)}${isHost ? ' 👑' : ''}</span>
                <span class="pready ${p.ready ? 'is-ready' : ''}">${p.ready ? 'READY' : 'WAITING'}</span>
            `;
            listEl.appendChild(li);
        }
    }

    const readyCount = snap.players.filter(p => p.ready).length;
    $('obs-status').textContent =
        snap.players.length === 0
            ? 'Waiting for players to scan QR or enter room code...'
            : `${readyCount} / ${snap.players.length} players ready — press Ready to jump in!`;

    // Victory overlay
    if (snap.phase === 'victory') {
        const winner = snap.players.find(p => p.id === snap.winnerId);
        $('obs-winner-name').textContent = winner ? `${winner.name} Wins!` : 'Match Complete!';
        if (winner) {
            $('obs-winner-name').style.color = winner.color.light;
        }
        const board = $('obs-final-scores');
        board.innerHTML = '';
        const sorted = [...snap.players].sort((a, b) => b.frags - a.frags);
        for (const p of sorted) {
            const li = document.createElement('li');
            li.className = 'player-pill';
            li.innerHTML = `
                <span class="swatch" style="background:${p.color.hex}"></span>
                <span class="pname">${escapeHtml(p.name)}</span>
                <span class="pready is-ready">${p.frags} Frags</span>
            `;
            board.appendChild(li);
        }
    }
}

// ==========================================
// PLAYER (PHONE CONTROLLER) MODE
// ==========================================
let playerNet = null;
let phoneController = null;
let myPlayerId = null;
let myReady = false;
let isHostPlayer = false;

function initPlayerJoin(prefillRoom = '') {
    showScreen('playerJoin');
    if (prefillRoom) {
        $('input-room-code').value = prefillRoom.toUpperCase();
    }
    $('join-error').textContent = '';
}

function connectAsPlayer() {
    const code = $('input-room-code').value.trim().toUpperCase();
    const name = $('input-player-name').value.trim();

    if (code.length < 4) {
        $('join-error').textContent = 'Please enter the 4-character room code shown on the TV.';
        return;
    }
    if (!name) {
        $('join-error').textContent = 'Please enter your player name.';
        return;
    }

    $('join-error').textContent = 'Connecting to TV...';
    $('btn-connect').disabled = true;

    if (playerNet) {
        playerNet.destroy();
        playerNet = null;
    }

    playerNet = new PlayerNetwork({
        onConnected: () => {
            $('join-error').textContent = '';
            $('btn-connect').disabled = false;
        },
        onMessage: (msg) => handlePlayerMessage(msg),
        onDisconnected: () => {
            phoneController?.stop();
            showScreen('playerJoin');
            $('reclaim-box').hidden = true;
            $('join-error').textContent = 'Disconnected from TV.';
            $('btn-connect').disabled = false;
        },
        onError: (err) => {
            $('join-error').textContent = err;
            $('btn-connect').disabled = false;
        }
    });

    playerNet.connect(code, name);
}

function handlePlayerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'abandoned_slots') {
        const list = $('reclaim-list');
        list.innerHTML = '';
        for (const slot of msg.slots) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn btn--ghost';
            btn.style.display = 'flex';
            btn.style.alignItems = 'center';
            btn.style.justifyContent = 'space-between';
            btn.innerHTML = `
                <span style="display:flex;align-items:center;gap:8px;">
                    <span class="swatch" style="background:${slot.color.hex}"></span>
                    <span>${escapeHtml(slot.name)} (Abandoned)</span>
                </span>
                <span>${slot.frags} Frags →</span>
            `;
            btn.addEventListener('click', () => {
                $('reclaim-box').hidden = true;
                playerNet?.send({ type: 'reclaim', oldPlayerId: slot.id });
            });
            list.appendChild(btn);
        }
        $('reclaim-box').hidden = false;
    } else if (msg.type === 'welcome') {
        $('reclaim-box').hidden = true;
        myPlayerId = msg.playerId;
        $('pl-color-dot').style.background = msg.color.hex;
        $('pl-name-label').textContent = msg.name;
        $('ctrl-color-dot').style.background = msg.color.hex;
        $('ctrl-name').textContent = msg.name;
    } else if (msg.type === 'lobby_state') {
        isHostPlayer = msg.hostPeerId === myPlayerId;
        $('pl-host-controls').hidden = !isHostPlayer;
        $('pl-mode-readonly').hidden = isHostPlayer;

        const modeObj = GAME_MODES.find(m => m.id === msg.modeId) || GAME_MODES[1];
        const mapObj = MAPS.find(m => m.id === msg.mapId) || MAPS[0];
        $('pl-mode-readonly').textContent = `${mapObj.label}  •  ${modeObj.label}`;

        // Highlight active mode & map buttons for host
        document.querySelectorAll('.mode-btn[data-mode]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === msg.modeId);
        });
        document.querySelectorAll('.map-btn[data-map]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.map === msg.mapId);
        });

        const me = msg.players.find(p => p.id === myPlayerId);
        if (me) {
            myReady = me.ready;
            updateReadyButton();

            const pauseBtn = $('btn-ctrl-pause');
            if (msg.phase === 'paused') {
                pauseBtn.disabled = false;
                pauseBtn.textContent = '▶ Resume';
            } else if (me.pauseBanned) {
                pauseBtn.disabled = true;
                pauseBtn.textContent = '🚫 Pause Locked';
            } else {
                pauseBtn.disabled = false;
                pauseBtn.textContent = '⏸ Pause';
            }
        }

        if (msg.phase === 'lobby') {
            phoneController?.stop();
            showScreen('playerLobby');
            $('pl-victory-bar').hidden = true;
        } else if (msg.phase === 'countdown' || msg.phase === 'playing' || msg.phase === 'paused') {
            showScreen('playerController');
            $('pl-victory-bar').hidden = true;
            if (!phoneController) {
                phoneController = new PhoneController(
                    {
                        moveZone: $('ctrl-move-zone'),
                        joyKnob: $('ctrl-joy-knob'),
                        joyHint: $('ctrl-joy-hint'),
                        aimZone: $('ctrl-aim-zone'),
                        aimKnob: $('ctrl-aim-knob'),
                        modeBtn: $('btn-toggle-gyro'),
                        recalBtn: $('btn-recal-gyro')
                    },
                    (payload) => playerNet?.send(payload)
                );
            }
            if (msg.phase === 'paused') {
                phoneController.stop();
                $('pl-pause-text').textContent = msg.pausedByName
                    ? `⏸ Paused by ${msg.pausedByName}`
                    : '⏸ Game Paused';
                $('pl-pause-bar').hidden = false;
            } else {
                $('pl-pause-bar').hidden = true;
                phoneController.start();
            }
        } else if (msg.phase === 'victory') {
            phoneController?.stop();
            showScreen('playerController');
            $('pl-pause-bar').hidden = true;
            const winner = msg.players.find(p => p.id === msg.winnerId);
            $('pl-victory-text').textContent = winner ? `🏆 ${winner.name} Wins!` : 'Match Over!';
            $('btn-play-again').hidden = !isHostPlayer;
            $('pl-victory-bar').hidden = false;
        }
    } else if (msg.type === 'hud') {
        const w = WEAPONS[msg.weapon] || WEAPONS.pistol;
        $('ctrl-weapon').textContent = `${w.icon} ${w.name}`;
        $('ctrl-hp-fill').style.width = `${Math.max(0, (msg.hp / msg.maxHp) * 100)}%`;
        $('ctrl-shield-badge').hidden = msg.shield <= 0;
        const goalStr = msg.targetFrags ? `/${msg.targetFrags}` : '';
        $('ctrl-frags').textContent = `Frags: ${msg.frags}${goalStr}`;
    }
}

function updateReadyButton() {
    const btn = $('btn-ready');
    btn.textContent = myReady ? '✓ READY! (Tap to cancel)' : 'PRESS READY';
    btn.classList.toggle('is-ready', myReady);
}

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

// ==========================================
// UI EVENT WIRING
// ==========================================
$('btn-role-observer').addEventListener('click', startObserver);
$('btn-role-player').addEventListener('click', () => initPlayerJoin());

$('btn-connect').addEventListener('click', connectAsPlayer);
$('btn-join-fresh').addEventListener('click', () => {
    $('reclaim-box').hidden = true;
    const name = $('input-player-name').value.trim() || 'Snowballer';
    playerNet?.send({ type: 'join', name });
});
$('btn-back-role').addEventListener('click', () => showScreen('role'));

$('btn-ready').addEventListener('click', () => {
    myReady = !myReady;
    updateReadyButton();
    playerNet?.send({ type: 'ready', ready: myReady });
});

document.querySelectorAll('.mode-btn[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isHostPlayer) return;
        playerNet?.send({ type: 'set_mode', modeId: btn.dataset.mode });
    });
});

document.querySelectorAll('.map-btn[data-map]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!isHostPlayer) return;
        playerNet?.send({ type: 'set_map', mapId: btn.dataset.map });
    });
});

$('btn-play-again').addEventListener('click', () => {
    playerNet?.send({ type: 'play_again' });
});

$('btn-ctrl-pause').addEventListener('click', () => {
    playerNet?.send({ type: 'toggle_pause' });
});

$('btn-resume-banner').addEventListener('click', () => {
    playerNet?.send({ type: 'toggle_pause' });
});

function toggleMute() {
    const nextMuted = !sound.muted;
    sound.setMuted(nextMuted);
    const label = nextMuted ? '🔇 Muted' : '🔊 Sound';
    $('btn-obs-mute').textContent = label;
    $('btn-pause-mute').textContent = label;
}

function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
    } else {
        document.exitFullscreen?.();
    }
}

$('btn-obs-mute').addEventListener('click', toggleMute);
$('btn-pause-mute').addEventListener('click', toggleMute);
$('btn-obs-fullscreen').addEventListener('click', toggleFullscreen);
$('btn-pause-fullscreen').addEventListener('click', toggleFullscreen);

window.addEventListener('pagehide', () => {
    playerNet?.send({ type: 'bye' });
});

document.querySelectorAll('[data-version]').forEach(el => {
    el.textContent = GAME_VERSION;
});

// Auto-open Player Join if ?room=XXXX is in the URL (e.g. from QR code scan)
const params = new URLSearchParams(window.location.search);
const roomParam = params.get('room');
if (roomParam) {
    initPlayerJoin(roomParam);
} else {
    showScreen('role');
}
