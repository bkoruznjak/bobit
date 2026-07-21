import { CONFIG } from './config.js';
import { breakAsteroid, refreshActiveList } from './asteroids.js';
import { distSq, length } from './math.js';

/**
 * Resolve player–asteroid hits and asteroid–asteroid breaks.
 * Breaks are deferred so we never mutate the active pair list mid-loop.
 */
export function resolveCollisions(player, asteroids) {
  var result = {
    hit: false,
    damage: 0,
    nearMisses: 0,
    impacts: [],
    breaks: [],
  };

  var active = asteroids.activeList;
  if (!active || active.length === 0) {
    active = [];
    var pool = asteroids.pool;
    for (var i = 0; i < pool.length; i++) {
      if (pool[i].active) active.push(pool[i]);
    }
  }

  var px = player.x;
  var py = player.y;
  var pr = player.radius;
  var nearSq = CONFIG.NEAR_MISS_DIST * CONFIG.NEAR_MISS_DIST;
  var pending = [];

  for (var i = 0; i < active.length; i++) {
    var a = active[i];
    if (!a.active) continue;

    var d2 = distSq(px, py, a.x, a.y);
    var minR = pr + a.radius;
    var minR2 = minR * minR;

    if (d2 < minR2) {
      result.hit = true;
      result.damage = CONFIG.COLLISION_DAMAGE;

      var dist = Math.sqrt(d2) || 1;
      var nx = (a.x - px) / dist;
      var ny = (a.y - py) / dist;

      /* Smallest dust shatters on any player contact; larger bounce away */
      if (a.tier <= 0) {
        pending.push({ asteroid: a, nx: nx, ny: ny });
        result.impacts.push({
          x: a.x,
          y: a.y,
          radius: a.radius,
          strong: true,
          kind: 'shatter',
        });
      } else {
        var overlap = minR - dist;
        a.x += nx * (overlap + 1);
        a.y += ny * (overlap + 1);
        var push = 140 + a.radius * 5;
        a.vx += nx * push;
        a.vy += ny * push;
        result.impacts.push({
          x: a.x,
          y: a.y,
          radius: a.radius,
          strong: true,
          kind: 'player',
        });
      }
      continue;
    }

    if (!a.nearMissed && d2 < nearSq) {
      a.nearMissed = true;
      result.nearMisses++;
    }
  }

  if (CONFIG.ASTEROID_VS_ASTEROID) {
    collectAsteroidBreaks(active, pending, result);
  }

  applyPendingBreaks(asteroids, pending, result);
  return result;
}

function separatePair(a, b, dx, dy, dist, minR) {
  var nx = dx / dist;
  var ny = dy / dist;
  var overlap = (minR - dist) * 0.5;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
}

function collectAsteroidBreaks(active, pending, result) {
  var n = active.length;
  var minSpeed = CONFIG.ASTEROID_BREAK_MIN_SPEED;
  var marked = Object.create(null);

  for (var i = 0; i < n; i++) {
    var a = active[i];
    if (!a.active) continue;

    for (var j = i + 1; j < n; j++) {
      var b = active[j];
      if (!b.active) continue;

      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var minR = a.radius + b.radius;
      var d2 = dx * dx + dy * dy;
      if (d2 >= minR * minR || d2 < 1e-8) continue;

      var dist = Math.sqrt(d2);
      var rvx = b.vx - a.vx;
      var rvy = b.vy - a.vy;
      var relSpd = length(rvx, rvy);

      /* Fresh fragments: separate only, do not break yet */
      if (a.breakCooldown > 0 || b.breakCooldown > 0) {
        separatePair(a, b, dx, dy, dist, minR);
        continue;
      }

      if (relSpd < minSpeed) {
        separatePair(a, b, dx, dy, dist, minR);
        continue;
      }

      var nx = dx / dist;
      var ny = dy / dist;
      var cx = (a.x + b.x) * 0.5;
      var cy = (a.y + b.y) * 0.5;

      if (!marked[i]) {
        marked[i] = true;
        pending.push({ asteroid: a, nx: -nx, ny: -ny });
      }
      if (!marked[j]) {
        marked[j] = true;
        pending.push({ asteroid: b, nx: nx, ny: ny });
      }

      result.impacts.push({
        x: cx,
        y: cy,
        radius: (a.radius + b.radius) * 0.5,
        strong: false,
        kind: 'collide',
      });
    }
  }
}

function applyPendingBreaks(asteroids, pending, result) {
  for (var i = 0; i < pending.length; i++) {
    var item = pending[i];
    var info = breakAsteroid(asteroids, item.asteroid, item.nx, item.ny);
    if (!info) continue;
    result.breaks.push(info);
  }
  if (pending.length) {
    refreshActiveList(asteroids);
  }
}
