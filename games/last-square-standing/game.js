(function () {
  'use strict';

  var STORAGE_KEY = 'bobit-ss-best';
  var MAX_DT = 0.05;
  var MAX_ENEMIES = 80;
  var MAX_PROJECTILES = 100;
  var MAX_PICKUPS = 40;
  var MAX_PARTICLES = 150;
  var UPGRADES_PER_LEVEL = 3;
  var DEBUG = true;
  var DEBUG_XP_MULT = 0.1;

  function getXpToNext(level) {
    var need = level <= 1 ? 25 : Math.floor(25 + level * 12);
    if (DEBUG) need = Math.max(1, Math.floor(need * DEBUG_XP_MULT));
    return need;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function distSq(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function formatTime(s) {
    var m = Math.floor(s / 60);
    var sec = Math.floor(s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  function traceEnemyShape(ctx, x, y, r, shape) {
    if (shape === 'triangle') {
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.lineTo(x - r, y + r);
      ctx.closePath();
      return 2 * r * (1 + Math.sqrt(5));
    }
    if (shape === 'circle') {
      ctx.arc(x, y, r, 0, Math.PI * 2);
      return Math.PI * 2 * r;
    }
    ctx.rect(x - r, y - r, r * 2, r * 2);
    return 8 * r;
  }

  function rayLengthPastScreen(x, y, dx, dy, w, h, padding) {
    padding = padding != null ? padding : 120;
    var t = Infinity;
    if (Math.abs(dx) > 1e-9) {
      if (dx > 0) t = Math.min(t, (w - x) / dx);
      else t = Math.min(t, -x / dx);
    }
    if (Math.abs(dy) > 1e-9) {
      if (dy > 0) t = Math.min(t, (h - y) / dy);
      else t = Math.min(t, -y / dy);
    }
    if (!isFinite(t) || t <= 0) t = Math.sqrt(w * w + h * h);
    return t + padding;
  }

  function loadBest() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
      raw = localStorage.getItem('bobit-lss-best');
      return raw ? JSON.parse(raw) : { score: 0 };
    } catch (e) { return { score: 0 }; }
  }

  function saveBest(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return distSq(px, py, x1, y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    var nx = x1 + t * dx, ny = y1 + t * dy;
    return distSq(px, py, nx, ny);
  }

  /* ---------- Weapon definitions ---------- */

  var WEAPON_CATALOG = {
    needlestorm: {
      id: 'needlestorm',
      name: 'Needlestorm',
      archetype: 'Run & Gun',
      tagline: 'Become a wall of bullets. Fast, chaotic, relentless.',
      description: 'Very fast fire rate, low damage per hit, slight spread. Great while moving.'
    },
    arcField: {
      id: 'arcField',
      name: 'Arc Field',
      archetype: 'Stand Ground',
      tagline: 'Zap anything that gets too close. Stand your ground.',
      description: 'Electric aura damages enemies inside your radius. No projectiles needed.'
    },
    hyperLance: {
      id: 'hyperLance',
      name: 'Hyper Lance',
      archetype: 'Laser',
      tagline: 'Line them up. One laser pierces the swarm.',
      description: 'Slow-charging railgun beam pierces multiple enemies in a straight line.'
    },
    novaLauncher: {
      id: 'novaLauncher',
      name: 'Nova Launcher',
      archetype: 'Crowd Control',
      tagline: 'Explosive crowd control. Clumps disappear.',
      description: 'Slow rockets explode on impact, damaging everything nearby.'
    }
  };

  function createWeapon(id) {
    if (id === 'needlestorm') return new NeedlestormWeapon();
    if (id === 'arcField') return new ArcFieldWeapon();
    if (id === 'hyperLance') return new HyperLanceWeapon();
    if (id === 'novaLauncher') return new NovaLauncherWeapon();
    return null;
  }

  function NeedlestormWeapon() {
    this.id = 'needlestorm';
    this.name = 'Needlestorm';
    this.level = 1;
    this.fireRate = 7;
    this.damage = 5;
    this.spread = 0.18;
    this.projSpeed = 520;
    this.projectileCount = 1;
    this.cooldownRemaining = 0;
  }

  NeedlestormWeapon.prototype.getCooldown = function () {
    return 1 / this.fireRate;
  };

  NeedlestormWeapon.prototype.update = function () { /* bullets only on tryAttack */ };

  NeedlestormWeapon.prototype.tryAttack = function (game) {
    if (this.cooldownRemaining > 0) return;
    var p = game.player;
    var target = game.findNearestEnemy();
    if (!target) return;

    var baseAngle = Math.atan2(target.y - p.y, target.x - p.x);
    for (var i = 0; i < this.projectileCount; i++) {
      var spreadOff = (i - (this.projectileCount - 1) / 2) * this.spread * 0.5;
      var a = baseAngle + spreadOff + rand(-this.spread, this.spread);
      game.spawnProjectile(p.x, p.y, Math.cos(a) * this.projSpeed, Math.sin(a) * this.projSpeed, this.damage, 'bullet', 3);
    }
    this.cooldownRemaining = this.getCooldown();
  };

  NeedlestormWeapon.prototype.render = function () { };

  function ArcFieldWeapon() {
    this.id = 'arcField';
    this.name = 'Arc Field';
    this.level = 1;
    this.radius = 72;
    this.dps = 22;
    this.tickRate = 0.15;
    this.tickTimer = 0;
    this.cooldownRemaining = 0;
    this.sparkTimer = 0;
  }

  ArcFieldWeapon.prototype.getCooldown = function () { return 0; };

  ArcFieldWeapon.prototype.update = function (game, dt) {
    this.tickTimer -= dt;
    this.sparkTimer -= dt;
    if (this.tickTimer > 0) return;
    this.tickTimer = this.tickRate;
    var dmg = this.dps * this.tickRate;
    var rSq = this.radius * this.radius;
    var p = game.player;
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.active) continue;
      if (distSq(p.x, p.y, e.x, e.y) <= rSq) {
        game.damageEnemy(e, dmg);
      }
    }
    if (this.sparkTimer <= 0) {
      game.spawnParticles(p.x + rand(-this.radius, this.radius), p.y + rand(-this.radius, this.radius), '#7c6bff', 3, 40);
      this.sparkTimer = 0.08;
    }
  };

  ArcFieldWeapon.prototype.tryAttack = function () { /* continuous in update */ };

  ArcFieldWeapon.prototype.render = function (ctx, game) {
    var p = game.player;
    ctx.save();
    ctx.strokeStyle = 'rgba(124, 107, 255, 0.35)';
    ctx.fillStyle = 'rgba(124, 107, 255, 0.06)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  function HyperLanceWeapon() {
    this.id = 'hyperLance';
    this.name = 'Hyper Lance';
    this.level = 1;
    this.damage = 42;
    this.cooldown = 1.15;
    this.cooldownRemaining = 0;
    this.beamWidth = 14;
    this.pierce = 4;
  }

  HyperLanceWeapon.prototype.getCooldown = function () { return this.cooldown; };

  HyperLanceWeapon.prototype.update = function () { };

  HyperLanceWeapon.prototype.tryAttack = function (game) {
    if (this.cooldownRemaining > 0) return;
    var p = game.player;
    var target = game.findNearestEnemy();
    if (!target) return;

    var angle = Math.atan2(target.y - p.y, target.x - p.x);
    var dx = Math.cos(angle), dy = Math.sin(angle);
    var beamLen = rayLengthPastScreen(p.x, p.y, dx, dy, game.width, game.height);
    var x2 = p.x + dx * beamLen;
    var y2 = p.y + dy * beamLen;
    var halfW = this.beamWidth * 0.5;
    var hit = 0;

    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.active) continue;
      if (pointToSegmentDistSq(e.x, e.y, p.x, p.y, x2, y2) <= (halfW + e.r) * (halfW + e.r)) {
        game.damageEnemy(e, this.damage);
        hit++;
        if (hit >= this.pierce) break;
      }
    }

    game.effects.push({ type: 'beam', x1: p.x, y1: p.y, x2: x2, y2: y2, life: 0.12, maxLife: 0.12, width: this.beamWidth });
    this.cooldownRemaining = this.cooldown;
  };

  HyperLanceWeapon.prototype.render = function () { };

  function NovaLauncherWeapon() {
    this.id = 'novaLauncher';
    this.name = 'Nova Launcher';
    this.level = 1;
    this.damage = 28;
    this.cooldown = 1.7;
    this.cooldownRemaining = 0;
    this.projSpeed = 260;
    this.explosionRadius = 58;
  }

  NovaLauncherWeapon.prototype.getCooldown = function () { return this.cooldown; };

  NovaLauncherWeapon.prototype.update = function () { };

  NovaLauncherWeapon.prototype.tryAttack = function (game) {
    if (this.cooldownRemaining > 0) return;
    var p = game.player;
    var target = game.findNearestEnemy();
    if (!target) return;

    var angle = Math.atan2(target.y - p.y, target.x - p.x);
    game.spawnProjectile(p.x, p.y, Math.cos(angle) * this.projSpeed, Math.sin(angle) * this.projSpeed, this.damage, 'rocket', 6, this.explosionRadius);
    this.cooldownRemaining = this.cooldown;
  };

  NovaLauncherWeapon.prototype.render = function () { };

  /* ---------- Weapon upgrades ---------- */

  function getWeaponUpgrades(weapon) {
    var ups = [];
    if (weapon.id === 'needlestorm') {
      ups.push({ title: 'Needlestorm: +Fire Rate', archetype: 'Upgrade', desc: 'Shoot 18% faster.', apply: function (w) { w.fireRate *= 1.18; w.level++; } });
      ups.push({ title: 'Needlestorm: +Bullet Count', archetype: 'Upgrade', desc: 'Fire one extra needle.', apply: function (w) { w.projectileCount = Math.min(w.projectileCount + 1, 6); w.level++; } });
      ups.push({ title: 'Needlestorm: +Bullet Damage', archetype: 'Upgrade', desc: '+30% bullet damage.', apply: function (w) { w.damage *= 1.3; w.level++; } });
      ups.push({ title: 'Needlestorm: Tighter Spread', archetype: 'Upgrade', desc: '20% tighter spread.', apply: function (w) { w.spread *= 0.8; w.level++; } });
    } else if (weapon.id === 'arcField') {
      ups.push({ title: 'Arc Field: +Radius', archetype: 'Upgrade', desc: '+22% zap radius.', apply: function (w) { w.radius *= 1.22; w.level++; } });
      ups.push({ title: 'Arc Field: +Damage', archetype: 'Upgrade', desc: '+28% damage per second.', apply: function (w) { w.dps *= 1.28; w.level++; } });
      ups.push({ title: 'Arc Field: +Tick Rate', archetype: 'Upgrade', desc: 'Zap enemies more frequently.', apply: function (w) { w.tickRate = Math.max(0.06, w.tickRate * 0.82); w.level++; } });
    } else if (weapon.id === 'hyperLance') {
      ups.push({ title: 'Hyper Lance: +Beam Damage', archetype: 'Upgrade', desc: '+32% beam damage.', apply: function (w) { w.damage *= 1.32; w.level++; } });
      ups.push({ title: 'Hyper Lance: Faster Charge', archetype: 'Upgrade', desc: '15% shorter cooldown.', apply: function (w) { w.cooldown *= 0.85; w.level++; } });
      ups.push({ title: 'Hyper Lance: +Beam Width', archetype: 'Upgrade', desc: 'Wider beam hits more targets.', apply: function (w) { w.beamWidth *= 1.25; w.level++; } });
      ups.push({ title: 'Hyper Lance: +Pierce', archetype: 'Upgrade', desc: 'Pierce one more enemy.', apply: function (w) { w.pierce += 1; w.level++; } });
    } else if (weapon.id === 'novaLauncher') {
      ups.push({ title: 'Nova Launcher: +Blast Radius', archetype: 'Upgrade', desc: '+22% explosion size.', apply: function (w) { w.explosionRadius *= 1.22; w.level++; } });
      ups.push({ title: 'Nova Launcher: +Blast Damage', archetype: 'Upgrade', desc: '+30% explosion damage.', apply: function (w) { w.damage *= 1.3; w.level++; } });
      ups.push({ title: 'Nova Launcher: +Rocket Speed', archetype: 'Upgrade', desc: 'Rockets travel 18% faster.', apply: function (w) { w.projSpeed *= 1.18; w.level++; } });
      ups.push({ title: 'Nova Launcher: Faster Reload', archetype: 'Upgrade', desc: '15% shorter cooldown.', apply: function (w) { w.cooldown *= 0.85; w.level++; } });
    }
    return ups;
  }

  var FALLBACK_UPGRADES = [
    { title: 'Emergency Heal', archetype: 'Survival', desc: 'Restore 30% HP.', type: 'fallback', apply: function (g) { var p = g.player; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3); } },
    { title: '+Max HP', archetype: 'Survival', desc: '+15 max HP and heal 15.', type: 'fallback', apply: function (g) { var p = g.player; p.maxHp += 15; p.hp = Math.min(p.hp + 15, p.maxHp); } }
  ];

  /* ---------- Input ---------- */

  function InputManager(canvas) {
    this.keys = {};
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerActive = false;
    this.canvas = canvas;
    var self = this;

    window.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });

    function setPointer(clientX, clientY, active) {
      var rect = canvas.getBoundingClientRect();
      self.pointerX = (clientX - rect.left) * (canvas.width / rect.width);
      self.pointerY = (clientY - rect.top) * (canvas.height / rect.height);
      self.pointerActive = active;
    }

    canvas.addEventListener('mousedown', function (e) {
      if (e.button === 0) setPointer(e.clientX, e.clientY, true);
    });
    canvas.addEventListener('mousemove', function (e) {
      if (self.pointerActive) setPointer(e.clientX, e.clientY, true);
    });
    window.addEventListener('mouseup', function () { self.pointerActive = false; });

    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      var t = e.touches[0];
      setPointer(t.clientX, t.clientY, true);
    }, { passive: false });
    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var t = e.touches[0];
      setPointer(t.clientX, t.clientY, true);
    }, { passive: false });
    canvas.addEventListener('touchend', function () { self.pointerActive = false; });
  }

  InputManager.prototype.moveVector = function () {
    var x = 0, y = 0;
    if (this.keys.KeyA || this.keys.ArrowLeft) x -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) x += 1;
    if (this.keys.KeyW || this.keys.ArrowUp) y -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) y += 1;
    if (x !== 0 || y !== 0) {
      var len = Math.sqrt(x * x + y * y);
      return { x: x / len, y: y / len };
    }
    return { x: 0, y: 0 };
  };

  /* ---------- Entities ---------- */

  function Player() {
    this.x = 0;
    this.y = 0;
    this.size = 18;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 220;
    this.pickupRadius = 36;
    this.invuln = 0;
  }

  Player.prototype.reset = function (cx, cy) {
    this.x = cx;
    this.y = cy;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 220;
    this.pickupRadius = 36;
    this.invuln = 0;
  };

  function Enemy() {
    this.active = false;
    this.x = 0; this.y = 0; this.r = 12;
    this.hp = 20; this.maxHp = 20; this.hitFlash = 0;
    this.speed = 60; this.damage = 8;
    this.xp = 5; this.score = 10;
    this.color = '#ff5c7a'; this.shape = 'circle';
  }

  Enemy.prototype.spawn = function (x, y, difficulty) {
    this.active = true;
    this.x = x; this.y = y;
    this.r = rand(10, 16);
    this.hp = 15 + difficulty * 4 + rand(0, 10);
    this.maxHp = this.hp;
    this.hitFlash = 0;
    this.speed = 45 + difficulty * 3 + rand(0, 20);
    this.damage = 6 + difficulty * 0.4;
    this.xp = 4 + Math.floor(difficulty * 0.5);
    this.score = 8 + Math.floor(difficulty);
    var roll = Math.random();
    if (roll < 0.25) {
      this.shape = 'triangle';
      this.color = '#ffc14d';
    } else if (roll < 0.625) {
      this.shape = 'circle';
      this.color = '#ff5c7a';
    } else {
      this.shape = 'square';
      this.color = '#ff5c7a';
    }
  };

  function Projectile() {
    this.active = false;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.r = 4; this.damage = 10;
    this.kind = 'bullet';
    this.explosionRadius = 0;
  }

  function Pickup() {
    this.active = false;
    this.x = 0; this.y = 0; this.value = 5; this.r = 6;
  }

  function Particle() {
    this.active = false;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.life = 0; this.maxLife = 0; this.color = '#fff'; this.size = 3;
  }

  /* ---------- Game ---------- */

  function Game(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new InputManager(canvas);
    this.status = 'menu';
    this.speed = 1;
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = getXpToNext(1);
    this.player = new Player();
    this.weapon = null;
    this.basicAttackCooldown = 0;
    this.effects = [];
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.spawnTimer = 0;
    this.difficulty = 0;
    this.levelUpOffers = [];
    this.hudDirty = true;
    this.lastHudUpdate = 0;
    this.lastTime = 0;
    this.rafId = 0;
    this._pauseLatch = false;
    this._upgradeLatch = false;
    this.width = 0;
    this.height = 0;
    this.best = loadBest();

    for (var i = 0; i < MAX_ENEMIES; i++) this.enemies.push(new Enemy());
    for (var j = 0; j < MAX_PROJECTILES; j++) this.projectiles.push(new Projectile());
    for (var k = 0; k < MAX_PICKUPS; k++) this.pickups.push(new Pickup());
    for (var m = 0; m < MAX_PARTICLES; m++) this.particles.push(new Particle());

    this.bindUI();
    this.resize();
    window.addEventListener('resize', this.resize.bind(this));
  }

  Game.prototype.bindUI = function () {
    var self = this;
    var $ = function (id) { return document.getElementById(id); };

    $('menu-best').textContent = this.best.score || 0;

    $('btn-start').addEventListener('click', function () { self.start(); });
    $('btn-restart-pause').addEventListener('click', function () { self.start(); });
    $('btn-restart-go').addEventListener('click', function () { self.start(); });
    $('btn-resume').addEventListener('click', function () { self.resume(); });
    $('btn-pause').addEventListener('click', function () { self.togglePause(); });

    function toggleHelp() { $('how-to-play').classList.toggle('is-visible'); }
    $('btn-how-menu').addEventListener('click', toggleHelp);
    $('btn-how-pause').addEventListener('click', toggleHelp);
    $('btn-help-top').addEventListener('click', toggleHelp);

    document.querySelectorAll('.hud-speed-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        self.setSpeed(parseInt(btn.dataset.speed, 10));
        document.querySelectorAll('.hud-speed-btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
      });
    });
  };

  Game.prototype.resize = function () {
    var stage = this.canvas.parentElement;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = stage.clientWidth;
    this.height = stage.clientHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Game.prototype.showOverlay = function (id) {
    document.querySelectorAll('.game-overlay').forEach(function (el) {
      el.classList.toggle('is-visible', el.id === id);
    });
  };

  Game.prototype.hideOverlays = function () {
    document.querySelectorAll('.game-overlay').forEach(function (el) { el.classList.remove('is-visible'); });
    document.getElementById('how-to-play').classList.remove('is-visible');
  };

  Game.prototype.start = function () {
    this.reset();
    this.status = 'playing';
    this.hideOverlays();
    document.getElementById('game-hud').classList.remove('is-hidden');
    this.hudDirty = true;
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.loop.bind(this));
  };

  Game.prototype.reset = function () {
    this.time = 0; this.score = 0; this.kills = 0;
    this.level = 1; this.xp = 0; this.xpToNext = getXpToNext(1);
    this.spawnTimer = 0; this.difficulty = 0;
    this.weapon = null;
    this.basicAttackCooldown = 0;
    this.effects = [];
    this.levelUpOffers = [];
    this.player.reset(this.width * 0.5, this.height * 0.5);
    this.enemies.forEach(function (e) { e.active = false; });
    this.projectiles.forEach(function (p) { p.active = false; });
    this.pickups.forEach(function (p) { p.active = false; });
    this.particles.forEach(function (p) { p.active = false; });
  };

  Game.prototype.setWeapon = function (id) {
    this.weapon = createWeapon(id);
    return !!this.weapon;
  };

  Game.prototype.setSpeed = function (s) { this.speed = s; };

  Game.prototype.togglePause = function () {
    if (this.status === 'playing') this.pause();
    else if (this.status === 'paused') this.resume();
  };

  Game.prototype.pause = function () {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.showOverlay('overlay-pause');
  };

  Game.prototype.resume = function () {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.hideOverlays();
    this.lastTime = performance.now();
  };

  Game.prototype.loop = function (now) {
    var dt = clamp((now - this.lastTime) / 1000, 0, MAX_DT);
    this.lastTime = now;
    if (this.status === 'playing') this.update(dt * this.speed);
    this.handleInput();
    this.render();
    if (now - this.lastHudUpdate > 100) {
      this.updateHud();
      this.lastHudUpdate = now;
    }
    this.rafId = requestAnimationFrame(this.loop.bind(this));
  };

  Game.prototype.handleInput = function () {
    if (this.status === 'level-up') {
      if (this._upgradeLatch) return;
      var choiceKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
      var picked = false;
      for (var ci = 0; ci < choiceKeys.length; ci++) {
        if (ci < this.levelUpOffers.length && this.input.keys[choiceKeys[ci]]) {
          this._upgradeLatch = true;
          this.applyLevelUpChoice(ci);
          picked = true;
          break;
        }
      }
      if (!picked) {
        var anyHeld = false;
        for (var hi = 0; hi < choiceKeys.length; hi++) {
          if (hi < this.levelUpOffers.length && this.input.keys[choiceKeys[hi]]) anyHeld = true;
        }
        if (!anyHeld) this._upgradeLatch = false;
      }
      return;
    }
    if (this.input.keys.Space || this.input.keys.Escape) {
      if (!this._pauseLatch) {
        this._pauseLatch = true;
        if (this.status === 'playing') this.pause();
        else if (this.status === 'paused') this.resume();
      }
    } else {
      this._pauseLatch = false;
    }
  };

  Game.prototype.update = function (dt) {
    this.time += dt;
    this.difficulty = this.time * 0.08 + this.level * 0.5;
    this.updatePlayer(dt);
    this.updateWeapons(dt);
    this.updateEffects(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.spawnEnemies(dt);
    this.checkCollisions();
    if (this.player.hp <= 0) this.endGame();
  };

  Game.prototype.updatePlayer = function (dt) {
    var p = this.player;
    var move = this.input.moveVector();
    var dx = move.x, dy = move.y;

    if (this.input.pointerActive && dx === 0 && dy === 0) {
      var d = distSq(p.x, p.y, this.input.pointerX, this.input.pointerY);
      if (d > 400) {
        var len = Math.sqrt(d);
        dx = (this.input.pointerX - p.x) / len;
        dy = (this.input.pointerY - p.y) / len;
      }
    }

    p.x += dx * p.speed * dt;
    p.y += dy * p.speed * dt;
    p.x = clamp(p.x, p.size, this.width - p.size);
    p.y = clamp(p.y, p.size, this.height - p.size);
    if (p.invuln > 0) p.invuln -= dt;
  };

  Game.prototype.updateBasicAttack = function (dt) {
    if (this.basicAttackCooldown > 0) {
      this.basicAttackCooldown -= dt;
      return;
    }
    var p = this.player;
    var target = this.findNearestEnemy();
    if (!target) return;
    var angle = Math.atan2(target.y - p.y, target.x - p.x);
    this.spawnProjectile(p.x, p.y, Math.cos(angle) * 400, Math.sin(angle) * 400, 8, 'bullet', 3);
    this.basicAttackCooldown = 0.45;
  };

  Game.prototype.updateWeapons = function (dt) {
    if (!this.weapon) {
      this.updateBasicAttack(dt);
      this.hudDirty = true;
      return;
    }
    var w = this.weapon;
    if (w.cooldownRemaining > 0) w.cooldownRemaining -= dt;
    w.update(this, dt);
    if (w.id !== 'arcField') w.tryAttack(this);
    this.hudDirty = true;
  };

  Game.prototype.updateEffects = function (dt) {
    for (var i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
  };

  Game.prototype.findNearestEnemy = function () {
    var p = this.player, best = null, bestD = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.active) continue;
      var d = distSq(p.x, p.y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  };

  Game.prototype.spawnProjectile = function (x, y, vx, vy, damage, kind, radius, explosionRadius) {
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) {
        pr.active = true;
        pr.x = x; pr.y = y; pr.vx = vx; pr.vy = vy;
        pr.damage = damage; pr.kind = kind || 'bullet';
        pr.r = radius || 4;
        pr.explosionRadius = explosionRadius || 0;
        return pr;
      }
    }
    return null;
  };

  Game.prototype.explodeAt = function (x, y, damage, radius) {
    var rSq = radius * radius;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.active) continue;
      if (distSq(x, y, e.x, e.y) <= (radius + e.r) * (radius + e.r)) {
        this.damageEnemy(e, damage);
      }
    }
    this.effects.push({ type: 'explosion', x: x, y: y, life: 0.35, maxLife: 0.35, radius: radius });
    this.spawnParticles(x, y, '#ffc14d', 14, 140);
  };

  Game.prototype.spawnEnemies = function (dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    var active = 0;
    for (var i = 0; i < this.enemies.length; i++) if (this.enemies[i].active) active++;
    var cap = Math.min(MAX_ENEMIES, 12 + Math.floor(this.difficulty * 2));
    if (active >= cap) return;
    var slot = null;
    for (var j = 0; j < this.enemies.length; j++) {
      if (!this.enemies[j].active) { slot = this.enemies[j]; break; }
    }
    if (!slot) return;
    var edge = (Math.random() * 4) | 0, x, y, pad = 30;
    if (edge === 0) { x = rand(0, this.width); y = -pad; }
    else if (edge === 1) { x = this.width + pad; y = rand(0, this.height); }
    else if (edge === 2) { x = rand(0, this.width); y = this.height + pad; }
    else { x = -pad; y = rand(0, this.height); }
    slot.spawn(x, y, this.difficulty);
    this.spawnTimer = Math.max(0.25, 1.1 - this.difficulty * 0.04);
  };

  Game.prototype.updateEnemies = function (dt) {
    var p = this.player;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.active) continue;
      var d = Math.sqrt(distSq(e.x, e.y, p.x, p.y)) || 1;
      e.x += ((p.x - e.x) / d) * e.speed * dt;
      e.y += ((p.y - e.y) / d) * e.speed * dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;
    }
  };

  Game.prototype.updateProjectiles = function (dt) {
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < -40 || pr.x > this.width + 40 || pr.y < -40 || pr.y > this.height + 40) {
        pr.active = false;
      }
    }
  };

  Game.prototype.updatePickups = function (dt) {
    var p = this.player, magnet = p.pickupRadius;
    for (var i = 0; i < this.pickups.length; i++) {
      var pk = this.pickups[i];
      if (!pk.active) continue;
      var d = distSq(p.x, p.y, pk.x, pk.y);
      if (d < magnet * magnet * 4) {
        var len = Math.sqrt(d) || 1;
        pk.x += ((p.x - pk.x) / len) * 280 * dt;
        pk.y += ((p.y - pk.y) / len) * 280 * dt;
      }
      if (d < (p.size + pk.r) * (p.size + pk.r)) {
        this.addXp(pk.value);
        this.spawnParticles(pk.x, pk.y, '#7c6bff', 6, 80);
        pk.active = false;
      }
    }
  };

  Game.prototype.updateParticles = function (dt) {
    for (var i = 0; i < this.particles.length; i++) {
      var pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.96; pt.vy *= 0.96;
      if (pt.life <= 0) pt.active = false;
    }
  };

  Game.prototype.checkCollisions = function () {
    var p = this.player;
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) continue;
      for (var j = 0; j < this.enemies.length; j++) {
        var e = this.enemies[j];
        if (!e.active) continue;
        var hitR = pr.r + e.r;
        if (distSq(pr.x, pr.y, e.x, e.y) < hitR * hitR) {
          pr.active = false;
          if (pr.kind === 'rocket') {
            this.explodeAt(pr.x, pr.y, pr.damage, pr.explosionRadius);
          } else {
            this.damageEnemy(e, pr.damage);
          }
          break;
        }
      }
    }
    if (p.invuln <= 0) {
      for (var k = 0; k < this.enemies.length; k++) {
        var en = this.enemies[k];
        if (!en.active) continue;
        var touchR = p.size * 0.7 + en.r;
        if (distSq(p.x, p.y, en.x, en.y) < touchR * touchR) {
          p.hp -= en.damage;
          p.invuln = 0.4;
          this.spawnParticles(p.x, p.y, '#3dffa8', 10, 120);
          this.hudDirty = true;
        }
      }
    }
  };

  Game.prototype.damageEnemy = function (e, amount) {
    if (!e.active) return;
    e.hp -= amount;
    e.hitFlash = 0.15;
    if (e.hp <= 0) this.killEnemy(e);
  };

  Game.prototype.killEnemy = function (e) {
    e.active = false;
    this.kills++;
    this.score += e.score;
    this.spawnPickup(e.x, e.y, e.xp);
    this.spawnParticles(e.x, e.y, e.color, 12, 160);
    this.hudDirty = true;
  };

  Game.prototype.spawnPickup = function (x, y, value) {
    for (var i = 0; i < this.pickups.length; i++) {
      var pk = this.pickups[i];
      if (!pk.active) {
        pk.active = true; pk.x = x; pk.y = y; pk.value = value;
        return;
      }
    }
  };

  Game.prototype.spawnParticles = function (x, y, color, count, speed) {
    var spawned = 0;
    for (var i = 0; i < this.particles.length && spawned < count; i++) {
      var pt = this.particles[i];
      if (pt.active) continue;
      pt.active = true; pt.x = x; pt.y = y;
      var a = rand(0, Math.PI * 2), s = rand(speed * 0.3, speed);
      pt.vx = Math.cos(a) * s; pt.vy = Math.sin(a) * s;
      pt.life = rand(0.2, 0.5); pt.maxLife = pt.life;
      pt.color = color; pt.size = rand(2, 4);
      spawned++;
    }
  };

  Game.prototype.addXp = function (amount) {
    this.xp += amount;
    this.score += amount;
    this.hudDirty = true;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.levelUp();
    }
  };

  Game.prototype.levelUp = function () {
    this.level++;
    this.xpToNext = getXpToNext(this.level);
    this.status = 'level-up';
    this.buildLevelUpOffers();
    this.showLevelUp();
    this.hudDirty = true;
  };

  Game.prototype.buildLevelUpOffers = function () {
    var offers = [];

    if (!this.weapon) {
      var ids = Object.keys(WEAPON_CATALOG).slice();
      while (ids.length) {
        var idx = (Math.random() * ids.length) | 0;
        var wid = ids.splice(idx, 1)[0];
        var cat = WEAPON_CATALOG[wid];
        offers.push({
          type: 'weapon',
          weaponId: wid,
          title: cat.name,
          archetype: cat.archetype,
          desc: cat.tagline,
          detail: cat.description
        });
      }
    } else {
      var pool = [];
      var ups = getWeaponUpgrades(this.weapon);
      for (var u = 0; u < ups.length; u++) {
        pool.push({
          type: 'weaponUpgrade',
          weaponRef: this.weapon,
          title: ups[u].title,
          archetype: ups[u].archetype,
          desc: ups[u].desc,
          applyFn: ups[u].apply
        });
      }
      if (Math.random() < 0.15) {
        var fb = FALLBACK_UPGRADES[(Math.random() * FALLBACK_UPGRADES.length) | 0];
        pool.push({ type: 'fallback', title: fb.title, archetype: fb.archetype, desc: fb.desc, applyGame: fb.apply });
      }
      while (offers.length < UPGRADES_PER_LEVEL && pool.length) {
        var pi = (Math.random() * pool.length) | 0;
        offers.push(pool.splice(pi, 1)[0]);
      }
    }
    this.levelUpOffers = offers;
  };

  Game.prototype.showLevelUp = function () {
    var self = this;
    var grid = document.getElementById('upgrade-grid');
    var hint = document.getElementById('levelup-hint');
    if (hint) {
      var maxKey = this.levelUpOffers.length;
      hint.textContent = 'Choose a weapon or upgrade. Press 1' +
        (maxKey > 1 ? '–' + maxKey : '') + ' or tap a card.';
    }
    grid.innerHTML = '';
    this.levelUpOffers.forEach(function (offer, i) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.innerHTML =
        '<span class="upgrade-card__key">[' + (i + 1) + ']</span>' +
        '<span class="upgrade-card__archetype">' + offer.archetype + '</span>' +
        '<div class="upgrade-card__title">' + offer.title + '</div>' +
        '<p class="upgrade-card__desc">' + offer.desc + '</p>';
      card.addEventListener('click', function () { self.applyLevelUpChoice(i); });
      grid.appendChild(card);
    });
    this.showOverlay('overlay-levelup');
  };

  Game.prototype.applyLevelUpChoice = function (index) {
    if (this.status !== 'level-up') return;
    var offer = this.levelUpOffers[index];
    if (!offer) return;
    if (offer.type === 'weapon') {
      this.setWeapon(offer.weaponId);
    } else if (offer.type === 'weaponUpgrade') {
      offer.applyFn(offer.weaponRef);
    } else if (offer.type === 'fallback') {
      offer.applyGame(this);
    }
    this.status = 'playing';
    this.hideOverlays();
    this.lastTime = performance.now();
    this.hudDirty = true;
  };

  Game.prototype.endGame = function () {
    this.status = 'game-over';
    var data = { score: this.score, time: this.time, level: this.level, kills: this.kills };
    if (this.score > (this.best.score || 0)) {
      this.best = data;
      saveBest(data);
    }
    document.getElementById('go-score').textContent = this.score;
    document.getElementById('go-best').textContent = this.best.score || 0;
    document.getElementById('go-time').textContent = formatTime(this.time);
    document.getElementById('go-level').textContent = this.level;
    document.getElementById('go-kills').textContent = this.kills;
    document.getElementById('menu-best').textContent = this.best.score || 0;
    this.showOverlay('overlay-gameover');
    document.getElementById('game-hud').classList.add('is-hidden');
  };

  Game.prototype.getWeaponHudInfo = function () {
    if (!this.weapon) {
      var ready = this.basicAttackCooldown <= 0 ? 'Ready' : this.basicAttackCooldown.toFixed(1) + 's';
      return { names: 'Basic Pulse', ready: ready };
    }
    var ready = this.weapon.cooldownRemaining <= 0 ? 'Ready' : this.weapon.cooldownRemaining.toFixed(1) + 's';
    return { names: this.weapon.name, ready: ready };
  };

  Game.prototype.updateHud = function () {
    if (!this.hudDirty && this.status !== 'playing') return;
    var p = this.player;
    var wh = this.getWeaponHudInfo();
    document.getElementById('hud-hp-fill').style.width = (p.hp / p.maxHp * 100) + '%';
    document.getElementById('hud-hp-text').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
    document.getElementById('hud-level').textContent = this.level;
    document.getElementById('hud-xp-fill').style.width = (this.xp / this.xpToNext * 100) + '%';
    document.getElementById('hud-score').textContent = this.score;
    document.getElementById('hud-time').textContent = formatTime(this.time);
    document.getElementById('hud-weapons').textContent = wh.names;
    document.getElementById('hud-cooldown').textContent = wh.ready;
    this.hudDirty = false;
  };

  Game.prototype.drawEnemyHealthBorder = function (ctx, e) {
    if (!e.maxHp) return;
    var ratio = clamp(e.hp / e.maxHp, 0, 1);
    var lw = 2;

    ctx.save();
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = e.shape === 'circle' ? 'round' : 'butt';

    if (e.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(61, 255, 168, 0.12)';
      ctx.stroke();

      if (ratio > 0.001) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.strokeStyle = '#3dffa8';
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      var perimeter = traceEnemyShape(ctx, e.x, e.y, e.r, e.shape);
      ctx.strokeStyle = 'rgba(61, 255, 168, 0.12)';
      ctx.setLineDash([]);
      ctx.stroke();

      if (ratio > 0.001) {
        ctx.beginPath();
        traceEnemyShape(ctx, e.x, e.y, e.r, e.shape);
        ctx.strokeStyle = '#3dffa8';
        ctx.setLineDash([perimeter * ratio, perimeter]);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  Game.prototype.render = function () {
    var ctx = this.ctx, w = this.width, h = this.height;
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx, w, h);

    for (var i = 0; i < this.pickups.length; i++) {
      var pk = this.pickups[i];
      if (!pk.active) continue;
      ctx.save();
      ctx.translate(pk.x, pk.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7c6bff';
      ctx.fillRect(-pk.r, -pk.r, pk.r * 2, pk.r * 2);
      ctx.restore();
    }

    for (var j = 0; j < this.enemies.length; j++) {
      var e = this.enemies[j];
      if (!e.active) continue;
      ctx.save();
      if (e.hitFlash > 0 && Math.floor(e.hitFlash * 20) % 2 === 0) ctx.globalAlpha = 0.45;
      ctx.fillStyle = e.color;
      if (e.shape === 'triangle') {
        ctx.beginPath();
        traceEnemyShape(ctx, e.x, e.y, e.r, e.shape);
        ctx.fill();
      } else if (e.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2);
      }
      ctx.restore();
      this.drawEnemyHealthBorder(ctx, e);
    }

    if (this.weapon) {
      this.weapon.render(ctx, this);
    }

    for (var k = 0; k < this.projectiles.length; k++) {
      var pr = this.projectiles[k];
      if (!pr.active) continue;
      ctx.fillStyle = pr.kind === 'rocket' ? '#ffc14d' : '#3dffa8';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (var ef = 0; ef < this.effects.length; ef++) {
      var fx = this.effects[ef];
      var alpha = fx.life / fx.maxLife;
      ctx.globalAlpha = alpha;
      if (fx.type === 'beam') {
        ctx.strokeStyle = '#3dffa8';
        ctx.lineWidth = fx.width;
        ctx.shadowColor = '#3dffa8';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(fx.x1, fx.y1);
        ctx.lineTo(fx.x2, fx.y2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (fx.type === 'explosion') {
        ctx.strokeStyle = '#ffc14d';
        ctx.fillStyle = 'rgba(255, 193, 77, 0.2)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.radius * (1 - alpha * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    for (var m = 0; m < this.particles.length; m++) {
      var pt = this.particles[m];
      if (!pt.active) continue;
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.globalAlpha = 1;
    }

    var p = this.player;
    if (this.status !== 'menu' && this.status !== 'game-over') {
      ctx.save();
      if (p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0) ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#3dffa8';
      ctx.strokeStyle = '#5fffb8';
      ctx.lineWidth = 2;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.strokeRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }
  };

  Game.prototype.drawGrid = function (ctx, w, h) {
    ctx.strokeStyle = 'rgba(61, 255, 168, 0.04)';
    ctx.lineWidth = 1;
    var step = 40;
    for (var x = 0; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (var y = 0; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  };

  var canvas = document.getElementById('game-canvas');
  var game = new Game(canvas);
  game.loop(performance.now());
})();
