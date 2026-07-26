import { CONFIG } from './config.js';
import { getMaterial } from './materials.js';
import { dist } from './math.js';

var _id = 1;
function uid(prefix) {
  return prefix + _id++;
}

export function resetIds() {
  _id = 1;
}

export function createWorld() {
  return {
    nodes: [],
    beams: [],
    boxes: [],
    undo: [],
  };
}

export function clearWorld(world) {
  world.nodes.length = 0;
  world.beams.length = 0;
  world.boxes.length = 0;
  world.undo.length = 0;
}

export function seedAnchors(world, level) {
  var anchors = level.anchors || [];
  for (var i = 0; i < anchors.length; i++) {
    var a = anchors[i];
    if (findNode(world, a.id)) continue;
    world.nodes.push(makeNode(a.x, a.y, { id: a.id, fixed: true, anchor: true }));
  }
}

function makeNode(x, y, opts) {
  opts = opts || {};
  var mass = opts.mass != null ? opts.mass : 2;
  return {
    id: opts.id || uid('n'),
    x: x,
    y: y,
    px: x,
    py: y,
    vx: 0,
    vy: 0,
    mass: mass,
    inv: opts.fixed ? 0 : 1 / mass,
    fixed: !!opts.fixed,
    anchor: !!opts.anchor,
    boxId: opts.boxId || null,
  };
}

export function findNode(world, id) {
  for (var i = 0; i < world.nodes.length; i++) {
    if (world.nodes[i].id === id) return world.nodes[i];
  }
  return null;
}

/**
 * The only way to create/reuse joints.
 * Always returns an existing node within SNAP, else creates one.
 */
export function getOrCreateJoint(world, x, y, opts) {
  opts = opts || {};
  var best = null;
  var bestD = CONFIG.SNAP * CONFIG.SNAP;
  for (var i = 0; i < world.nodes.length; i++) {
    var n = world.nodes[i];
    var dx = n.x - x;
    var dy = n.y - y;
    var d2 = dx * dx + dy * dy;
    if (d2 <= bestD) {
      bestD = d2;
      best = n;
    }
  }
  if (best) return best;
  if (world.nodes.length >= CONFIG.MAX_NODES) return null;
  var node = makeNode(x, y, opts);
  world.nodes.push(node);
  return node;
}

export function addBeam(world, nodeA, nodeB, materialId) {
  if (!nodeA || !nodeB || nodeA.id === nodeB.id) return null;
  var len = dist(nodeA.x, nodeA.y, nodeB.x, nodeB.y);
  if (len < CONFIG.MIN_BEAM || len > CONFIG.MAX_BEAM) return null;
  if (world.beams.length >= CONFIG.MAX_BEAMS) return null;
  for (var i = 0; i < world.beams.length; i++) {
    var b = world.beams[i];
    if (
      (b.a === nodeA.id && b.b === nodeB.id) ||
      (b.a === nodeB.id && b.b === nodeA.id)
    ) {
      return null;
    }
  }
  var mat = getMaterial(materialId || 'wooden_beam');
  var beam = {
    id: uid('b'),
    a: nodeA.id,
    b: nodeB.id,
    materialId: mat.id,
    rest: len,
    mass: mat.massPerLength * len,
    broken: false,
    stress: 0,
    peak: 0,
    hold: 0,
  };
  world.beams.push(beam);
  return beam;
}

export function addBox(world, x, y, materialId) {
  if (world.boxes.length >= CONFIG.MAX_BOXES) return null;
  var mat = getMaterial(materialId || 'support_box');
  var size = mat.size || CONFIG.BOX_SIZE;
  var hw = size / 2;
  var box = {
    id: uid('x'),
    materialId: mat.id,
    x: x,
    y: y,
    w: size,
    h: size,
    mass: mat.mass,
    angle: 0,
    corners: null,
    links: null,
  };
  var c0 = getOrCreateJoint(world, x - hw, y - hw, { mass: mat.mass / 4, boxId: box.id });
  var c1 = getOrCreateJoint(world, x + hw, y - hw, { mass: mat.mass / 4, boxId: box.id });
  var c2 = getOrCreateJoint(world, x + hw, y + hw, { mass: mat.mass / 4, boxId: box.id });
  var c3 = getOrCreateJoint(world, x - hw, y + hw, { mass: mat.mass / 4, boxId: box.id });
  if (!c0 || !c1 || !c2 || !c3) return null;
  c0.boxId = box.id;
  c1.boxId = box.id;
  c2.boxId = box.id;
  c3.boxId = box.id;
  /* Pin exact corners */
  c0.x = x - hw;
  c0.y = y - hw;
  c1.x = x + hw;
  c1.y = y - hw;
  c2.x = x + hw;
  c2.y = y + hw;
  c3.x = x - hw;
  c3.y = y + hw;
  box.corners = [c0.id, c1.id, c2.id, c3.id];
  world.boxes.push(box);
  return box;
}

export function materialCost(world) {
  var cost = 0;
  for (var i = 0; i < world.beams.length; i++) {
    if (!world.beams[i].broken) cost += getMaterial(world.beams[i].materialId).cost;
  }
  for (var j = 0; j < world.boxes.length; j++) {
    cost += getMaterial(world.boxes[j].materialId).cost;
  }
  return cost;
}

export function countParts(world) {
  var beams = 0;
  for (var i = 0; i < world.beams.length; i++) {
    if (!world.beams[i].broken) beams++;
  }
  return { beams: beams, boxes: world.boxes.length };
}

export function integrity(world, originalBeams) {
  if (originalBeams <= 0) return 1;
  var alive = 0;
  for (var i = 0; i < world.beams.length; i++) {
    if (!world.beams[i].broken) alive++;
  }
  return alive / originalBeams;
}

export function snapshot(world) {
  return JSON.parse(
    JSON.stringify({
      nodes: world.nodes.map(function (n) {
        return {
          id: n.id,
          x: n.x,
          y: n.y,
          mass: n.mass,
          fixed: n.fixed,
          anchor: n.anchor,
          boxId: n.boxId,
        };
      }),
      beams: world.beams.map(function (b) {
        return {
          id: b.id,
          a: b.a,
          b: b.b,
          materialId: b.materialId,
          rest: b.rest,
          mass: b.mass,
        };
      }),
      boxes: world.boxes.map(function (bx) {
        return {
          id: bx.id,
          materialId: bx.materialId,
          x: bx.x,
          y: bx.y,
          w: bx.w,
          h: bx.h,
          mass: bx.mass,
          corners: bx.corners ? bx.corners.slice() : null,
        };
      }),
    })
  );
}

export function restore(world, snap) {
  world.nodes.length = 0;
  world.beams.length = 0;
  world.boxes.length = 0;
  for (var i = 0; i < snap.nodes.length; i++) {
    var n = snap.nodes[i];
    var node = makeNode(n.x, n.y, {
      id: n.id,
      mass: n.mass,
      fixed: n.fixed,
      anchor: n.anchor,
      boxId: n.boxId,
    });
    world.nodes.push(node);
  }
  for (var j = 0; j < snap.beams.length; j++) {
    var b = snap.beams[j];
    world.beams.push({
      id: b.id,
      a: b.a,
      b: b.b,
      materialId: b.materialId,
      rest: b.rest,
      mass: b.mass,
      broken: false,
      stress: 0,
      peak: 0,
      hold: 0,
    });
  }
  for (var k = 0; k < snap.boxes.length; k++) {
    var bx = snap.boxes[k];
    world.boxes.push({
      id: bx.id,
      materialId: bx.materialId,
      x: bx.x,
      y: bx.y,
      w: bx.w,
      h: bx.h,
      mass: bx.mass,
      angle: 0,
      corners: bx.corners ? bx.corners.slice() : null,
      links: null,
    });
  }
}

export function pushUndo(world) {
  world.undo.push(snapshot(world));
  if (world.undo.length > 30) world.undo.shift();
}

export function popUndo(world) {
  if (!world.undo.length) return false;
  restore(world, world.undo.pop());
  return true;
}

export function removeBeam(world, id) {
  world.beams = world.beams.filter(function (b) {
    return b.id !== id;
  });
  prune(world);
}

export function removeBox(world, id) {
  world.boxes = world.boxes.filter(function (b) {
    return b.id !== id;
  });
  for (var i = 0; i < world.nodes.length; i++) {
    if (world.nodes[i].boxId === id) world.nodes[i].boxId = null;
  }
  prune(world);
}

function prune(world) {
  var used = Object.create(null);
  for (var i = 0; i < world.beams.length; i++) {
    used[world.beams[i].a] = true;
    used[world.beams[i].b] = true;
  }
  for (var b = 0; b < world.boxes.length; b++) {
    var c = world.boxes[b].corners;
    if (!c) continue;
    for (var k = 0; k < c.length; k++) used[c[k]] = true;
  }
  world.nodes = world.nodes.filter(function (n) {
    return n.anchor || n.fixed || used[n.id];
  });
}
