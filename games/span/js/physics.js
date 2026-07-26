import { CONFIG } from './config.js';
import { getMaterial } from './materials.js';
import { clamp, closestSegs, dist } from './math.js';
import { findNode } from './world.js';

/**
 * Prepare build snapshot into a simulatable graph.
 */
export function prepareSim(world, level) {
  /* Mass from beams onto endpoints */
  for (var i = 0; i < world.nodes.length; i++) {
    var n = world.nodes[i];
    if (n.fixed) {
      n.inv = 0;
      continue;
    }
    n.mass = Math.max(n.mass, 2);
  }
  for (var b = 0; b < world.beams.length; b++) {
    var beam = world.beams[b];
    beam.broken = false;
    beam.stress = 0;
    beam.peak = 0;
    beam.hold = 0;
    var a = findNode(world, beam.a);
    var c = findNode(world, beam.b);
    if (!a || !c) continue;
    var half = beam.mass * 0.5;
    if (!a.fixed) a.mass += half;
    if (!c.fixed) c.mass += half;
  }
  for (var j = 0; j < world.nodes.length; j++) {
    var nd = world.nodes[j];
    nd.inv = nd.fixed ? 0 : 1 / Math.max(nd.mass, 0.001);
    nd.px = nd.x;
    nd.py = nd.y;
    nd.vx = 0;
    nd.vy = 0;
    nd._restY = nd.y;
  }

  /* Box rigid links */
  for (var x = 0; x < world.boxes.length; x++) {
    buildBoxLinks(world, world.boxes[x]);
  }
}

function buildBoxLinks(world, box) {
  if (!box.corners || box.corners.length !== 4) {
    box.links = [];
    return;
  }
  var ids = box.corners;
  var pairs = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [0, 2],
    [1, 3],
  ];
  box.links = [];
  for (var i = 0; i < pairs.length; i++) {
    var a = findNode(world, ids[pairs[i][0]]);
    var b = findNode(world, ids[pairs[i][1]]);
    if (!a || !b) continue;
    box.links.push({
      a: a.id,
      b: b.id,
      rest: dist(a.x, a.y, b.x, b.y),
    });
  }
}

export function stepWorld(ctx, dt) {
  var world = ctx.world;
  var geom = ctx.geom;
  var gravity = ctx.level.gravity || CONFIG.GRAVITY;
  var nodes = world.nodes;

  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n.fixed) {
      n.px = n.x;
      n.py = n.y;
      continue;
    }
    n.vy += gravity * dt;
    n.vx *= CONFIG.DAMPING;
    n.vy *= CONFIG.DAMPING;
    var nx = n.x + n.vx * dt;
    var ny = n.y + n.vy * dt;
    n.px = n.x;
    n.py = n.y;
    n.x = nx;
    n.y = ny;
  }

  for (var iter = 0; iter < CONFIG.ITERATIONS; iter++) {
    solveBeams(world);
    solveBoxes(world);
    collideBeams(world);
    collideGround(world, geom);
  }

  var invDt = 1 / dt;
  for (var v = 0; v < nodes.length; v++) {
    var node = nodes[v];
    if (node.fixed) continue;
    node.vx = clamp((node.x - node.px) * invDt, -600, 600);
    node.vy = clamp((node.y - node.py) * invDt, -600, 600);
    if (node._restY != null) {
      var def = Math.abs(node.y - node._restY);
      if (def > ctx.stats.peakDeflection) ctx.stats.peakDeflection = def;
    }
  }

  syncBoxes(world);
  updateStressAndBreak(ctx, dt);
}

function solveBeams(world) {
  for (var i = 0; i < world.beams.length; i++) {
    var beam = world.beams[i];
    if (beam.broken) continue;
    var a = findNode(world, beam.a);
    var b = findNode(world, beam.b);
    if (!a || !b) continue;
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    beam._len = len;
    var diff = len - beam.rest;
    var w = a.inv + b.inv;
    if (w < 1e-8) continue;
    var corr = (diff / len) * CONFIG.BEAM_STIFFNESS;
    var cx = dx * corr;
    var cy = dy * corr;
    if (!a.fixed) {
      a.x += cx * (a.inv / w);
      a.y += cy * (a.inv / w);
    }
    if (!b.fixed) {
      b.x -= cx * (b.inv / w);
      b.y -= cy * (b.inv / w);
    }
  }
}

function solveBoxes(world) {
  for (var i = 0; i < world.boxes.length; i++) {
    var box = world.boxes[i];
    if (!box.links) continue;
    for (var L = 0; L < box.links.length; L++) {
      var link = box.links[L];
      var a = findNode(world, link.a);
      var b = findNode(world, link.b);
      if (!a || !b) continue;
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      var diff = len - link.rest;
      var w = a.inv + b.inv;
      if (w < 1e-8) continue;
      var corr = (diff / len) * CONFIG.BOX_STIFFNESS;
      var cx = dx * corr;
      var cy = dy * corr;
      if (!a.fixed) {
        a.x += cx * (a.inv / w);
        a.y += cy * (a.inv / w);
      }
      if (!b.fixed) {
        b.x -= cx * (b.inv / w);
        b.y -= cy * (b.inv / w);
      }
    }
  }
}

function collideBeams(world) {
  var beams = world.beams;
  var minD = CONFIG.BEAM_RADIUS * 2;
  for (var i = 0; i < beams.length; i++) {
    var A = beams[i];
    if (A.broken) continue;
    var a1 = findNode(world, A.a);
    var a2 = findNode(world, A.b);
    if (!a1 || !a2) continue;
    for (var j = i + 1; j < beams.length; j++) {
      var B = beams[j];
      if (B.broken) continue;
      if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue;
      var b1 = findNode(world, B.a);
      var b2 = findNode(world, B.b);
      if (!b1 || !b2) continue;
      var hit = closestSegs(a1.x, a1.y, a2.x, a2.y, b1.x, b1.y, b2.x, b2.y);
      if (hit.dist >= minD) continue;
      var nx;
      var ny;
      if (hit.dist < 1e-5) {
        var adx = a2.x - a1.x;
        var ady = a2.y - a1.y;
        var al = Math.sqrt(adx * adx + ady * ady) || 1;
        nx = -ady / al;
        ny = adx / al;
      } else {
        nx = (hit.ax - hit.bx) / hit.dist;
        ny = (hit.ay - hit.by) / hit.dist;
      }
      var push = Math.min((minD - hit.dist) * CONFIG.COLLIDE_PUSH, 3);
      var wa1 = (1 - hit.ta) * a1.inv;
      var wa2 = hit.ta * a2.inv;
      var wb1 = (1 - hit.tb) * b1.inv;
      var wb2 = hit.tb * b2.inv;
      var total = wa1 + wa2 + wb1 + wb2;
      if (total < 1e-8) continue;
      if (!a1.fixed) {
        a1.x += nx * push * (wa1 / total);
        a1.y += ny * push * (wa1 / total);
      }
      if (!a2.fixed) {
        a2.x += nx * push * (wa2 / total);
        a2.y += ny * push * (wa2 / total);
      }
      if (!b1.fixed) {
        b1.x -= nx * push * (wb1 / total);
        b1.y -= ny * push * (wb1 / total);
      }
      if (!b2.fixed) {
        b2.x -= nx * push * (wb2 / total);
        b2.y -= ny * push * (wb2 / total);
      }
    }
  }
}

function collideGround(world, geom) {
  var platforms = [geom.left, geom.right];
  for (var i = 0; i < world.nodes.length; i++) {
    var n = world.nodes[i];
    if (n.fixed) continue;
    for (var p = 0; p < platforms.length; p++) {
      var pl = platforms[p];
      if (n.x < pl.x - 4 || n.x > pl.x + pl.w + 4) continue;
      if (n.y > pl.y - 2 && n.y < pl.y + 20 && n.py <= pl.y + 8) {
        n.y = pl.y;
        if (n.vy > 0) n.vy = 0;
        n.vx *= 0.9;
      }
    }
    if (n.y > geom.floorY) {
      n.y = geom.floorY;
      if (n.vy > 0) n.vy = 0;
      n.vx *= 0.9;
    }
  }
}

function syncBoxes(world) {
  for (var i = 0; i < world.boxes.length; i++) {
    var box = world.boxes[i];
    if (!box.corners) continue;
    var c0 = findNode(world, box.corners[0]);
    var c1 = findNode(world, box.corners[1]);
    var c2 = findNode(world, box.corners[2]);
    var c3 = findNode(world, box.corners[3]);
    if (!c0 || !c1 || !c2 || !c3) continue;
    box.x = (c0.x + c1.x + c2.x + c3.x) * 0.25;
    box.y = (c0.y + c1.y + c2.y + c3.y) * 0.25;
    box.angle = Math.atan2(c1.y - c0.y, c1.x - c0.x);
  }
}

function updateStressAndBreak(ctx, dt) {
  var world = ctx.world;
  var peak = 0;
  for (var i = 0; i < world.beams.length; i++) {
    var beam = world.beams[i];
    if (beam.broken) continue;
    var len = beam._len != null ? beam._len : beam.rest;
    var mat = getMaterial(beam.materialId);
    var strain = Math.abs(len - beam.rest) / Math.max(beam.rest, 1);
    var limit = mat.breakStrain || CONFIG.BREAK_STRAIN;
    var stress = strain / limit;
    beam.stress = beam.stress * 0.75 + stress * 0.25;
    if (beam.stress > beam.peak) beam.peak = beam.stress;
    if (beam.peak > peak) peak = beam.peak;

    if (beam.stress >= 1) beam.hold += dt;
    else beam.hold = Math.max(0, beam.hold - dt * 0.5);

    if (beam.hold >= CONFIG.BREAK_HOLD) {
      beam.broken = true;
      ctx.stats.broken += 1;
      var a = findNode(world, beam.a);
      var b = findNode(world, beam.b);
      if (a && !a.fixed) {
        a.vx -= 20;
        a.vy -= 10;
      }
      if (b && !b.fixed) {
        b.vx += 20;
        b.vy -= 10;
      }
    }
  }
  ctx.stats.peakStress = Math.max(ctx.stats.peakStress, peak);
}
