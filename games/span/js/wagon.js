import { CONFIG } from './config.js';
import { clamp, closestOnSeg } from './math.js';
import { findNode } from './world.js';

export function createWagon(level, geom) {
  var wagon = {
    x: level.startX,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
    w: CONFIG.WAGON_W,
    h: CONFIG.WAGON_H,
    r: CONFIG.WHEEL_R,
    wheelBase: CONFIG.WHEEL_BASE,
    wheelDrop: CONFIG.WHEEL_DROP,
    mass: (level.wagon && level.wagon.mass) || CONFIG.WAGON_MASS,
    baseMass: (level.wagon && level.wagon.mass) || CONFIG.WAGON_MASS,
    cargo: 0,
    motor: (level.wagon && level.wagon.motor) || CONFIG.MOTOR,
    maxSpeed: (level.wagon && level.wagon.maxSpeed) || CONFIG.MAX_SPEED,
    wheels: [
      { side: -1, comp: 0, grounded: false, spin: 0, sx: 0, sy: 0 },
      { side: 1, comp: 0, grounded: false, spin: 0, sx: 0, sy: 0 },
    ],
    airborne: false,
    apexY: 0,
    fallDist: 0,
    active: false,
    won: false,
    lost: false,
    reason: null,
    stuck: 0,
    shattered: false,
    smashTimer: 0,
    debris: [],
  };
  placeOnPlatform(wagon, level, geom);
  return wagon;
}

function placeOnPlatform(wagon, level, geom) {
  /* Rest sag: body sits lower, wheels stay on the surface (see draw) */
  var restComp = clamp(
    (wagon.mass * CONFIG.GRAVITY) / CONFIG.SUSPENSION_K,
    0,
    CONFIG.SUSPENSION_MAX * 0.85
  );
  wagon.x = level.startX;
  wagon.y = geom.topY - wagon.r - wagon.wheelDrop + restComp;
  wagon.vx = 0;
  wagon.vy = 0;
  wagon.angle = 0;
  wagon.omega = 0;
  wagon.airborne = false;
  wagon.apexY = wagon.y;
  wagon.fallDist = 0;
  for (var i = 0; i < wagon.wheels.length; i++) {
    wagon.wheels[i].comp = restComp;
    wagon.wheels[i].grounded = true;
    wagon.wheels[i].spin = 0;
  }
}

export function resetWagon(wagon, level, geom) {
  wagon.active = false;
  wagon.won = false;
  wagon.lost = false;
  wagon.reason = null;
  wagon.stuck = 0;
  wagon.shattered = false;
  wagon.smashTimer = 0;
  wagon.debris.length = 0;
  refreshMass(wagon);
  placeOnPlatform(wagon, level, geom);
}

export function addCargo(wagon) {
  if (wagon.cargo >= CONFIG.MAX_CARGO) return false;
  wagon.cargo += 1;
  refreshMass(wagon);
  settleParked(wagon);
  return true;
}

export function removeCargo(wagon) {
  if (wagon.cargo <= 0) return false;
  wagon.cargo -= 1;
  refreshMass(wagon);
  settleParked(wagon);
  return true;
}

function refreshMass(wagon) {
  wagon.mass = wagon.baseMass + wagon.cargo * CONFIG.CARGO_MASS;
}

/** Keep parked chariot sitting on the platform after mass changes. */
function settleParked(wagon) {
  if (wagon.active || wagon.shattered) return;
  var restComp = clamp(
    (wagon.mass * CONFIG.GRAVITY) / CONFIG.SUSPENSION_K,
    0,
    CONFIG.SUSPENSION_MAX * 0.9
  );
  var prevComp = wagon.wheels[0] ? wagon.wheels[0].comp : restComp;
  var surface = wagon.y + wagon.wheelDrop + wagon.r - prevComp;
  wagon.y = surface - wagon.r - wagon.wheelDrop + restComp;
  for (var i = 0; i < wagon.wheels.length; i++) {
    wagon.wheels[i].comp = restComp;
  }
}

/**
 * Springy chariot: body + two suspended wheels, smash on hard fall.
 */
export function stepWagon(ctx, dt) {
  var w = ctx.wagon;

  if (w.shattered) {
    stepDebris(w, dt, ctx.level.gravity || CONFIG.GRAVITY, ctx.geom.floorY);
    w.smashTimer += dt;
    if (!w.lost && w.smashTimer >= 0.85) {
      w.lost = true;
      w.reason = 'chariot_broke';
    }
    return;
  }
  if (!w.active || w.won || w.lost) return;

  var gravity = ctx.level.gravity || CONFIG.GRAVITY;
  var invMass = 1 / w.mass;

  /* Gravity + motor */
  w.vy += gravity * dt;
  if (w.vx < w.maxSpeed) {
    w.vx += w.motor * invMass * dt;
  }
  w.vx = clamp(w.vx, -w.maxSpeed * 0.3, w.maxSpeed);

  w.x += w.vx * dt;
  w.y += w.vy * dt;
  w.angle += w.omega * dt;

  var grounded = 0;
  var supportYs = [];
  var groundedSides = [];

  for (var i = 0; i < 2; i++) {
    var wheel = w.wheels[i];
    var localX = wheel.side * w.wheelBase * 0.5;
    var localY = w.wheelDrop;
    var cos = Math.cos(w.angle);
    var sin = Math.sin(w.angle);
    var wx = w.x + localX * cos - localY * sin;
    var wy = w.y + localX * sin + localY * cos;
    wheel.sx = wx;
    wheel.sy = wy;
    wheel.grounded = false;

    var support = sampleSupport(ctx, wx, wy, w.r);
    if (!support) {
      wheel.comp = Math.max(0, wheel.comp - dt * 40);
      continue;
    }

    var restY = support.y - w.r;
    var sink = wy - restY;
    if (sink > -CONFIG.SUSPENSION_MAX) {
      grounded++;
      supportYs.push(restY);
      groundedSides.push(wheel.side);
      wheel.grounded = true;

      var comp = clamp(sink, 0, CONFIG.SUSPENSION_MAX);
      wheel.comp = comp;

      /* Spring-damper along world up (negative Y) */
      var force = -comp * CONFIG.SUSPENSION_K - w.vy * CONFIG.SUSPENSION_C;
      force = clamp(force, -18000, 18000);
      w.vy += force * invMass * dt;

      /* Soft positional settle so it doesn't tunnel */
      if (sink > 2) {
        w.y -= sink * 0.35;
        if (w.vy > 0) w.vy *= 1 - CONFIG.LANDING_BOUNCE;
      }

      /* Landing bounce when coming down fast onto a surface */
      if (sink > 0 && w.vy > 80) {
        w.vy = -w.vy * CONFIG.LANDING_BOUNCE;
      }

      w.vx *= 0.997;
      wheel.spin += (w.vx / Math.max(w.r, 1)) * dt;

      pushLoad(ctx, support.cx, support.cy, w.mass * gravity * dt * 0.015);
    } else {
      wheel.comp = Math.max(0, wheel.comp - dt * 40);
    }
  }

  /* Rotation: follow the road, or ease into a tip when half-off */
  if (grounded === 2) {
    var desired = Math.atan2(supportYs[1] - supportYs[0], w.wheelBase);
    w.angle += (clamp(desired, -0.4, 0.4) - w.angle) * (1 - Math.exp(-8 * dt));
    w.omega *= Math.exp(-10 * dt);
    w.omega = clamp(w.omega, -2, 2);
    w.angle = clamp(w.angle, -0.45, 0.45);
  } else if (grounded === 1) {
    /* Gentle tip toward the unsupported side (not a violent slam) */
    var tipSign = -groundedSides[0];
    var tipAccel = tipSign * 2.4;
    w.omega += tipAccel * dt;
    w.omega *= Math.exp(-3.2 * dt);
    w.omega = clamp(w.omega, -2.0, 2.0);
    w.angle = clamp(w.angle, -0.95, 0.95);
  } else {
    w.omega *= Math.exp(-0.6 * dt);
    w.omega = clamp(w.omega, -3.5, 3.5);
    w.angle = clamp(w.angle, -1.2, 1.2);
  }

  /* Fall-distance smash */
  if (grounded === 0) {
    if (!w.airborne) {
      w.airborne = true;
      w.apexY = w.y;
    } else if (w.y < w.apexY) {
      w.apexY = w.y;
    }
    w.fallDist = Math.max(0, w.y - w.apexY);
  } else {
    if (w.airborne && w.fallDist >= CONFIG.BREAK_FALL) {
      shatterWagon(ctx, w);
      return;
    }
    w.airborne = false;
    w.fallDist = 0;
    w.apexY = w.y;
  }

  /* Solid valley floor — impact smashes the chariot into pieces */
  var geom = ctx.geom;
  if (collideFloor(w, geom)) {
    shatterWagon(ctx, w);
    return;
  }

  if (w.x >= geom.goalX && w.y < geom.topY + 50 && grounded > 0) {
    w.won = true;
    w.active = false;
    return;
  }
  if (w.y > geom.abyssY) {
    shatterWagon(ctx, w);
    return;
  }

  var spd = Math.sqrt(w.vx * w.vx + w.vy * w.vy);
  if (spd < CONFIG.STUCK_SPEED && grounded > 0 && w.x < geom.goalX) {
    w.stuck += dt;
    if (w.stuck >= CONFIG.STUCK_TIME) {
      w.lost = true;
      w.reason = 'wagon_stuck';
      w.active = false;
    }
  } else {
    w.stuck = 0;
  }

  ctx.stats.peakBounce = Math.max(ctx.stats.peakBounce, Math.abs(w.vy));
}

/** True when the chariot hits the solid valley floor (gap only). */
function collideFloor(w, geom) {
  var floorY = geom.floorY;
  if (floorY == null) return false;
  var inGap = w.x > geom.gap.x - 20 && w.x < geom.gap.x + geom.gap.w + 20;
  if (!inGap) return false;

  var bottom = w.y + w.wheelDrop + w.r;
  if (bottom < floorY) return false;

  var sink = bottom - floorY;
  w.y -= sink;
  if (w.vy > 0) w.vy = 0;
  w.vx *= 0.5;
  return true;
}

function shatterWagon(ctx, w) {
  w.shattered = true;
  w.active = false;
  w.smashTimer = 0;
  w.reason = 'chariot_broke';
  w.debris.length = 0;

  var pieces = [
    { kind: 'body', ox: 0, oy: -4, vw: w.w * 0.55, vh: w.h * 0.7 },
    { kind: 'rail', ox: -8, oy: -14, vw: w.w * 0.7, vh: 4 },
    { kind: 'yoke', ox: 18, oy: -2, vw: 16, vh: 6 },
    { kind: 'wheel', ox: -w.wheelBase * 0.5, oy: w.wheelDrop, r: w.r },
    { kind: 'wheel', ox: w.wheelBase * 0.5, oy: w.wheelDrop, r: w.r },
  ];

  var cos = Math.cos(w.angle);
  var sin = Math.sin(w.angle);
  for (var i = 0; i < pieces.length; i++) {
    var p = pieces[i];
    var px = w.x + p.ox * cos - p.oy * sin;
    var py = w.y + p.ox * sin + p.oy * cos;
    var ang = Math.random() * Math.PI * 2;
    var spd = 80 + Math.random() * 180;
    w.debris.push({
      kind: p.kind,
      x: px,
      y: py,
      vx: w.vx * 0.4 + Math.cos(ang) * spd,
      vy: w.vy * 0.2 + Math.sin(ang) * spd - 60,
      rot: w.angle + (Math.random() - 0.5),
      omega: (Math.random() - 0.5) * 12,
      vw: p.vw || 10,
      vh: p.vh || 10,
      r: p.r || 0,
      life: 2.2 + Math.random() * 1.2,
    });
  }

  /* Cargo crates as extra debris */
  for (var c = 0; c < w.cargo; c++) {
    var angC = Math.random() * Math.PI * 2;
    var spdC = 70 + Math.random() * 140;
    w.debris.push({
      kind: 'cargo',
      x: w.x + (Math.random() - 0.5) * 20,
      y: w.y - 10 - c * 8,
      vx: Math.cos(angC) * spdC + w.vx * 0.3,
      vy: Math.sin(angC) * spdC - 50,
      rot: Math.random() * Math.PI,
      omega: (Math.random() - 0.5) * 10,
      vw: 14,
      vh: 10,
      r: 0,
      life: 2 + Math.random(),
    });
  }

  /* Extra splinters */
  for (var s = 0; s < CONFIG.DEBRIS_COUNT; s++) {
    var a = Math.random() * Math.PI * 2;
    var sp = 60 + Math.random() * 200;
    w.debris.push({
      kind: 'shard',
      x: w.x + (Math.random() - 0.5) * w.w,
      y: w.y + (Math.random() - 0.5) * w.h,
      vx: Math.cos(a) * sp + w.vx * 0.3,
      vy: Math.sin(a) * sp - 40,
      rot: Math.random() * Math.PI,
      omega: (Math.random() - 0.5) * 16,
      vw: 3 + Math.random() * 7,
      vh: 2 + Math.random() * 4,
      r: 0,
      life: 1.2 + Math.random(),
    });
  }
}

function stepDebris(w, dt, gravity, floorY) {
  for (var i = 0; i < w.debris.length; i++) {
    var d = w.debris[i];
    if (d.life <= 0) continue;
    d.life -= dt;
    d.vy += gravity * dt;
    d.vx *= 0.995;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.rot += d.omega * dt;
    if (floorY != null) {
      var hitY = floorY - (d.kind === 'wheel' ? d.r : d.vh * 0.5);
      if (d.y > hitY) {
        d.y = hitY;
        if (d.vy > 0) d.vy *= -0.3;
        d.vx *= 0.82;
        d.omega *= 0.65;
      }
    }
  }
}

function sampleSupport(ctx, px, py, radius) {
  var geom = ctx.geom;
  var bestY = Infinity;
  var best = null;

  function consider(surfaceY, cx, cy) {
    if (surfaceY < bestY && py > surfaceY - radius * 2.8) {
      bestY = surfaceY;
      best = { y: surfaceY, cx: cx, cy: cy };
    }
  }

  var plats = [geom.left, geom.right];
  for (var i = 0; i < plats.length; i++) {
    var p = plats[i];
    if (px >= p.x - 4 && px <= p.x + p.w + 4) consider(p.y, px, p.y);
  }

  for (var b = 0; b < ctx.world.boxes.length; b++) {
    var box = ctx.world.boxes[b];
    var left = box.x - box.w / 2;
    var right = box.x + box.w / 2;
    var top = box.y - box.h / 2;
    if (px >= left - 2 && px <= right + 2) consider(top, px, top);
  }

  for (var k = 0; k < ctx.world.beams.length; k++) {
    var beam = ctx.world.beams[k];
    if (beam.broken) continue;
    var a = findNode(ctx.world, beam.a);
    var c = findNode(ctx.world, beam.b);
    if (!a || !c) continue;
    var dx = c.x - a.x;
    var dy = c.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    if (Math.abs(dy / len) > 0.85) continue;
    var cp = closestOnSeg(px, py, a.x, a.y, c.x, c.y);
    if (Math.abs(px - cp.x) > radius + CONFIG.BEAM_RADIUS + 8) continue;
    if (py < cp.y - radius * 1.8) continue;
    consider(cp.y - CONFIG.BEAM_RADIUS, cp.x, cp.y);
  }

  return best;
}

function pushLoad(ctx, x, y, impulse) {
  var nodes = ctx.world.nodes;
  var r = 55;
  var r2 = r * r;
  var total = 0;
  var weights = [];
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n.fixed) {
      weights[i] = 0;
      continue;
    }
    var d2 = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
    if (d2 > r2) {
      weights[i] = 0;
      continue;
    }
    var wt = 1 - Math.sqrt(d2) / r;
    weights[i] = wt;
    total += wt;
  }
  if (total < 1e-6) return;
  for (var j = 0; j < nodes.length; j++) {
    if (!weights[j]) continue;
    nodes[j].vy += (weights[j] / total) * impulse * nodes[j].inv;
  }
}
