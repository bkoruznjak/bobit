import { CONFIG } from './config.js';
import { breakAsteroid, refreshActiveList } from './asteroids.js';
import { distSq, length, normalize, rand } from './math.js';
import { emitCometFlame } from './particles.js';

function createComet() {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: CONFIG.COMET_RADIUS,
    emitAcc: 0,
  };
}

export function createCometManager() {
  var pool = [];
  for (var i = 0; i < CONFIG.COMET_MAX; i++) {
    pool.push(createComet());
  }
  return {
    pool: pool,
    spawnTimer: CONFIG.COMET_FIRST_DELAY,
  };
}

export function resetComets(manager) {
  manager.spawnTimer = CONFIG.COMET_FIRST_DELAY;
  for (var i = 0; i < manager.pool.length; i++) {
    manager.pool[i].active = false;
  }
}

function acquire(manager) {
  for (var i = 0; i < manager.pool.length; i++) {
    if (!manager.pool[i].active) return manager.pool[i];
  }
  return null;
}

function spawnComet(manager, width, height, player) {
  var c = acquire(manager);
  if (!c) return null;

  var pad = CONFIG.COMET_CULL_PADDING;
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

  /* Aim at planet with intentional spread so dodging is possible */
  var aimX = player.x + rand(-CONFIG.COMET_AIM_SPREAD, CONFIG.COMET_AIM_SPREAD);
  var aimY = player.y + rand(-CONFIG.COMET_AIM_SPREAD, CONFIG.COMET_AIM_SPREAD);
  var n = normalize(aimX - x, aimY - y);
  var speed = rand(CONFIG.COMET_SPEED_MIN, CONFIG.COMET_SPEED_MAX);

  c.active = true;
  c.x = x;
  c.y = y;
  c.vx = n.x * speed;
  c.vy = n.y * speed;
  c.radius = CONFIG.COMET_RADIUS * rand(0.9, 1.15);
  c.emitAcc = 0;
  return c;
}

export function updateComets(manager, dt, width, height, player, particles) {
  manager.spawnTimer -= dt;
  if (manager.spawnTimer <= 0) {
    spawnComet(manager, width, height, player);
    manager.spawnTimer = rand(CONFIG.COMET_SPAWN_MIN, CONFIG.COMET_SPAWN_MAX);
  }

  var pool = manager.pool;
  var pad = CONFIG.COMET_CULL_PADDING;
  var rate = CONFIG.COMET_TRAIL_RATE;

  for (var i = 0; i < pool.length; i++) {
    var c = pool[i];
    if (!c.active) continue;

    c.x += c.vx * dt;
    c.y += c.vy * dt;

    /* Phoenix-style flame trail behind the comet */
    c.emitAcc += rate * dt;
    var spd = length(c.vx, c.vy) || 1;
    var backX = -c.vx / spd;
    var backY = -c.vy / spd;
    while (c.emitAcc >= 1) {
      c.emitAcc -= 1;
      emitCometFlame(particles, c.x, c.y, backX, backY, c.radius);
    }

    if (
      c.x < -pad ||
      c.x > width + pad ||
      c.y < -pad ||
      c.y > height + pad
    ) {
      c.active = false;
    }
  }
}

/**
 * Comet vs asteroids / player / satellites.
 * Asteroids split if possible, otherwise shatter.
 */
export function resolveCometCollisions(manager, player, asteroids, satellites) {
  var result = {
    playerHit: false,
    damage: 0,
    breaks: [],
    satelliteExplosions: [],
    cometExplosions: [],
  };

  var pool = manager.pool;
  var active = asteroids.activeList || [];
  var sats = satellites && satellites.list ? satellites.list : [];
  var needRefresh = false;

  for (var i = 0; i < pool.length; i++) {
    var c = pool[i];
    if (!c.active) continue;

    /* Player */
    var pr = player.radius + c.radius;
    if (distSq(c.x, c.y, player.x, player.y) < pr * pr) {
      result.playerHit = true;
      result.damage = CONFIG.COMET_DAMAGE;
      result.cometExplosions.push({ x: c.x, y: c.y, radius: c.radius });
      c.active = false;
      continue;
    }

    /* Satellites */
    for (var s = 0; s < sats.length; s++) {
      var sat = sats[s];
      if (!sat.alive) continue;
      var sr = sat.radius + c.radius;
      if (distSq(c.x, c.y, sat.x, sat.y) >= sr * sr) continue;
      sat.alive = false;
      result.satelliteExplosions.push({ x: sat.x, y: sat.y, radius: sat.radius + 6 });
      /* Comet keeps going — it's a heavy striker */
      break;
    }

    /* Asteroids: break apart (split) or destroy if already smallest */
    for (var j = 0; j < active.length; j++) {
      var a = active[j];
      if (!a.active) continue;
      var hitR = a.radius + c.radius;
      if (distSq(c.x, c.y, a.x, a.y) >= hitR * hitR) continue;

      var nx = a.x - c.x;
      var ny = a.y - c.y;
      var info = breakAsteroid(asteroids, a, nx, ny, false);
      if (info) {
        result.breaks.push(info);
        needRefresh = true;
      }
    }
  }

  if (needRefresh) {
    refreshActiveList(asteroids);
    /* Rebuild local active reference after splits */
  }

  return result;
}
