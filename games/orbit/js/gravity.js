import { CONFIG } from './config.js';
import { clamp } from './math.js';

/**
 * Pull toward the player. Stronger when closer, weaker near the edge of the well.
 *
 * accel ≈ (strength / dist²) * closeFactor
 * closeFactor ramps from ~weak at the rim to strong near the planet.
 */
export function applyGravity(asteroids, player, dt) {
  var pool = asteroids.pool;
  var px = player.x;
  var py = player.y;
  var strength = CONFIG.GRAVITY_STRENGTH;
  var radius = CONFIG.GRAVITY_RADIUS;
  var radiusSq = radius * radius;
  var minDist = CONFIG.GRAVITY_MIN_DISTANCE;
  var maxAccel = CONFIG.GRAVITY_MAX_ACCEL;
  var closeBoost = CONFIG.GRAVITY_CLOSE_BOOST;

  for (var i = 0; i < pool.length; i++) {
    var a = pool[i];
    if (!a.active) continue;

    var dx = px - a.x;
    var dy = py - a.y;
    var d2 = dx * dx + dy * dy;
    if (d2 > radiusSq || d2 < 1e-6) continue;

    var dist = Math.sqrt(d2);
    var soft = Math.max(dist, minDist);

    /* 0 at outer edge → 1 next to the planet */
    var closeness = 1 - dist / radius;
    if (closeness <= 0) continue;

    /* Base inverse-square pull, amplified when close */
    var closeFactor = 1 + closeBoost * closeness * closeness;
    var accel = (strength / (soft * soft)) * closeFactor;
    accel = clamp(accel, 0, maxAccel);

    var inv = 1 / dist;
    a.vx += dx * inv * accel * dt;
    a.vy += dy * inv * accel * dt;
  }
}
