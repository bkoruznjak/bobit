import { CONFIG } from './config.js';
import { length, rand, randInt } from './math.js';

function createAsteroid() {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 10,
    tier: 2,
    sides: 5,
    rotation: 0,
    spin: 0,
    trail: null,
    nearMissed: false,
    color: CONFIG.COLOR_ASTEROID,
    breakCooldown: 0,
  };
}

export function createAsteroidManager() {
  var pool = [];
  var i;
  for (i = 0; i < CONFIG.ASTEROID_MAX; i++) {
    pool.push(createAsteroid());
  }

  return {
    pool: pool,
    spawnTimer: CONFIG.ASTEROID_INITIAL_DELAY,
    activeCount: 0,
    activeList: [],
  };
}

function acquire(manager) {
  var pool = manager.pool;
  for (var i = 0; i < pool.length; i++) {
    if (!pool[i].active) return pool[i];
  }
  return null;
}

export function getTierDef(tier) {
  var tiers = CONFIG.ASTEROID_TIERS;
  var t = Math.max(0, Math.min(tiers.length - 1, tier | 0));
  return tiers[t];
}

function pickSpawnTier() {
  var weights = CONFIG.ASTEROID_SPAWN_TIER_WEIGHTS;
  var total = 0;
  var i;
  for (i = 0; i < weights.length; i++) total += weights[i];
  var roll = Math.random() * total;
  var acc = 0;
  for (i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (roll <= acc) return i;
  }
  return weights.length - 1;
}

function initTrail(a, x, y) {
  if (!a.trail) {
    a.trail = new Float32Array(12);
  }
  for (var t = 0; t < a.trail.length; t += 2) {
    a.trail[t] = x;
    a.trail[t + 1] = y;
  }
}

function activateAsteroid(manager, x, y, vx, vy, tier, cooldown) {
  var a = acquire(manager);
  if (!a) return null;

  var def = getTierDef(tier);
  a.active = true;
  a.x = x;
  a.y = y;
  a.vx = vx;
  a.vy = vy;
  a.tier = def.tier;
  a.radius = def.radius * rand(0.92, 1.08);
  a.color = def.color;
  a.sides = randInt(5, 8);
  a.rotation = rand(0, Math.PI * 2);
  a.spin = rand(-2.4, 2.4);
  a.nearMissed = false;
  a.breakCooldown = cooldown != null ? cooldown : 0;
  initTrail(a, x, y);
  manager.activeCount++;
  return a;
}

function spawnEdge(manager, width, height, towardX, towardY) {
  var pad = CONFIG.ASTEROID_SPAWN_PADDING;
  var side = (Math.random() * 4) | 0;
  var x;
  var y;

  if (side === 0) {
    x = rand(0, width);
    y = -pad;
  } else if (side === 1) {
    x = width + pad;
    y = rand(0, height);
  } else if (side === 2) {
    x = rand(0, width);
    y = height + pad;
  } else {
    x = -pad;
    y = rand(0, height);
  }

  var speed = rand(CONFIG.ASTEROID_MIN_SPEED, CONFIG.ASTEROID_MAX_SPEED);
  var aimX = towardX + rand(-width * 0.15, width * 0.15);
  var aimY = towardY + rand(-height * 0.15, height * 0.15);
  var dx = aimX - x;
  var dy = aimY - y;
  var len = length(dx, dy) || 1;

  return activateAsteroid(
    manager,
    x,
    y,
    (dx / len) * speed,
    (dy / len) * speed,
    pickSpawnTier()
  );
}

export function resetAsteroids(manager) {
  manager.spawnTimer = CONFIG.ASTEROID_INITIAL_DELAY;
  manager.activeCount = 0;
  manager.activeList.length = 0;
  for (var i = 0; i < manager.pool.length; i++) {
    manager.pool[i].active = false;
  }
}

function spawnInterval(elapsed) {
  var t = Math.min(1, elapsed / CONFIG.ASTEROID_SPAWN_RAMP_TIME);
  var rate =
    CONFIG.ASTEROID_SPAWN_RATE_START +
    (CONFIG.ASTEROID_SPAWN_RATE_MAX - CONFIG.ASTEROID_SPAWN_RATE_START) * t;
  return 1 / Math.max(0.05, rate);
}

export function updateAsteroidSpawning(manager, dt, width, height, player, elapsed) {
  if (manager.activeCount >= CONFIG.ASTEROID_MAX) return;

  manager.spawnTimer -= dt;
  if (manager.spawnTimer > 0) return;

  manager.spawnTimer = spawnInterval(elapsed);
  var burst = CONFIG.ASTEROID_SPAWN_BURST;
  for (var i = 0; i < burst; i++) {
    if (manager.activeCount >= CONFIG.ASTEROID_MAX) break;
    spawnEdge(manager, width, height, player.x, player.y);
  }
}

export function integrateAsteroids(manager, dt, width, height) {
  var pool = manager.pool;
  var cull = CONFIG.ASTEROID_CULL_PADDING;
  var minX = -cull;
  var maxX = width + cull;
  var minY = -cull;
  var maxY = height + cull;
  var trailSpeed = CONFIG.ASTEROID_TRAIL_SPEED;
  var activeList = manager.activeList;
  activeList.length = 0;

  for (var i = 0; i < pool.length; i++) {
    var a = pool[i];
    if (!a.active) continue;

    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rotation += a.spin * dt;
    if (a.breakCooldown > 0) {
      a.breakCooldown = Math.max(0, a.breakCooldown - dt);
    }

    var spd = length(a.vx, a.vy);
    if (spd > trailSpeed && a.trail) {
      for (var t = a.trail.length - 2; t >= 2; t -= 2) {
        a.trail[t] = a.trail[t - 2];
        a.trail[t + 1] = a.trail[t - 1];
      }
      a.trail[0] = a.x;
      a.trail[1] = a.y;
    }

    if (a.x < minX || a.x > maxX || a.y < minY || a.y > maxY) {
      a.active = false;
      continue;
    }

    activeList.push(a);
  }

  manager.activeCount = activeList.length;
}

export function deactivateAsteroid(manager, asteroid) {
  if (!asteroid.active) return;
  asteroid.active = false;
}

/**
 * Destroy an asteroid: shatter if tier 0 (or forceShatter), otherwise split.
 * Children spawn perpendicular to the impact so they clear each other.
 */
export function breakAsteroid(manager, asteroid, nx, ny, forceShatter) {
  if (!asteroid.active) {
    return null;
  }

  var x = asteroid.x;
  var y = asteroid.y;
  var vx = asteroid.vx;
  var vy = asteroid.vy;
  var tier = asteroid.tier | 0;
  var radius = asteroid.radius;
  var color = asteroid.color;
  var outNx = nx || 0;
  var outNy = ny || 0;
  var nLen = length(outNx, outNy);
  if (nLen < 1e-6) {
    var ang = rand(0, Math.PI * 2);
    outNx = Math.cos(ang);
    outNy = Math.sin(ang);
  } else {
    outNx /= nLen;
    outNy /= nLen;
  }

  deactivateAsteroid(manager, asteroid);

  if (forceShatter || tier <= 0) {
    return {
      shatter: true,
      children: 0,
      x: x,
      y: y,
      radius: radius,
      color: color,
      score: CONFIG.SCORE_SHATTER,
    };
  }

  var childTier = tier - 1;
  var childCount = CONFIG.ASTEROID_CHILD_COUNT;
  var spawned = 0;
  var split = CONFIG.ASTEROID_SPLIT_SPEED;
  var childDef = getTierDef(childTier);
  var childR = childDef.radius;
  /* Separate farther than combined child radii so they don't instantly re-collide */
  var sep = childR * 2.2 + 6;
  var perpX = -outNy;
  var perpY = outNx;
  var cooldown = CONFIG.ASTEROID_BREAK_COOLDOWN;

  for (var i = 0; i < childCount; i++) {
    var side = i === 0 ? 1 : -1;
    var jitter = rand(-0.18, 0.18);
    var dirX = perpX * side + outNx * (0.35 + jitter);
    var dirY = perpY * side + outNy * (0.35 + jitter);
    var dLen = length(dirX, dirY) || 1;
    dirX /= dLen;
    dirY /= dLen;

    var child = activateAsteroid(
      manager,
      x + dirX * sep,
      y + dirY * sep,
      vx * 0.4 + dirX * (split + rand(10, 50)) + outNx * 25,
      vy * 0.4 + dirY * (split + rand(10, 50)) + outNy * 25,
      childTier,
      cooldown
    );
    if (child) {
      child.radius = childR * rand(0.92, 1.08);
      spawned++;
    }
  }

  return {
    shatter: false,
    children: spawned,
    x: x,
    y: y,
    radius: radius,
    color: color,
    score: CONFIG.SCORE_BREAK,
  };
}

/** Rebuild activeList after mid-frame breaks/spawns. */
export function refreshActiveList(manager) {
  var pool = manager.pool;
  var list = manager.activeList;
  list.length = 0;
  for (var i = 0; i < pool.length; i++) {
    if (pool[i].active) list.push(pool[i]);
  }
  manager.activeCount = list.length;
}
