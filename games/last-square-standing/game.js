(function () {
  'use strict';

  var STORAGE_KEY = 'bobit-lss-best';
  var MAX_DT = 0.05;
  var MAX_ENEMIES = 80;
  var MAX_PROJECTILES = 100;
  var MAX_PICKUPS = 40;
  var MAX_PARTICLES = 150;

  var UPGRADE_POOL = [
    { id: 'fireRate', title: '+Fire Rate', desc: 'Shoot 15% faster.', apply: function (p) { p.fireRate *= 1.15; } },
    { id: 'damage', title: '+Projectile Damage', desc: '+25% projectile damage.', apply: function (p) { p.damage *= 1.25; } },
    { id: 'moveSpeed', title: '+Move Speed', desc: '+12% movement speed.', apply: function (p) { p.speed *= 1.12; } },
    { id: 'maxHp', title: '+Max HP', desc: '+20 max HP and heal 20.', apply: function (p) { p.maxHp += 20; p.hp = Math.min(p.hp + 20, p.maxHp); } },
    { id: 'heal', title: 'Heal', desc: 'Restore 35% of max HP.', apply: function (p) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35); } },
    { id: 'projSpeed', title: '+Projectile Speed', desc: 'Projectiles travel 20% faster.', apply: function (p) { p.projSpeed *= 1.2; } },
    { id: 'multishot', title: '+Multi Shot', desc: 'Fire an extra projectile.', apply: function (p) { p.multishot = Math.min(p.multishot + 1, 6); } },
    { id: 'pickup', title: '+Pickup Radius', desc: 'Collect XP from farther away.', apply: function (p) { p.pickupRadius *= 1.25; } }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function distSq(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function formatTime(s) {
    var m = Math.floor(s / 60);
    var sec = Math.floor(s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  function loadBest() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { score: 0 };
    } catch (e) {
      return { score: 0 };
    }
  }

  function saveBest(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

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

    canvas.addEventListener('mousedown', function (e) { setPointer(e.clientX, e.clientY, true); });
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
    if (this.keys.KeyW || this.keys.ArrowUp) y -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) y += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) x -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) x += 1;
    if (x !== 0 || y !== 0) {
      var len = Math.sqrt(x * x + y * y);
      return { x: x / len, y: y / len, fromPointer: false };
    }
    return { x: 0, y: 0, fromPointer: false };
  };

  /* ---------- Entities ---------- */

  function Player() {
    this.x = 0;
    this.y = 0;
    this.size = 18;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 220;
    this.damage = 12;
    this.fireRate = 2.2;
    this.fireCooldown = 0;
    this.projSpeed = 480;
    this.multishot = 1;
    this.pickupRadius = 36;
    this.invuln = 0;
  }

  Player.prototype.reset = function (cx, cy) {
    this.x = cx;
    this.y = cy;
    this.hp = 100;
    this.maxHp = 100;
    this.speed = 220;
    this.damage = 12;
    this.fireRate = 2.2;
    this.fireCooldown = 0;
    this.projSpeed = 480;
    this.multishot = 1;
    this.pickupRadius = 36;
    this.invuln = 0;
  };

  function Enemy() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.r = 12;
    this.hp = 20;
    this.speed = 60;
    this.damage = 8;
    this.xp = 5;
    this.score = 10;
    this.color = '#ff5c7a';
    this.shape = 'circle';
  }

  Enemy.prototype.spawn = function (x, y, difficulty) {
    this.active = true;
    this.x = x;
    this.y = y;
    this.r = rand(10, 16) + difficulty * 0.5;
    this.hp = 15 + difficulty * 4 + rand(0, 10);
    this.speed = 45 + difficulty * 3 + rand(0, 20);
    this.damage = 6 + difficulty * 0.4;
    this.xp = 4 + Math.floor(difficulty * 0.5);
    this.score = 8 + Math.floor(difficulty);
    this.shape = Math.random() < 0.25 ? 'triangle' : 'circle';
    this.color = this.shape === 'triangle' ? '#ffc14d' : '#ff5c7a';
  };

  function Projectile() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.r = 4;
    this.damage = 10;
  }

  function Pickup() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.value = 5;
    this.r = 6;
  }

  function Particle() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.life = 0;
    this.maxLife = 0;
    this.color = '#fff';
    this.size = 3;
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
    this.xpToNext = 25;
    this.player = new Player();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.spawnTimer = 0;
    this.difficulty = 0;
    this.selectedUpgrades = [];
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

    function toggleHelp() {
      $('how-to-play').classList.toggle('is-visible');
    }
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
    document.querySelectorAll('.game-overlay').forEach(function (el) {
      el.classList.remove('is-visible');
    });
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
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 25;
    this.spawnTimer = 0;
    this.difficulty = 0;
    this.selectedUpgrades = [];
    this.player.reset(this.width * 0.5, this.height * 0.5);

    this.enemies.forEach(function (e) { e.active = false; });
    this.projectiles.forEach(function (p) { p.active = false; });
    this.pickups.forEach(function (p) { p.active = false; });
    this.particles.forEach(function (p) { p.active = false; });
  };

  Game.prototype.setSpeed = function (s) {
    this.speed = s;
  };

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

    if (this.status === 'playing') {
      this.update(dt * this.speed);
    }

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
      if (this.input.keys.Digit1) { this._upgradeLatch = true; this.applyUpgrade(0); }
      else if (this.input.keys.Digit2) { this._upgradeLatch = true; this.applyUpgrade(1); }
      else if (this.input.keys.Digit3) { this._upgradeLatch = true; this.applyUpgrade(2); }
      else if (!this.input.keys.Digit1 && !this.input.keys.Digit2 && !this.input.keys.Digit3) {
        this._upgradeLatch = false;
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
    this._upgradeLatch = false;
    }
  };

  Game.prototype.update = function (dt) {
    this.time += dt;
    this.difficulty = this.time * 0.08 + this.level * 0.5;
    this.updatePlayer(dt);
    this.updateShooting(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.spawnEnemies(dt);
    this.checkCollisions();

    if (this.player.hp <= 0) {
      this.endGame();
    }
  };

  Game.prototype.updatePlayer = function (dt) {
    var p = this.player;
    var move = this.input.moveVector();
    var dx = move.x;
    var dy = move.y;

    if (this.input.pointerActive && (dx === 0 && dy === 0)) {
      var dist = distSq(p.x, p.y, this.input.pointerX, this.input.pointerY);
      if (dist > 400) {
        var d = Math.sqrt(dist);
        dx = (this.input.pointerX - p.x) / d;
        dy = (this.input.pointerY - p.y) / d;
      }
    }

    p.x += dx * p.speed * dt;
    p.y += dy * p.speed * dt;
    p.x = clamp(p.x, p.size, this.width - p.size);
    p.y = clamp(p.y, p.size, this.height - p.size);

    if (p.invuln > 0) p.invuln -= dt;
    if (p.fireCooldown > 0) p.fireCooldown -= dt;
  };

  Game.prototype.findNearestEnemy = function () {
    var p = this.player;
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.active) continue;
      var d = distSq(p.x, p.y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  };

  Game.prototype.updateShooting = function (dt) {
    var p = this.player;
    if (p.fireCooldown > 0) return;
    var target = this.findNearestEnemy();
    if (!target) return;

    var angle = Math.atan2(target.y - p.y, target.x - p.x);
    var count = p.multishot;
    var spread = count > 1 ? 0.35 : 0;

    for (var i = 0; i < count; i++) {
      var a = angle + (i - (count - 1) / 2) * spread;
      this.fireProjectile(p.x, p.y, Math.cos(a) * p.projSpeed, Math.sin(a) * p.projSpeed, p.damage);
    }

    p.fireCooldown = 1 / p.fireRate;
  };

  Game.prototype.fireProjectile = function (x, y, vx, vy, damage) {
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) {
        pr.active = true;
        pr.x = x;
        pr.y = y;
        pr.vx = vx;
        pr.vy = vy;
        pr.damage = damage;
        return;
      }
    }
  };

  Game.prototype.spawnEnemies = function (dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    var active = 0;
    for (var i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].active) active++;
    }

    var cap = Math.min(MAX_ENEMIES, 12 + Math.floor(this.difficulty * 2));
    if (active >= cap) return;

    var slot = null;
    for (var j = 0; j < this.enemies.length; j++) {
      if (!this.enemies[j].active) { slot = this.enemies[j]; break; }
    }
    if (!slot) return;

    var edge = (Math.random() * 4) | 0;
    var x, y;
    var pad = 30;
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
    }
  };

  Game.prototype.updateProjectiles = function (dt) {
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < -20 || pr.x > this.width + 20 || pr.y < -20 || pr.y > this.height + 20) {
        pr.active = false;
      }
    }
  };

  Game.prototype.updatePickups = function (dt) {
    var p = this.player;
    var magnet = p.pickupRadius;
    for (var i = 0; i < this.pickups.length; i++) {
      var pk = this.pickups[i];
      if (!pk.active) continue;
      var d = distSq(p.x, p.y, pk.x, pk.y);
      if (d < magnet * magnet * 4) {
        var dist = Math.sqrt(d) || 1;
        pk.x += ((p.x - pk.x) / dist) * 280 * dt;
        pk.y += ((p.y - pk.y) / dist) * 280 * dt;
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
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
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
          e.hp -= pr.damage;
          if (e.hp <= 0) this.killEnemy(e);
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
        pk.active = true;
        pk.x = x;
        pk.y = y;
        pk.value = value;
        return;
      }
    }
  };

  Game.prototype.spawnParticles = function (x, y, color, count, speed) {
    var spawned = 0;
    for (var i = 0; i < this.particles.length && spawned < count; i++) {
      var pt = this.particles[i];
      if (pt.active) continue;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      var a = rand(0, Math.PI * 2);
      var s = rand(speed * 0.3, speed);
      pt.vx = Math.cos(a) * s;
      pt.vy = Math.sin(a) * s;
      pt.life = rand(0.2, 0.5);
      pt.maxLife = pt.life;
      pt.color = color;
      pt.size = rand(2, 4);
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
    this.xpToNext = Math.floor(25 + this.level * 12);
    this.status = 'level-up';
    this.showLevelUp();
    this.hudDirty = true;
  };

  Game.prototype.showLevelUp = function () {
    var self = this;
    var pool = UPGRADE_POOL.slice();
    this.selectedUpgrades = [];
    for (var i = 0; i < 3 && pool.length; i++) {
      var idx = (Math.random() * pool.length) | 0;
      this.selectedUpgrades.push(pool.splice(idx, 1)[0]);
    }

    var grid = document.getElementById('upgrade-grid');
    grid.innerHTML = '';
    this.selectedUpgrades.forEach(function (up, i) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.innerHTML =
        '<span class="upgrade-card__key">[' + (i + 1) + ']</span>' +
        '<div class="upgrade-card__title">' + up.title + '</div>' +
        '<p class="upgrade-card__desc">' + up.desc + '</p>';
      card.addEventListener('click', function () { self.applyUpgrade(i); });
      grid.appendChild(card);
    });

    this.showOverlay('overlay-levelup');
  };

  Game.prototype.applyUpgrade = function (index) {
    if (this.status !== 'level-up') return;
    var up = this.selectedUpgrades[index];
    if (!up) return;
    up.apply(this.player);
    this.status = 'playing';
    this.hideOverlays();
    this.lastTime = performance.now();
    this.hudDirty = true;
  };

  Game.prototype.endGame = function () {
    this.status = 'game-over';
    var data = {
      score: this.score,
      time: this.time,
      level: this.level,
      kills: this.kills
    };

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

  Game.prototype.updateHud = function () {
    if (!this.hudDirty && this.status !== 'playing') return;
    var p = this.player;
    document.getElementById('hud-hp-fill').style.width = (p.hp / p.maxHp * 100) + '%';
    document.getElementById('hud-hp-text').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp;
    document.getElementById('hud-level').textContent = this.level;
    document.getElementById('hud-xp-fill').style.width = (this.xp / this.xpToNext * 100) + '%';
    document.getElementById('hud-score').textContent = this.score;
    document.getElementById('hud-time').textContent = formatTime(this.time);
    this.hudDirty = false;
  };

  Game.prototype.render = function () {
    var ctx = this.ctx;
    var w = this.width;
    var h = this.height;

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
      ctx.shadowColor = '#7c6bff';
      ctx.shadowBlur = 8;
      ctx.fillRect(-pk.r, -pk.r, pk.r * 2, pk.r * 2);
      ctx.restore();
    }

    for (var j = 0; j < this.enemies.length; j++) {
      var e = this.enemies[j];
      if (!e.active) continue;
      ctx.fillStyle = e.color;
      ctx.strokeStyle = e.color;
      if (e.shape === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - e.r);
        ctx.lineTo(e.x + e.r, e.y + e.r);
        ctx.lineTo(e.x - e.r, e.y + e.r);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (var k = 0; k < this.projectiles.length; k++) {
      var pr = this.projectiles[k];
      if (!pr.active) continue;
      ctx.fillStyle = '#3dffa8';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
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
      if (p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0) {
        ctx.globalAlpha = 0.5;
      }
      ctx.fillStyle = '#3dffa8';
      ctx.strokeStyle = '#5fffb8';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#3dffa8';
      ctx.shadowBlur = 12;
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
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (var y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  };

  /* ---------- Boot ---------- */

  var canvas = document.getElementById('game-canvas');
  var game = new Game(canvas);

  game.loop(performance.now());
})();
