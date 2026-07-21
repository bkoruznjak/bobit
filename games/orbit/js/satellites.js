import { CONFIG } from './config.js';
import { distSq, rand } from './math.js';

export function createSatelliteManager() {
  return {
    list: [],
    spawnTimer: CONFIG.SATELLITE_FIRST_DELAY,
  };
}

export function resetSatellites(manager) {
  manager.list.length = 0;
  manager.spawnTimer = CONFIG.SATELLITE_FIRST_DELAY;
}

function meanOrbitSize(s) {
  return (s.orbitRx + s.orbitRy) * 0.5;
}

function pickOrbitAxes(manager) {
  var minR = CONFIG.SATELLITE_ORBIT_MIN;
  var maxR = CONFIG.SATELLITE_ORBIT_MAX;
  var primary = rand(minR, maxR);
  var tries = 12;

  for (var t = 0; t < tries; t++) {
    var candidate = rand(minR, maxR);
    var ok = true;
    for (var i = 0; i < manager.list.length; i++) {
      var s = manager.list[i];
      if (!s.alive) continue;
      if (Math.abs(meanOrbitSize(s) - candidate) < 14) {
        ok = false;
        break;
      }
    }
    if (ok) {
      primary = candidate;
      break;
    }
  }

  var ratio = 1;
  if (Math.random() > CONFIG.SATELLITE_CIRCLE_CHANCE) {
    ratio = rand(CONFIG.SATELLITE_ELLIPSE_MIN, CONFIG.SATELLITE_ELLIPSE_MAX);
  }

  var rx = primary;
  var ry = primary * ratio;
  /* Randomly stretch the other axis instead */
  if (Math.random() < 0.5 && ratio < 0.999) {
    rx = primary * ratio;
    ry = primary;
  }

  return {
    rx: rx,
    ry: ry,
    tilt: rand(0, Math.PI * 2),
  };
}

function orbitPoint(rx, ry, tilt, angle, scale) {
  var lx = Math.cos(angle) * rx * scale;
  var ly = Math.sin(angle) * ry * scale;
  var cosT = Math.cos(tilt);
  var sinT = Math.sin(tilt);
  return {
    x: lx * cosT - ly * sinT,
    y: lx * sinT + ly * cosT,
  };
}

export function launchSatellite(manager, player) {
  var axes = pickOrbitAxes(manager);
  var meanR = (axes.rx + axes.ry) * 0.5;
  var dir = Math.random() < 0.5 ? 1 : -1;
  var omega =
    dir *
    CONFIG.SATELLITE_BASE_OMEGA *
    Math.sqrt(CONFIG.SATELLITE_ORBIT_MIN / meanR);

  manager.list.push({
    alive: true,
    orbitRx: axes.rx,
    orbitRy: axes.ry,
    orbitTilt: axes.tilt,
    /* kept for spacing / debug compatibility */
    orbitRadius: meanR,
    angle: rand(0, Math.PI * 2),
    omega: omega,
    launchT: 0,
    launchDuration: CONFIG.SATELLITE_LAUNCH_TIME,
    radius: CONFIG.SATELLITE_BODY_RADIUS,
    x: player.x,
    y: player.y,
  });
}

export function updateSatellites(manager, dt, player) {
  manager.spawnTimer -= dt;
  if (manager.spawnTimer <= 0) {
    launchSatellite(manager, player);
    manager.spawnTimer = CONFIG.SATELLITE_SPAWN_INTERVAL;
  }

  var list = manager.list;
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (!s.alive) continue;

    s.angle += s.omega * dt;

    var scale = 1;
    if (s.launchT < s.launchDuration) {
      s.launchT += dt;
      var u = Math.min(1, s.launchT / s.launchDuration);
      var eased = 1 - (1 - u) * (1 - u);
      var startR = player.radius + 4;
      var meanR = meanOrbitSize(s);
      scale = (startR + (meanR - startR) * eased) / meanR;
    }

    var p = orbitPoint(s.orbitRx, s.orbitRy, s.orbitTilt, s.angle, scale);
    s.x = player.x + p.x;
    s.y = player.y + p.y;
  }

  if (list.length > 64) {
    var live = [];
    for (var j = 0; j < list.length; j++) {
      if (list[j].alive) live.push(list[j]);
    }
    manager.list = live;
  }
}

/**
 * Satellites explode on asteroid contact.
 * Returns { explosions: [{x,y,radius}], asteroidHits: [asteroid,...] }
 */
export function resolveSatelliteCollisions(manager, asteroids) {
  var result = { explosions: [], asteroidHits: [] };
  var sats = manager.list;
  var active = asteroids.activeList;
  if (!active || !active.length) return result;

  for (var i = 0; i < sats.length; i++) {
    var s = sats[i];
    if (!s.alive) continue;

    for (var j = 0; j < active.length; j++) {
      var a = active[j];
      if (!a.active) continue;

      var hitR = s.radius + a.radius;
      if (distSq(s.x, s.y, a.x, a.y) > hitR * hitR) continue;

      s.alive = false;
      result.explosions.push({
        x: s.x,
        y: s.y,
        radius: s.radius + 6,
      });
      result.asteroidHits.push(a);
      break;
    }
  }

  return result;
}

export function countAliveSatellites(manager) {
  var n = 0;
  for (var i = 0; i < manager.list.length; i++) {
    if (manager.list[i].alive) n++;
  }
  return n;
}

export function getSatelliteFacing(s) {
  /* Tangent of parametric ellipse, then apply orbit tilt */
  var sign = s.omega >= 0 ? 1 : -1;
  var tx = -Math.sin(s.angle) * s.orbitRx * sign;
  var ty = Math.cos(s.angle) * s.orbitRy * sign;
  var cosT = Math.cos(s.orbitTilt);
  var sinT = Math.sin(s.orbitTilt);
  var dx = tx * cosT - ty * sinT;
  var dy = tx * sinT + ty * cosT;
  return Math.atan2(dy, dx);
}
