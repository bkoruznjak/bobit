import { CONFIG } from './config.js';
import { rand } from './math.js';

function createParticle() {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0,
    size: 2,
    color: '#fff',
    drag: 0.96,
  };
}

export function createParticleSystem() {
  var pool = [];
  for (var i = 0; i < CONFIG.PARTICLE_MAX; i++) {
    pool.push(createParticle());
  }
  return { pool: pool, activeCount: 0 };
}

function acquire(system) {
  var pool = system.pool;
  for (var i = 0; i < pool.length; i++) {
    if (!pool[i].active) return pool[i];
  }
  return null;
}

function spawnOne(system, x, y, opts) {
  var p = acquire(system);
  if (!p) return null;
  var angle = opts.angle != null ? opts.angle : rand(0, Math.PI * 2);
  var speed = opts.speed != null ? opts.speed : rand(CONFIG.PARTICLE_SPEED_MIN, CONFIG.PARTICLE_SPEED_MAX);
  p.active = true;
  p.x = x + (opts.ox || 0);
  p.y = y + (opts.oy || 0);
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.maxLife = opts.life != null ? opts.life : rand(CONFIG.PARTICLE_LIFE_MIN, CONFIG.PARTICLE_LIFE_MAX);
  p.life = p.maxLife;
  p.size = opts.size != null ? opts.size : rand(1.5, 4);
  p.color = opts.color || '#fff';
  p.drag = opts.drag != null ? opts.drag : 0.96;
  system.activeCount++;
  return p;
}

export function resetParticles(system) {
  system.activeCount = 0;
  for (var i = 0; i < system.pool.length; i++) {
    system.pool[i].active = false;
  }
}

export function emitBurst(system, x, y, count, color) {
  for (var i = 0; i < count; i++) {
    spawnOne(system, x, y, { color: color });
  }
}

/**
 * Phoenix Breath–inspired flame trail particle.
 * Emitted behind a comet along -velocity with warm color ramp.
 */
export function emitCometFlame(system, x, y, backX, backY, cometRadius) {
  var colors = CONFIG.FLAME_COLORS;
  var t = Math.random();
  var color = colors[Math.min(colors.length - 1, (t * (colors.length - 1) + rand(0, 0.5)) | 0)];
  var spread = rand(-0.55, 0.55);
  var cos = backX;
  var sin = backY;
  /* Perpendicular jitter */
  var px = -sin;
  var py = cos;
  var dirX = cos + px * spread;
  var dirY = sin + py * spread;
  var dLen = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
  dirX /= dLen;
  dirY /= dLen;

  var speed = rand(40, 140) * (1 - t * 0.35);
  var size = rand(3.2, 5.8) * (1 - t * 0.55) + 1.0;

  spawnOne(system, x, y, {
    angle: Math.atan2(dirY, dirX),
    speed: speed,
    life: rand(0.22, 0.48),
    size: size,
    color: color,
    drag: 0.9,
    ox: backX * cometRadius * 0.4 + rand(-2, 2),
    oy: backY * cometRadius * 0.4 + rand(-2, 2),
  });
}

/**
 * Break / shatter FX: chunky shards + fine dust + a radial spark ring.
 */
export function emitBreak(system, x, y, radius, color, shatter) {
  var shardCount = shatter
    ? CONFIG.PARTICLE_BURST_SHATTER
    : CONFIG.PARTICLE_BURST_BREAK;
  var base = color || CONFIG.COLOR_ASTEROID;
  var bright = shatter ? CONFIG.COLOR_WARNING : '#c5ccd6';
  var i;
  var angle;
  var spread;

  /* Chunky polygonal shards */
  var chunks = shatter ? 6 : 4 + Math.min(6, (radius / 4) | 0);
  for (i = 0; i < chunks; i++) {
    angle = (i / chunks) * Math.PI * 2 + rand(-0.2, 0.2);
    spawnOne(system, x, y, {
      angle: angle,
      speed: rand(CONFIG.PARTICLE_SHARD_SPEED_MIN, CONFIG.PARTICLE_SHARD_SPEED_MAX) * (shatter ? 1.15 : 0.9),
      life: rand(CONFIG.PARTICLE_SHARD_LIFE_MIN, CONFIG.PARTICLE_SHARD_LIFE_MAX),
      size: rand(radius * 0.25, radius * 0.55),
      color: base,
      drag: 0.92,
      ox: Math.cos(angle) * radius * 0.2,
      oy: Math.sin(angle) * radius * 0.2,
    });
  }

  /* Fine dust */
  for (i = 0; i < shardCount; i++) {
    angle = rand(0, Math.PI * 2);
    spawnOne(system, x, y, {
      angle: angle,
      speed: rand(CONFIG.PARTICLE_SPEED_MIN, CONFIG.PARTICLE_SPEED_MAX * 1.2),
      life: rand(CONFIG.PARTICLE_LIFE_MIN, CONFIG.PARTICLE_LIFE_MAX),
      size: rand(1.2, 3.2),
      color: i % 3 === 0 ? bright : base,
      drag: 0.94,
    });
  }

  /* Spark ring */
  var sparks = shatter ? 10 : 7;
  for (i = 0; i < sparks; i++) {
    spread = (i / sparks) * Math.PI * 2;
    spawnOne(system, x, y, {
      angle: spread,
      speed: rand(140, 260),
      life: rand(0.15, 0.35),
      size: rand(1, 2.2),
      color: bright,
      drag: 0.88,
    });
  }
}

export function updateParticles(system, dt, width, height) {
  var pool = system.pool;
  var pad = 40;
  var count = 0;

  for (var i = 0; i < pool.length; i++) {
    var p = pool[i];
    if (!p.active) continue;

    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= p.drag;
    p.vy *= p.drag;

    if (
      p.life <= 0 ||
      p.x < -pad ||
      p.y < -pad ||
      p.x > width + pad ||
      p.y > height + pad
    ) {
      p.active = false;
      continue;
    }

    count++;
  }

  system.activeCount = count;
}
