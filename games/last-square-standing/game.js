(function () {
  'use strict';

  var STORAGE_KEY = 'bobit-ss-best';
  var MAX_DT = 0.05;
  var MAX_ENEMIES = 80;
  var MAX_PROJECTILES = 260;
  var MAX_PICKUPS = 40;
  var MAX_PARTICLES = 150;
  var DEBUG = false;
  var DEBUG_XP_MULT = 0.1;
  var LEVEL_UP_HEAL = 10;
  var SKILL_MAX_RANK = 10;
  var TIER_UNLOCK_LEVEL = {
    1: 0,
    2: 10,
    3: 25
  };

  function getXpToNext(level) {
    var need = Math.floor(25 + Math.max(0, level) * 12);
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

  function angleDelta(from, to) {
    var d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return distSq(px, py, x1, y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    var nx = x1 + t * dx, ny = y1 + t * dy;
    return distSq(px, py, nx, ny);
  }

  var FLAME_COLORS = ['#fff3a0', '#ffd24a', '#ff9a1f', '#ff5a1f', '#ff3b1f'];

  /* ---------- Weapon definitions ---------- */

  var WEAPON_CATALOG = {
    needlestorm: {
      id: 'needlestorm',
      name: 'Needlestorm',
      archetype: 'Run & Gun',
      icon: '⋮',
      tagline: 'Become a wall of bullets. Fast, chaotic, relentless.',
      description: 'Very fast fire rate, low damage per hit, slight spread. Great while moving.'
    },
    flamethrower: {
      id: 'flamethrower',
      name: 'Phoenix Breath',
      archetype: 'Inferno',
      icon: '☄',
      tagline: 'A living cone of fire that hunts the nearest foe.',
      description: 'Continuous flame stream that turns toward nearby enemies. Hotter up close.'
    },
    hyperLance: {
      id: 'hyperLance',
      name: 'Hyper Lance',
      archetype: 'Laser',
      icon: '━',
      tagline: 'Line them up. One laser pierces the swarm.',
      description: 'Slow-charging railgun beam pierces multiple enemies in a straight line.'
    },
    novaLauncher: {
      id: 'novaLauncher',
      name: 'Nova Launcher',
      archetype: 'Crowd Control',
      icon: '✦',
      tagline: 'Explosive crowd control. Clumps disappear.',
      description: 'Slow rockets explode on impact, damaging everything nearby.'
    }
  };

  function createWeapon(id) {
    if (id === 'needlestorm') return new NeedlestormWeapon();
    if (id === 'flamethrower') return new FlamethrowerWeapon();
    if (id === 'hyperLance') return new HyperLanceWeapon();
    if (id === 'novaLauncher') return new NovaLauncherWeapon();
    return null;
  }

  function NeedlestormWeapon() {
    this.id = 'needlestorm';
    this.name = 'Needlestorm';
    this.baseDamage = 5;
    this.baseFireRate = 7;
    this.baseSpread = 0.18;
    this.baseProjSpeed = 520;
    this.baseProjectileCount = 1;
    this.ranks = { damage: 0, reload: 0, projectiles: 0, spread: 0 };
    this.cooldownRemaining = 0;
    this.applyRanks();
  }

  NeedlestormWeapon.prototype.applyRanks = function () {
    this.damage = this.baseDamage * (1 + this.ranks.damage * 0.25);
    this.fireRate = this.baseFireRate * (1 + this.ranks.reload * 0.15);
    this.spread = this.baseSpread * Math.pow(0.85, this.ranks.spread);
    this.projSpeed = this.baseProjSpeed;
    this.projectileCount = this.baseProjectileCount + this.ranks.projectiles;
  };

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
      game.spawnProjectile(p.x, p.y, Math.cos(a) * this.projSpeed, Math.sin(a) * this.projSpeed, this.damage, 'needle', 2.5);
    }
    this.cooldownRemaining = this.getCooldown();
  };

  NeedlestormWeapon.prototype.render = function () { };

  function FlamethrowerWeapon() {
    this.id = 'flamethrower';
    this.name = 'Phoenix Breath';
    this.baseDamage = 3.2;
    this.baseTurnRate = 3.2;
    this.baseWidth = 0.42;
    this.baseRange = 190;
    this.baseSpeed = 300;
    this.emitRate = 96;
    this.ranks = { damage: 0, rotation: 0, width: 0, range: 0 };
    this.aimAngle = 0;
    this.hasAim = false;
    this.engaged = false;
    this.emitAcc = 0;
    this.cooldownRemaining = 0;
    this.applyRanks();
  }

  FlamethrowerWeapon.prototype.applyRanks = function () {
    this.damage = this.baseDamage * (1 + this.ranks.damage * 0.25);
    this.turnRate = this.baseTurnRate * (1 + this.ranks.rotation * 0.28);
    this.width = this.baseWidth * (1 + this.ranks.width * 0.15);
    this.range = this.baseRange * (1 + this.ranks.range * 0.12);
    this.projSpeed = this.baseSpeed;
  };

  FlamethrowerWeapon.prototype.getCooldown = function () { return 0; };

  FlamethrowerWeapon.prototype.update = function (game, dt) {
    var p = game.player;
    var target = game.findNearestEnemyInRange(this.range);
    this.engaged = !!target;

    if (target) {
      var desired = Math.atan2(target.y - p.y, target.x - p.x);
      if (!this.hasAim) {
        this.aimAngle = desired;
        this.hasAim = true;
      } else {
        var diff = angleDelta(this.aimAngle, desired);
        var step = this.turnRate * dt;
        if (Math.abs(diff) <= step) this.aimAngle = desired;
        else this.aimAngle += (diff > 0 ? 1 : -1) * step;
      }

      this.emitAcc += this.emitRate * dt;
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1;
        this.emitFlame(game);
      }
    } else {
      this.emitAcc = 0;
    }
  };

  FlamethrowerWeapon.prototype.emitFlame = function (game) {
    var p = game.player;
    var half = this.width * 0.5;
    var offset = rand(-half, half);
    var t = half > 0.001 ? Math.abs(offset) / half : 0;
    var angle = this.aimAngle + offset;
    var speed = this.projSpeed * rand(0.85, 1.12);
    var size = rand(4.2, 5.6) * (1 - t * 0.72) + 1.2;
    var color = FLAME_COLORS[Math.min(FLAME_COLORS.length - 1, (t * (FLAME_COLORS.length - 1) + rand(0, 0.6)) | 0)];
    var life = (this.range / speed) * rand(0.92, 1.08);
    game.spawnFlameParticle(p.x, p.y, Math.cos(angle) * speed, Math.sin(angle) * speed, this.damage, size, color, this.range, life);
  };

  FlamethrowerWeapon.prototype.tryAttack = function () { /* continuous in update */ };

  FlamethrowerWeapon.prototype.render = function (ctx, game) {
    if (!this.hasAim) return;
    var p = game.player;
    var reach = Math.min(36, this.range * 0.18);
    ctx.save();
    ctx.strokeStyle = this.engaged ? 'rgba(255, 140, 40, 0.45)' : 'rgba(255, 140, 40, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(this.aimAngle) * reach, p.y + Math.sin(this.aimAngle) * reach);
    ctx.stroke();
    ctx.restore();
  };

  function HyperLanceWeapon() {
    this.id = 'hyperLance';
    this.name = 'Hyper Lance';
    this.baseDamage = 42;
    this.baseCooldown = 1.15;
    this.baseBeamWidth = 14;
    this.basePierce = 4;
    this.ranks = { damage: 0, reload: 0, width: 0, pierce: 0 };
    this.cooldownRemaining = 0;
    this.applyRanks();
  }

  HyperLanceWeapon.prototype.applyRanks = function () {
    this.damage = this.baseDamage * (1 + this.ranks.damage * 0.25);
    this.cooldown = this.baseCooldown * Math.pow(0.88, this.ranks.reload);
    this.beamWidth = this.baseBeamWidth * (1 + this.ranks.width * 0.15);
    this.pierce = this.basePierce + this.ranks.pierce;
  };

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
    this.baseDamage = 28;
    this.baseCooldown = 1.7;
    this.baseProjSpeed = 260;
    this.baseExplosionRadius = 58;
    this.ranks = { damage: 0, reload: 0, blast: 0, speed: 0 };
    this.cooldownRemaining = 0;
    this.applyRanks();
  }

  NovaLauncherWeapon.prototype.applyRanks = function () {
    this.damage = this.baseDamage * (1 + this.ranks.damage * 0.25);
    this.cooldown = this.baseCooldown * Math.pow(0.88, this.ranks.reload);
    this.explosionRadius = this.baseExplosionRadius * (1 + this.ranks.blast * 0.15);
    this.projSpeed = this.baseProjSpeed * (1 + this.ranks.speed * 0.12);
  };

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

  /* ---------- Skill progression trees ---------- */

  function pctPlus(rank, step) {
    return '+' + Math.round(rank * step * 100) + '%';
  }

  function pctMinus(rank, factor) {
    var mult = Math.pow(factor, rank);
    return '-' + Math.round((1 - mult) * 100) + '%';
  }

  function placeholderSkill(id, label) {
    return {
      id: id,
      label: label,
      maxRank: SKILL_MAX_RANK,
      placeholder: true,
      format: function () { return '—'; }
    };
  }

  function getProgressionTiers(weaponId) {
    var tier1 = [];
    if (weaponId === 'needlestorm') {
      tier1 = [
        { id: 'damage', label: 'Damage', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.25); } },
        { id: 'reload', label: 'Fire Rate', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.15); } },
        { id: 'projectiles', label: 'Needles', maxRank: SKILL_MAX_RANK, format: function (r) { return '+' + r; } },
        { id: 'spread', label: 'Spread', maxRank: SKILL_MAX_RANK, format: function (r) { return pctMinus(r, 0.85); } }
      ];
    } else if (weaponId === 'flamethrower') {
      tier1 = [
        { id: 'damage', label: 'Damage', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.25); } },
        { id: 'rotation', label: 'Rotation Speed', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.28); } },
        { id: 'width', label: 'Flame Width', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.15); } },
        { id: 'range', label: 'Flame Range', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.12); } }
      ];
    } else if (weaponId === 'hyperLance') {
      tier1 = [
        { id: 'damage', label: 'Damage', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.25); } },
        { id: 'reload', label: 'Reload Time', maxRank: SKILL_MAX_RANK, format: function (r) { return pctMinus(r, 0.88); } },
        { id: 'width', label: 'Beam Width', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.15); } },
        { id: 'pierce', label: 'Pierce', maxRank: 6, format: function (r) { return '+' + r; } }
      ];
    } else if (weaponId === 'novaLauncher') {
      tier1 = [
        { id: 'damage', label: 'Damage', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.25); } },
        { id: 'reload', label: 'Reload Time', maxRank: SKILL_MAX_RANK, format: function (r) { return pctMinus(r, 0.88); } },
        { id: 'blast', label: 'Blast Radius', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.15); } },
        { id: 'speed', label: 'Rocket Speed', maxRank: SKILL_MAX_RANK, format: function (r) { return pctPlus(r, 0.12); } }
      ];
    }

    return [
      { tier: 1, title: 'Tier 1', unlockLevel: TIER_UNLOCK_LEVEL[1], skills: tier1 },
      {
        tier: 2,
        title: 'Tier 2',
        unlockLevel: TIER_UNLOCK_LEVEL[2],
        skills: [
          placeholderSkill('t2_a', 'Placeholder A'),
          placeholderSkill('t2_b', 'Placeholder B'),
          placeholderSkill('t2_c', 'Placeholder C')
        ]
      },
      {
        tier: 3,
        title: 'Tier 3',
        unlockLevel: TIER_UNLOCK_LEVEL[3],
        skills: [
          placeholderSkill('t3_a', 'Placeholder A'),
          placeholderSkill('t3_b', 'Placeholder B'),
          placeholderSkill('t3_c', 'Placeholder C')
        ]
      }
    ];
  }

  function getSpendableSkills(weaponId, playerLevel) {
    var tiers = getProgressionTiers(weaponId);
    var list = [];
    for (var t = 0; t < tiers.length; t++) {
      if (playerLevel < tiers[t].unlockLevel) continue;
      for (var s = 0; s < tiers[t].skills.length; s++) {
        var skill = tiers[t].skills[s];
        if (skill.placeholder) continue;
        list.push(skill);
      }
    }
    return list;
  }

  function findSkillDef(weaponId, skillId) {
    var tiers = getProgressionTiers(weaponId);
    for (var t = 0; t < tiers.length; t++) {
      for (var s = 0; s < tiers[t].skills.length; s++) {
        if (tiers[t].skills[s].id === skillId) return tiers[t].skills[s];
      }
    }
    return null;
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
    this.originX = 0; this.originY = 0;
    this.maxRange = 0;
    this.life = 0; this.maxLife = 0;
    this.canDamage = true;
    this.dissolving = false;
    this.baseSize = 4;
    this.color = '#3dffa8';
    this.hitEnemies = null;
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
    this.level = 0;
    this.xp = 0;
    this.xpToNext = getXpToNext(0);
    this.skillPoints = 0;
    this.autoSkill = false;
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
    this.hudDirty = true;
    this.lastHudUpdate = 0;
    this.lastTime = 0;
    this.rafId = 0;
    this._pauseLatch = false;
    this._helpReturn = 'menu';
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
    $('btn-concede').addEventListener('click', function () { self.concede(); });
    $('btn-auto-skill').addEventListener('click', function () { self.toggleAutoSkill(); });
    $('btn-pause').addEventListener('click', function () { self.togglePause(); });
    $('btn-how-menu').addEventListener('click', function () { self.openHelp(); });
    $('btn-how-pause').addEventListener('click', function () { self.openHelp(); });
    $('btn-help-top').addEventListener('click', function () { self.openHelp(); });
    $('btn-how-back').addEventListener('click', function () { self.closeHelp(); });
    $('btn-how-resume').addEventListener('click', function () { self.resume(); });
    $('btn-how-restart').addEventListener('click', function () { self.start(); });
    $('btn-how-concede').addEventListener('click', function () { self.concede(); });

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
  };

  Game.prototype.openHelp = function () {
    if (this.status === 'howto') return;

    if (this.status === 'playing') {
      this.status = 'paused';
      this._helpReturn = 'paused';
    } else {
      this._helpReturn = this.status;
    }

    var inRun = this._helpReturn === 'paused';
    document.querySelectorAll('.howto-inrun').forEach(function (el) {
      el.classList.toggle('is-hidden', !inRun);
    });

    this.status = 'howto';
    this.showOverlay('overlay-howto');
  };

  Game.prototype.closeHelp = function () {
    if (this.status !== 'howto') return;
    var back = this._helpReturn || 'menu';
    if (back === 'paused') {
      this.status = 'paused';
      this.syncAutoSkillButton();
      this.renderProgression();
      this.showOverlay('overlay-pause');
      return;
    }
    if (back === 'weapon-select') {
      this.status = 'weapon-select';
      this.showWeaponSelect();
      return;
    }
    this.status = 'menu';
    this.showOverlay('overlay-menu');
  };

  Game.prototype.start = function () {
    this.reset();
    this.status = 'weapon-select';
    document.getElementById('game-hud').classList.remove('is-hidden');
    this.showWeaponSelect();
    this.hudDirty = true;
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.loop.bind(this));
  };

  Game.prototype.reset = function () {
    this.time = 0; this.score = 0; this.kills = 0;
    this.level = 0; this.xp = 0; this.xpToNext = getXpToNext(0);
    this.skillPoints = 0;
    this.spawnTimer = 0; this.difficulty = 0;
    this.weapon = null;
    this.basicAttackCooldown = 0;
    this.effects = [];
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
    else if (this.status === 'howto' && this._helpReturn === 'paused') this.resume();
  };

  Game.prototype.pause = function () {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.syncAutoSkillButton();
    this.renderProgression();
    this.showOverlay('overlay-pause');
  };

  Game.prototype.resume = function () {
    if (this.status !== 'paused' && this.status !== 'howto') return;
    this.status = 'playing';
    this.hideOverlays();
    this.lastTime = performance.now();
  };

  Game.prototype.concede = function () {
    if (this.status !== 'paused' && this.status !== 'playing' && this.status !== 'howto') return;
    this.endGame();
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
    if (this.status === 'weapon-select' || this.status === 'menu' || this.status === 'game-over') return;
    if (this.input.keys.Space || this.input.keys.Escape) {
      if (!this._pauseLatch) {
        this._pauseLatch = true;
        if (this.status === 'playing') this.pause();
        else if (this.status === 'paused') this.resume();
        else if (this.status === 'howto') this.closeHelp();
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
    if (w.id !== 'flamethrower') w.tryAttack(this);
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

  Game.prototype.findNearestEnemyInRange = function (range) {
    var p = this.player, best = null, bestD = range * range;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.active) continue;
      var d = distSq(p.x, p.y, e.x, e.y);
      if (d <= bestD) { bestD = d; best = e; }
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
        pr.canDamage = true;
        pr.dissolving = false;
        pr.life = 0;
        pr.maxLife = 0;
        pr.color = kind === 'rocket' ? '#ffc14d' : '#3dffa8';
        pr.baseSize = pr.r;
        return pr;
      }
    }
    return null;
  };

  Game.prototype.spawnFlameParticle = function (x, y, vx, vy, damage, size, color, maxRange, life) {
    for (var i = 0; i < this.projectiles.length; i++) {
      var pr = this.projectiles[i];
      if (!pr.active) {
        pr.active = true;
        pr.x = x; pr.y = y; pr.vx = vx; pr.vy = vy;
        pr.damage = damage;
        pr.kind = 'flame';
        pr.r = size;
        pr.baseSize = size;
        pr.color = color;
        pr.explosionRadius = 0;
        pr.originX = x;
        pr.originY = y;
        pr.maxRange = maxRange;
        pr.life = life;
        pr.maxLife = life;
        pr.canDamage = true;
        pr.dissolving = false;
        pr.hitEnemies = [];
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

      if (pr.kind === 'flame') {
        pr.life -= dt;
        var traveled = Math.sqrt(distSq(pr.x, pr.y, pr.originX, pr.originY));
        var dissolveAt = pr.maxRange * 0.7;
        if (traveled >= dissolveAt || pr.life <= pr.maxLife * 0.3) {
          pr.dissolving = true;
          pr.canDamage = false;
        }
        if (pr.dissolving) {
          var fade = clamp(pr.life / Math.max(0.001, pr.maxLife * 0.3), 0, 1);
          pr.r = Math.max(0.4, pr.baseSize * fade);
        }
        if (pr.life <= 0 || traveled >= pr.maxRange) {
          pr.active = false;
        }
        continue;
      }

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
      if (pr.kind === 'flame' && !pr.canDamage) continue;

      for (var j = 0; j < this.enemies.length; j++) {
        var e = this.enemies[j];
        if (!e.active) continue;
        var hitR = pr.r + e.r;
        if (distSq(pr.x, pr.y, e.x, e.y) < hitR * hitR) {
          if (pr.kind === 'flame') {
            if (!pr.hitEnemies) pr.hitEnemies = [];
            if (pr.hitEnemies.indexOf(e) >= 0) continue;
            this.damageEnemy(e, pr.damage);
            pr.hitEnemies.push(e);
            continue;
          }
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
    this.skillPoints++;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + LEVEL_UP_HEAL);
    this.spawnParticles(this.player.x, this.player.y, '#3dffa8', 10, 100);
    if (this.autoSkill) this.flushAutoSkills();
    this.hudDirty = true;
  };

  Game.prototype.toggleAutoSkill = function () {
    this.autoSkill = !this.autoSkill;
    this.syncAutoSkillButton();
    if (this.autoSkill) this.flushAutoSkills();
  };

  Game.prototype.syncAutoSkillButton = function () {
    var btn = document.getElementById('btn-auto-skill');
    if (!btn) return;
    btn.classList.toggle('is-on', this.autoSkill);
    btn.setAttribute('aria-pressed', this.autoSkill ? 'true' : 'false');
  };

  Game.prototype.findLowestSkill = function () {
    if (!this.weapon) return null;
    var rows = getSpendableSkills(this.weapon.id, this.level);
    var best = null;
    var bestRank = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var rank = this.weapon.ranks[rows[i].id] || 0;
      if (rank >= rows[i].maxRank) continue;
      if (rank < bestRank) {
        bestRank = rank;
        best = rows[i];
      }
    }
    return best;
  };

  Game.prototype.autoSpendLowest = function () {
    if (this.skillPoints <= 0 || !this.weapon) return false;
    var skill = this.findLowestSkill();
    if (!skill) return false;
    var rank = this.weapon.ranks[skill.id] || 0;
    this.weapon.ranks[skill.id] = rank + 1;
    this.weapon.applyRanks();
    this.skillPoints--;
    this.hudDirty = true;
    return true;
  };

  Game.prototype.flushAutoSkills = function () {
    if (!this.autoSkill) return;
    var spent = false;
    while (this.autoSpendLowest()) spent = true;
    if (spent && this.status === 'paused') this.renderProgression();
  };

  Game.prototype.showWeaponSelect = function () {
    var self = this;
    var grid = document.getElementById('weapon-select-grid');
    grid.innerHTML = '';
    Object.keys(WEAPON_CATALOG).forEach(function (wid) {
      var cat = WEAPON_CATALOG[wid];
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.innerHTML =
        '<span class="upgrade-card__icon">' + cat.icon + '</span>' +
        '<span class="upgrade-card__archetype">' + cat.archetype + '</span>' +
        '<div class="upgrade-card__title">' + cat.name + '</div>' +
        '<p class="upgrade-card__desc">' + cat.tagline + '</p>';
      card.addEventListener('click', function () { self.chooseStartingWeapon(wid); });
      grid.appendChild(card);
    });
    this.showOverlay('overlay-weapon-select');
  };

  Game.prototype.chooseStartingWeapon = function (id) {
    if (this.status !== 'weapon-select') return;
    if (!this.setWeapon(id)) return;
    this.status = 'playing';
    this.hideOverlays();
    this.lastTime = performance.now();
    this.hudDirty = true;
  };

  Game.prototype.renderProgression = function () {
    var self = this;
    var panel = document.getElementById('progression-panel');
    var pointsEl = document.getElementById('upgrade-skill-points');
    pointsEl.textContent = this.skillPoints;
    panel.innerHTML = '';

    if (!this.weapon) {
      panel.innerHTML = '<p>No weapon selected.</p>';
      return;
    }

    var cat = WEAPON_CATALOG[this.weapon.id];
    var header = document.createElement('div');
    header.className = 'progression-weapon';
    header.innerHTML =
      '<div class="progression-weapon__icon">' + cat.icon + '</div>' +
      '<div><div class="progression-weapon__name">' + cat.name + '</div>' +
      '<div class="progression-weapon__archetype">' + cat.archetype + '</div></div>';
    panel.appendChild(header);

    var tiers = getProgressionTiers(this.weapon.id);
    tiers.forEach(function (tier) {
      var unlocked = self.level >= tier.unlockLevel;
      var section = document.createElement('section');
      section.className = 'progression-tier' + (unlocked ? '' : ' is-locked');

      var title = document.createElement('div');
      title.className = 'progression-tier__title';
      title.innerHTML = unlocked
        ? '<span>' + tier.title + '</span>'
        : '<span>' + tier.title + '</span><span class="progression-tier__lock">Unlocks at level ' + tier.unlockLevel + '</span>';
      section.appendChild(title);

      tier.skills.forEach(function (row) {
        var rank = self.weapon.ranks[row.id] || 0;
        var rowEl = document.createElement('div');
        var isPlaceholder = !!row.placeholder;
        var canBuy = unlocked && !isPlaceholder && self.skillPoints > 0 && rank < row.maxRank;
        rowEl.className = 'progression-row' + (isPlaceholder || !unlocked ? ' is-disabled' : '');

        var pips = '';
        for (var i = 0; i < row.maxRank; i++) {
          pips += '<span class="progression-pip' + (!isPlaceholder && i < rank ? ' is-filled' : '') + '"></span>';
        }

        var bonusText = isPlaceholder ? 'Soon' : (unlocked ? row.format(rank) : 'Locked');
        rowEl.innerHTML =
          '<div class="progression-row__label">' + row.label + '</div>' +
          '<div class="progression-track">' + pips + '</div>' +
          '<div class="progression-row__bonus">' + bonusText + '</div>';

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'progression-row__btn';
        btn.textContent = '+';
        btn.disabled = !canBuy;
        btn.setAttribute('aria-label', 'Upgrade ' + row.label);
        if (canBuy) {
          btn.addEventListener('click', function () {
            self.spendSkillPoint(row.id);
          });
        }
        rowEl.appendChild(btn);
        section.appendChild(rowEl);
      });

      panel.appendChild(section);
    });
  };

  Game.prototype.spendSkillPoint = function (skillId) {
    if (this.skillPoints <= 0 || !this.weapon) return;

    var def = findSkillDef(this.weapon.id, skillId);
    if (!def || def.placeholder) return;

    var tiers = getProgressionTiers(this.weapon.id);
    var unlockLevel = 0;
    for (var t = 0; t < tiers.length; t++) {
      for (var s = 0; s < tiers[t].skills.length; s++) {
        if (tiers[t].skills[s].id === skillId) {
          unlockLevel = tiers[t].unlockLevel;
          break;
        }
      }
    }
    if (this.level < unlockLevel) return;

    var rank = this.weapon.ranks[skillId] || 0;
    if (rank >= def.maxRank) return;
    this.weapon.ranks[skillId] = rank + 1;
    this.weapon.applyRanks();

    this.skillPoints--;
    this.hudDirty = true;
    this.renderProgression();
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
      return { names: '—', ready: '—' };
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
    document.getElementById('hud-skill-points').textContent = this.skillPoints;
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
      if (pr.kind === 'flame') {
        var fade = pr.maxLife > 0 ? clamp(pr.life / pr.maxLife, 0, 1) : 1;
        if (pr.dissolving) fade *= 0.85;
        ctx.globalAlpha = 0.35 + fade * 0.65;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        continue;
      }
      if (pr.kind === 'needle') {
        var len = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy) || 1;
        var nx = pr.vx / len;
        var ny = pr.vy / len;
        var halfLen = 7;
        ctx.strokeStyle = '#3dffa8';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pr.x - nx * halfLen, pr.y - ny * halfLen);
        ctx.lineTo(pr.x + nx * halfLen, pr.y + ny * halfLen);
        ctx.stroke();
        ctx.fillStyle = '#b8ffe0';
        ctx.beginPath();
        ctx.arc(pr.x + nx * halfLen, pr.y + ny * halfLen, 1.2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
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
