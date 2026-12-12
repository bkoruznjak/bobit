import {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    DISCONNECT_TIMEOUT_MS,
    ABANDON_REMOVE_MS,
    PLAYER_COLORS,
    PLAYER_CONFIG,
    WEAPONS,
    PICKUP_TYPES,
    PICKUP_CONFIG,
    GAME_MODES,
    MAPS,
    FUNNY_HIT_WORDS,
    FUNNY_KO_WORDS
} from './config.js?v=1.0.6';
import { generateSessionMap, getEdgeSpawnPoint, getPickupSpawnPoint } from './map.js?v=1.0.6';
import { sound } from './audio.js?v=1.0.6';

export class GameEngine {
    constructor(onStateChange) {
        this.onStateChange = onStateChange;
        this.phase = 'lobby'; // 'lobby' | 'countdown' | 'playing' | 'paused' | 'victory'
        this.modeId = '50';
        this.mapId = 'snow';
        this.targetFrags = 50;
        this.countdown = 0;
        this.lastCountdownInt = 0;
        this.winnerId = null;
        this.pausedByPeerId = null;

        this.players = new Map(); // peerId -> player object
        this.hostPeerId = null;
        this.colorCursor = 0;

        this.obstacles = generateSessionMap();
        this.projectiles = [];
        this.pickups = [];
        this.particles = [];
        this.floatingTexts = [];
        this.footprints = [];
        this.killFeed = [];
        this.snowflakes = this._createSnowflakes(110);

        this.pickupTimer = 2.0;
        this.nextPickupId = 1;
        this.nextProjId = 1;
        this.shakeTime = 0;
        this.shakeMagnitude = 0;
        this.elapsed = 0;
    }

    _createSnowflakes(count) {
        const flakes = [];
        for (let i = 0; i < count; i++) {
            flakes.push({
                x: Math.random() * WORLD_WIDTH,
                y: Math.random() * WORLD_HEIGHT,
                r: 1.5 + Math.random() * 2.8,
                speedY: 22 + Math.random() * 40,
                driftX: -12 + Math.random() * 24,
                phase: Math.random() * Math.PI * 2
            });
        }
        return flakes;
    }

    _pickColor() {
        const used = new Set([...this.players.values()].map(p => p.color.hex));
        for (const c of PLAYER_COLORS) {
            if (!used.has(c.hex)) return c;
        }
        const c = PLAYER_COLORS[this.colorCursor % PLAYER_COLORS.length];
        this.colorCursor++;
        return c;
    }

    addPlayer(peerId, name) {
        if (this.players.has(peerId)) return this.players.get(peerId);

        const isFirst = this.players.size === 0;
        if (isFirst) {
            // New session starts! Fresh random obstacles
            this.obstacles = generateSessionMap(this.mapId);
            this.hostPeerId = peerId;
            this.phase = 'lobby';
            this.winnerId = null;
            this.projectiles = [];
            this.pickups = [];
            this.footprints = [];
            this.killFeed = [];
        }

        const color = this._pickColor();
        const spawn = getEdgeSpawnPoint(this.obstacles, [...this.players.values()]);

        const player = {
            id: peerId,
            name: (name || 'Player').slice(0, 16),
            color,
            connected: true,
            lastSeen: performance.now(),
            disconnectedAt: null,
            ready: false,
            x: spawn.x,
            y: spawn.y,
            vx: 0,
            vy: 0,
            aimAngle: Math.atan2(WORLD_HEIGHT / 2 - spawn.y, WORLD_WIDTH / 2 - spawn.x),
            inputMoveX: 0,
            inputMoveY: 0,
            isFiring: false,
            hp: PLAYER_CONFIG.maxHp,
            shield: 0,
            weapon: 'pistol',
            ammo: Infinity,
            cooldown: 0,
            alive: true,
            respawnTimer: 0,
            invulnTimer: PLAYER_CONFIG.spawnInvuln,
            hitFlash: 0,
            frags: 0,
            deaths: 0,
            stepAccum: 0,
            walkPhase: 0,
            unpausedByOthers: 0,
            pauseBanned: false
        };

        this.players.set(peerId, player);
        this.onStateChange?.('roster');
        return player;
    }

    touchPlayer(peerId) {
        const p = this.players.get(peerId);
        if (!p) return;
        p.lastSeen = performance.now();
        if (!p.connected) {
            p.connected = true;
            p.disconnectedAt = null;
            this.onStateChange?.('roster');
        }
    }

    removePlayer(peerId) {
        const p = this.players.get(peerId);
        if (!p) return;

        if (this.phase === 'lobby') {
            this.players.delete(peerId);
        } else if (p.connected) {
            // Keep slot as abandoned so player can reconnect and resume
            p.connected = false;
            p.disconnectedAt = performance.now();
            p.inputMoveX = 0;
            p.inputMoveY = 0;
            p.isFiring = false;
            p.vx = 0;
            p.vy = 0;
        } else {
            return;
        }

        const connectedPlayers = [...this.players.values()].filter(pl => pl.connected);

        if (connectedPlayers.length === 0) {
            // Session ends when all players disconnect
            this.players.clear();
            this.hostPeerId = null;
            this.phase = 'lobby';
            this.winnerId = null;
            this.pausedByPeerId = null;
            this.projectiles = [];
            this.pickups = [];
            this.particles = [];
            this.floatingTexts = [];
            this.footprints = [];
            this.killFeed = [];
            this.obstacles = generateSessionMap();
        } else {
            if (this.hostPeerId === peerId) {
                this.hostPeerId = connectedPlayers[0].id;
            }
            if (this.phase === 'countdown' && connectedPlayers.length < 1) {
                this.phase = 'lobby';
            }
        }
        this.onStateChange?.('roster');
    }

    getAbandonedSlots() {
        return [...this.players.values()]
            .filter(p => !p.connected)
            .map(p => ({
                id: p.id,
                name: p.name,
                color: p.color,
                frags: p.frags
            }));
    }

    reclaimPlayer(oldId, newPeerId) {
        const p = this.players.get(oldId);
        if (!p || p.connected) return null;
        this.players.delete(oldId);
        p.id = newPeerId;
        p.connected = true;
        p.lastSeen = performance.now();
        p.disconnectedAt = null;
        p.isFiring = false;
        p.invulnTimer = PLAYER_CONFIG.spawnInvuln;
        this.players.set(newPeerId, p);
        this.onStateChange?.('roster');
        return p;
    }

    setGameMode(peerId, modeId) {
        if (peerId !== this.hostPeerId) return;
        const found = GAME_MODES.find(m => m.id === modeId);
        if (!found) return;
        this.modeId = found.id;
        this.targetFrags = found.target;
        this.onStateChange?.('roster');
    }

    setMap(peerId, mapId) {
        if (peerId !== this.hostPeerId) return;
        const found = MAPS.find(m => m.id === mapId);
        if (!found) return;
        this.mapId = found.id;
        this.obstacles = generateSessionMap(this.mapId);
        this.onStateChange?.('roster');
    }

    setPlayerReady(peerId, ready) {
        const p = this.players.get(peerId);
        if (!p || this.phase !== 'lobby') return;
        p.lastSeen = performance.now();
        p.ready = Boolean(ready);
        this.onStateChange?.('roster');
        this._checkAutoStart();
    }

    _checkAutoStart() {
        if (this.phase !== 'lobby') return;
        if (this.players.size < 1) return;
        const allReady = [...this.players.values()].every(p => p.ready);
        if (allReady) {
            this.startMatch();
        }
    }

    startMatch() {
        this.phase = 'countdown';
        this.countdown = 3.2;
        this.lastCountdownInt = 4;
        this.winnerId = null;
        this.pausedByPeerId = null;
        this.projectiles = [];
        this.pickups = [];
        this.particles = [];
        this.floatingTexts = [];
        this.footprints = [];
        this.killFeed = [];
        this.pickupTimer = 1.5;

        const nowMs = performance.now();
        for (const p of this.players.values()) {
            const spawn = getEdgeSpawnPoint(this.obstacles, [...this.players.values()].filter(o => o.id !== p.id));
            p.x = spawn.x;
            p.y = spawn.y;
            p.vx = 0;
            p.vy = 0;
            p.aimAngle = Math.atan2(WORLD_HEIGHT / 2 - spawn.y, WORLD_WIDTH / 2 - spawn.x);
            p.hp = PLAYER_CONFIG.maxHp;
            p.shield = 0;
            p.weapon = 'pistol';
            p.ammo = Infinity;
            p.isFiring = false;
            p.cooldown = 0;
            p.alive = true;
            p.respawnTimer = 0;
            p.invulnTimer = PLAYER_CONFIG.spawnInvuln;
            p.hitFlash = 0;
            p.frags = 0;
            p.deaths = 0;
            p.ready = false;
            p.lastSeen = nowMs;
            p.unpausedByOthers = 0;
            p.pauseBanned = false;
        }

        // Seed 3 initial weapon pickups
        for (let i = 0; i < 3; i++) {
            this._spawnPickup();
        }

        this.onStateChange?.('phase');
    }

    togglePause(peerId) {
        const p = this.players.get(peerId);
        if (!p) return;

        if (this.phase === 'playing') {
            if (p.pauseBanned) return;
            this.phase = 'paused';
            this.pausedByPeerId = peerId;
            this.onStateChange?.('phase');
        } else if (this.phase === 'paused') {
            if (this.pausedByPeerId && this.pausedByPeerId !== peerId) {
                const pauser = this.players.get(this.pausedByPeerId);
                if (pauser) {
                    pauser.unpausedByOthers++;
                    if (pauser.unpausedByOthers >= 3) {
                        pauser.pauseBanned = true;
                    }
                }
            }
            this.pausedByPeerId = null;
            this.phase = 'playing';
            this.onStateChange?.('phase');
        }
    }

    returnToLobby(peerId) {
        if (peerId && peerId !== this.hostPeerId) return;
        this.phase = 'lobby';
        this.winnerId = null;
        this.projectiles = [];
        this.pickups = [];
        for (const p of this.players.values()) {
            p.ready = false;
        }
        this.onStateChange?.('phase');
    }

    handleInput(peerId, msg) {
        const p = this.players.get(peerId);
        if (!p || !p.connected) return;
        p.lastSeen = performance.now();

        if (typeof msg.mx === 'number' && typeof msg.my === 'number') {
            const len = Math.hypot(msg.mx, msg.my);
            if (len > 1) {
                p.inputMoveX = msg.mx / len;
                p.inputMoveY = msg.my / len;
            } else {
                p.inputMoveX = msg.mx;
                p.inputMoveY = msg.my;
            }
        }

        if (typeof msg.aim === 'number' && !Number.isNaN(msg.aim)) {
            p.aimAngle = msg.aim;
        }

        if (typeof msg.firing === 'boolean') {
            p.isFiring = msg.firing;
        }

        if (msg.shoot && this.phase === 'playing') {
            this._tryFire(p);
        }
    }

    _tryFire(p) {
        if (!p.alive || !p.connected || p.cooldown > 0) return;

        const w = WEAPONS[p.weapon] || WEAPONS.pistol;
        p.cooldown = w.cooldown;

        const spread = w.spread ? (Math.random() - 0.5) * w.spread : 0;
        const shotAngle = p.aimAngle + spread;
        const muzzleDist = PLAYER_CONFIG.radius + w.radius + 4;
        const sx = p.x + Math.cos(shotAngle) * muzzleDist;
        const sy = p.y + Math.sin(shotAngle) * muzzleDist;

        this.projectiles.push({
            id: this.nextProjId++,
            ownerId: p.id,
            weaponId: w.id,
            x: sx,
            y: sy,
            vx: Math.cos(shotAngle) * w.speed,
            vy: Math.sin(shotAngle) * w.speed,
            angle: shotAngle,
            radius: w.radius,
            damage: w.damage,
            splashRadius: w.splashRadius || 0,
            traveled: 0,
            maxRange: w.range,
            color: p.color.hex
        });

        // Muzzle puff particles
        const puffColor =
            w.id === 'bazooka' || w.id === 'flamethrower' ? '#fb923c' :
            w.id === 'machinegun' || w.id === 'pistol' ? '#fef08a' :
            '#e0f2fe';
        this._spawnBurst(sx, sy, puffColor, w.id === 'bazooka' ? 10 : 4, 110);

        if (w.id === 'bazooka') {
            sound.playBazooka();
            this._addShake(0.12, 5);
        } else if (w.id === 'machinegun') {
            sound.playMachineGun();
        } else if (w.id === 'flamethrower') {
            sound.playFlamethrower();
        } else {
            sound.playPistol();
        }
    }

    _spawnPickup() {
        if (this.pickups.length >= PICKUP_CONFIG.maxOnMap) return;
        const type = PICKUP_TYPES[Math.floor(Math.random() * PICKUP_TYPES.length)];
        const pos = getPickupSpawnPoint(this.obstacles, this.pickups);
        this.pickups.push({
            id: this.nextPickupId++,
            type,
            x: pos.x,
            y: pos.y,
            bobPhase: Math.random() * Math.PI * 2
        });
    }

    _addShake(duration, magnitude) {
        this.shakeTime = Math.max(this.shakeTime, duration);
        this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    }

    _spawnBurst(x, y, color, count, speed) {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = (0.3 + Math.random() * 0.7) * speed;
            this.particles.push({
                x,
                y,
                vx: Math.cos(a) * s,
                vy: Math.sin(a) * s,
                r: 2.5 + Math.random() * 4.5,
                color,
                life: 0.3 + Math.random() * 0.35,
                maxLife: 0.65
            });
        }
    }

    _addFloatingText(x, y, text, color = '#ffffff', size = 24) {
        this.floatingTexts.push({
            x,
            y,
            text,
            color,
            size,
            vy: -55,
            life: 0.95,
            maxLife: 0.95
        });
    }

    update(dt) {
        this.elapsed += dt;

        // Heartbeat timeout check & 60s abandoned player cleanup
        const nowMs = performance.now();
        let removedAny = false;
        for (const p of [...this.players.values()]) {
            if (p.connected && this.phase !== 'lobby' && nowMs - p.lastSeen > DISCONNECT_TIMEOUT_MS) {
                this.removePlayer(p.id);
            } else if (!p.connected && p.disconnectedAt && nowMs - p.disconnectedAt > ABANDON_REMOVE_MS) {
                this.players.delete(p.id);
                removedAny = true;
            }
        }
        if (removedAny) {
            this.onStateChange?.('roster');
        }

        // Ambient snow always falls
        for (const f of this.snowflakes) {
            f.y += f.speedY * dt;
            f.x += (f.driftX + Math.sin(this.elapsed * 1.4 + f.phase) * 14) * dt;
            if (f.y > WORLD_HEIGHT + 6) {
                f.y = -6;
                f.x = Math.random() * WORLD_WIDTH;
            }
            if (f.x < -6) f.x = WORLD_WIDTH + 6;
            if (f.x > WORLD_WIDTH + 6) f.x = -6;
        }

        if (this.shakeTime > 0) {
            this.shakeTime = Math.max(0, this.shakeTime - dt);
            if (this.shakeTime === 0) this.shakeMagnitude = 0;
        }

        // Update particles & floating texts
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const pt = this.particles[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vx *= 0.94;
            pt.vy *= 0.94;
            pt.life -= dt;
            if (pt.life <= 0) this.particles.splice(i, 1);
        }

        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.y += ft.vy * dt;
            ft.life -= dt;
            if (ft.life <= 0) this.floatingTexts.splice(i, 1);
        }

        for (let i = this.footprints.length - 1; i >= 0; i--) {
            this.footprints[i].life -= dt;
            if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
        }

        for (let i = this.killFeed.length - 1; i >= 0; i--) {
            this.killFeed[i].life -= dt;
            if (this.killFeed[i].life <= 0) this.killFeed.splice(i, 1);
        }

        if (this.phase === 'countdown') {
            this.countdown -= dt;
            const cInt = Math.ceil(this.countdown);
            if (cInt < this.lastCountdownInt && cInt > 0) {
                this.lastCountdownInt = cInt;
                sound.playCountdown(false);
            }
            if (this.countdown <= 0) {
                this.phase = 'playing';
                sound.playCountdown(true);
                this.onStateChange?.('phase');
            }
            return;
        }

        if (this.phase !== 'playing') return;

        // Spawn pickups periodically
        this.pickupTimer -= dt;
        if (this.pickupTimer <= 0) {
            this.pickupTimer = PICKUP_CONFIG.spawnInterval;
            this._spawnPickup();
        }

        // Update players
        const playerList = [...this.players.values()];
        for (const p of playerList) {
            if (!p.connected) continue;
            if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
            if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
            if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

            if (!p.alive) {
                p.respawnTimer -= dt;
                if (p.respawnTimer <= 0) {
                    const spawn = getEdgeSpawnPoint(this.obstacles, playerList.filter(o => o.id !== p.id));
                    p.x = spawn.x;
                    p.y = spawn.y;
                    p.hp = PLAYER_CONFIG.maxHp;
                    p.shield = 0;
                    p.weapon = 'pistol';
                    p.ammo = Infinity;
                    p.isFiring = false;
                    p.alive = true;
                    p.invulnTimer = PLAYER_CONFIG.spawnInvuln;
                    this._spawnBurst(p.x, p.y, '#e0f2fe', 14, 140);
                }
                continue;
            }

            // Continuous auto-fire for Machine Gun & Flamethrower while holding aim
            const activeWeapon = WEAPONS[p.weapon] || WEAPONS.pistol;
            if (p.isFiring && activeWeapon.autoFire) {
                this._tryFire(p);
            }

            // Movement
            p.vx = p.inputMoveX * PLAYER_CONFIG.speed;
            p.vy = p.inputMoveY * PLAYER_CONFIG.speed;
            p.x += p.vx * dt;
            p.y += p.vy * dt;

            // World bounds
            const r = PLAYER_CONFIG.radius;
            p.x = Math.max(r + 12, Math.min(WORLD_WIDTH - r - 12, p.x));
            p.y = Math.max(r + 12, Math.min(WORLD_HEIGHT - r - 12, p.y));

            // Obstacle collisions
            for (const ob of this.obstacles) {
                const dx = p.x - ob.x;
                const dy = p.y - ob.y;
                const dist = Math.hypot(dx, dy);
                const minDist = r + ob.radius;
                if (dist < minDist && dist > 0.001) {
                    const push = minDist - dist;
                    p.x += (dx / dist) * push;
                    p.y += (dy / dist) * push;
                }
            }

            // Snow footprints & walking animation phase
            const speed = Math.hypot(p.vx, p.vy);
            if (speed > 20) {
                p.walkPhase += (speed / PLAYER_CONFIG.speed) * dt * 13;
                p.stepAccum += speed * dt;
                if (p.stepAccum > 28) {
                    p.stepAccum = 0;
                    this.footprints.push({
                        x: p.x + (Math.random() - 0.5) * 10,
                        y: p.y + (Math.random() - 0.5) * 10,
                        life: 3.5,
                        maxLife: 3.5
                    });
                    if (this.footprints.length > 180) this.footprints.shift();
                }
            } else {
                p.walkPhase *= 0.85;
            }

            // Pickup collection
            for (let i = this.pickups.length - 1; i >= 0; i--) {
                const pk = this.pickups[i];
                if (Math.hypot(p.x - pk.x, p.y - pk.y) < r + PICKUP_CONFIG.radius) {
                    this._collectPickup(p, pk);
                    this.pickups.splice(i, 1);
                }
            }
        }

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const pr = this.projectiles[i];
            const stepX = pr.vx * dt;
            const stepY = pr.vy * dt;
            pr.x += stepX;
            pr.y += stepY;
            pr.traveled += Math.hypot(stepX, stepY);

            // Weapon trails
            if (pr.weaponId === 'bazooka' && Math.random() < 0.7) {
                this.particles.push({
                    x: pr.x,
                    y: pr.y,
                    vx: (Math.random() - 0.5) * 40,
                    vy: (Math.random() - 0.5) * 40,
                    r: 4 + Math.random() * 4,
                    color: Math.random() < 0.5 ? '#fb923c' : '#e2e8f0',
                    life: 0.28,
                    maxLife: 0.28
                });
            } else if (pr.weaponId === 'flamethrower' && Math.random() < 0.85) {
                this.particles.push({
                    x: pr.x + (Math.random() - 0.5) * 10,
                    y: pr.y + (Math.random() - 0.5) * 10,
                    vx: (Math.random() - 0.5) * 50,
                    vy: (Math.random() - 0.5) * 50,
                    r: 5 + Math.random() * 6,
                    color: Math.random() < 0.5 ? '#f97316' : '#facc15',
                    life: 0.2,
                    maxLife: 0.2
                });
            }

            // Out of bounds or max range
            if (
                pr.x < 0 || pr.x > WORLD_WIDTH ||
                pr.y < 0 || pr.y > WORLD_HEIGHT ||
                pr.traveled >= pr.maxRange
            ) {
                if (pr.weaponId === 'bazooka') {
                    this._explodeBazooka(pr);
                } else {
                    this._spawnBurst(pr.x, pr.y, '#ffffff', 6, 90);
                }
                this.projectiles.splice(i, 1);
                continue;
            }

            // Obstacle hit
            let hitObstacle = false;
            for (const ob of this.obstacles) {
                if (Math.hypot(pr.x - ob.x, pr.y - ob.y) < pr.radius + ob.radius) {
                    hitObstacle = true;
                    break;
                }
            }
            if (hitObstacle) {
                if (pr.weaponId === 'bazooka') {
                    this._explodeBazooka(pr);
                } else {
                    this._spawnBurst(pr.x, pr.y, '#f8fafc', 8, 120);
                }
                this.projectiles.splice(i, 1);
                continue;
            }

            // Player hit
            let hitPlayer = false;
            for (const target of playerList) {
                if (!target.connected || !target.alive || target.id === pr.ownerId || target.invulnTimer > 0) continue;
                if (Math.hypot(pr.x - target.x, pr.y - target.y) < pr.radius + PLAYER_CONFIG.radius) {
                    hitPlayer = true;
                    if (pr.weaponId === 'bazooka') {
                        this._explodeBazooka(pr);
                    } else {
                        this._damagePlayer(target, pr.ownerId, pr.damage, pr.weaponId);
                    }
                    break;
                }
            }
            if (hitPlayer) {
                this.projectiles.splice(i, 1);
            }
        }
    }

    _collectPickup(p, pk) {
        sound.playPickup();
        if (pk.type === 'shield') {
            p.shield = PLAYER_CONFIG.maxShield;
            this._spawnBurst(p.x, p.y, '#38bdf8', 16, 150);
            this._addFloatingText(p.x, p.y - 26, 'ICE SHIELD!', '#38bdf8', 22);
        } else {
            const w = WEAPONS[pk.type];
            p.weapon = w.id;
            p.ammo = w.ammo;
            this._spawnBurst(p.x, p.y, w.color, 16, 150);
            this._addFloatingText(p.x, p.y - 26, w.name.toUpperCase() + '!', w.color, 22);
        }
        this.onStateChange?.('hud', p.id);
    }

    _explodeBazooka(pr) {
        sound.playExplosion();
        this._addShake(0.32, 13);
        this._spawnBurst(pr.x, pr.y, '#fb923c', 26, 260);
        this._spawnBurst(pr.x, pr.y, '#ffffff', 24, 210);
        this._addFloatingText(pr.x, pr.y - 20, 'KABOOM!', '#fb923c', 30);

        for (const target of this.players.values()) {
            if (!target.connected || !target.alive || target.invulnTimer > 0) continue;
            const d = Math.hypot(target.x - pr.x, target.y - pr.y);
            if (d <= pr.splashRadius + PLAYER_CONFIG.radius) {
                // Falloff damage; reduced self-damage
                const factor = Math.max(0.4, 1 - d / (pr.splashRadius + PLAYER_CONFIG.radius));
                let dmg = Math.round(pr.damage * factor);
                if (target.id === pr.ownerId) dmg = Math.round(dmg * 0.4);
                this._damagePlayer(target, pr.ownerId, dmg, 'bazooka');
            }
        }
    }

    _damagePlayer(target, attackerId, amount, weaponId) {
        target.hitFlash = 0.22;

        if (target.shield > 0) {
            const absorbed = Math.min(target.shield, amount);
            target.shield -= absorbed;
            amount -= absorbed;
            if (target.shield <= 0) {
                sound.playShieldBreak();
                this._spawnBurst(target.x, target.y, '#38bdf8', 22, 200);
                this._addFloatingText(target.x, target.y - 28, 'SHATTER!', '#7dd3fc', 24);
            } else {
                sound.playShieldHit();
                this._spawnBurst(target.x, target.y, '#7dd3fc', 10, 120);
                this._addFloatingText(target.x, target.y - 28, 'BLOCKED!', '#7dd3fc', 20);
            }
        }

        if (amount > 0) {
            target.hp = Math.max(0, target.hp - amount);
            sound.playHitFunny();
            this._spawnBurst(target.x, target.y, '#ffffff', 12, 150);
            const word = FUNNY_HIT_WORDS[Math.floor(Math.random() * FUNNY_HIT_WORDS.length)];
            this._addFloatingText(target.x, target.y - 26, word, '#fef08a', 24);
        }

        if (target.hp <= 0 && target.alive) {
            target.alive = false;
            target.respawnTimer = PLAYER_CONFIG.respawnDelay;
            target.deaths++;
            sound.playElimination();
            this._addShake(0.22, 8);
            this._spawnBurst(target.x, target.y, target.color.hex, 24, 220);
            this._spawnBurst(target.x, target.y, '#ffffff', 18, 170);

            const koWord = FUNNY_KO_WORDS[Math.floor(Math.random() * FUNNY_KO_WORDS.length)];
            this._addFloatingText(target.x, target.y - 36, koWord, target.color.light, 28);

            const attacker = this.players.get(attackerId);
            if (attacker && attacker.id !== target.id) {
                attacker.frags++;
                this.killFeed.unshift({
                    text: `${attacker.name} froze ${target.name}!`,
                    color: attacker.color.hex,
                    life: 4.5
                });
                if (this.killFeed.length > 4) this.killFeed.pop();

                if (attacker.frags >= this.targetFrags) {
                    this.phase = 'victory';
                    this.winnerId = attacker.id;
                    sound.playVictory();
                    this.onStateChange?.('phase');
                }
            }
        }

        this.onStateChange?.('hud', target.id);
    }

    getLobbySnapshot() {
        const pauser = this.pausedByPeerId ? this.players.get(this.pausedByPeerId) : null;
        return {
            phase: this.phase,
            modeId: this.modeId,
            mapId: this.mapId,
            targetFrags: Number.isFinite(this.targetFrags) ? this.targetFrags : null,
            hostPeerId: this.hostPeerId,
            winnerId: this.winnerId,
            pausedByName: pauser ? pauser.name : null,
            players: [...this.players.values()].map(p => ({
                id: p.id,
                name: p.name,
                color: p.color,
                ready: p.ready,
                frags: p.frags,
                deaths: p.deaths,
                pauseBanned: p.pauseBanned
            }))
        };
    }

    getPlayerHud(peerId) {
        const p = this.players.get(peerId);
        if (!p) return null;
        return {
            type: 'hud',
            phase: this.phase,
            hp: p.hp,
            maxHp: PLAYER_CONFIG.maxHp,
            shield: p.shield,
            maxShield: PLAYER_CONFIG.maxShield,
            weapon: p.weapon,
            ammo: Number.isFinite(p.ammo) ? p.ammo : null,
            frags: p.frags,
            targetFrags: Number.isFinite(this.targetFrags) ? this.targetFrags : null,
            alive: p.alive,
            isHost: peerId === this.hostPeerId
        };
    }
}
