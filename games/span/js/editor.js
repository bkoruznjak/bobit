import { CONFIG } from './config.js';
import { dist, snapGrid } from './math.js';
import {
  addBeam,
  addBox,
  findNode,
  getOrCreateJoint,
  materialCost,
  pushUndo,
  removeBeam,
  removeBox,
} from './world.js';

export function createEditor() {
  return {
    tool: 'beam',
    dragFrom: null,
    dragTo: null,
    hover: null,
    selected: null, /* { kind, id } */
    valid: false,
  };
}

/**
 * Snap priority: existing joints > anchors (already joints) > grid.
 */
export function snap(ctx, x, y) {
  var best = null;
  var bestD = CONFIG.SNAP;

  for (var i = 0; i < ctx.world.nodes.length; i++) {
    var n = ctx.world.nodes[i];
    var d = dist(x, y, n.x, n.y);
    if (d < bestD) {
      bestD = d;
      best = { x: n.x, y: n.y, node: n, joint: true };
    }
  }

  if (best) return best;

  var gx = snapGrid(x, CONFIG.GRID);
  var gy = snapGrid(y, CONFIG.GRID);
  return { x: gx, y: gy, node: null, joint: false };
}

export function setTool(editor, tool) {
  editor.tool = tool;
  editor.dragFrom = null;
  editor.dragTo = null;
  editor.selected = null;
  editor.valid = false;
}

export function onDown(ctx, editor, x, y) {
  var s = snap(ctx, x, y);
  editor.hover = s;
  if (editor.tool === 'beam') {
    editor.dragFrom = s;
    editor.dragTo = s;
    editor.valid = false;
    return;
  }
  if (editor.tool === 'box') {
    pushUndo(ctx.world);
    addBox(ctx.world, s.x, s.y, 'support_box');
    return;
  }
  if (editor.tool === 'select') {
    editor.selected = pick(ctx, x, y);
  }
}

export function onMove(ctx, editor, x, y, down) {
  var s = snap(ctx, x, y);
  editor.hover = s;
  if (editor.tool === 'beam' && down && editor.dragFrom) {
    editor.dragTo = s;
    var len = dist(editor.dragFrom.x, editor.dragFrom.y, s.x, s.y);
    editor.valid =
      len >= CONFIG.MIN_BEAM &&
      len <= CONFIG.MAX_BEAM &&
      !(editor.dragFrom.node && s.node && editor.dragFrom.node.id === s.node.id);
  }
}

export function onUp(ctx, editor, x, y) {
  if (editor.tool === 'beam' && editor.dragFrom) {
    var to = snap(ctx, x, y);
    editor.dragTo = to;
    var len = dist(editor.dragFrom.x, editor.dragFrom.y, to.x, to.y);
    if (len >= CONFIG.MIN_BEAM && len <= CONFIG.MAX_BEAM) {
      pushUndo(ctx.world);
      var a = editor.dragFrom.node || getOrCreateJoint(ctx.world, editor.dragFrom.x, editor.dragFrom.y);
      var b = to.node || getOrCreateJoint(ctx.world, to.x, to.y);
      if (!addBeam(ctx.world, a, b, 'wooden_beam')) {
        if (ctx.world.undo.length) ctx.world.undo.pop();
      }
    }
  }
  editor.dragFrom = null;
  editor.dragTo = null;
  editor.valid = false;
}

function pick(ctx, x, y) {
  for (var i = 0; i < ctx.world.boxes.length; i++) {
    var box = ctx.world.boxes[i];
    if (Math.abs(x - box.x) <= box.w / 2 && Math.abs(y - box.y) <= box.h / 2) {
      return { kind: 'box', id: box.id };
    }
  }
  var best = 18;
  var hit = null;
  for (var b = 0; b < ctx.world.beams.length; b++) {
    var beam = ctx.world.beams[b];
    var na = findNode(ctx.world, beam.a);
    var nb = findNode(ctx.world, beam.b);
    if (!na || !nb) continue;
    var d = pointSeg(x, y, na.x, na.y, nb.x, nb.y);
    if (d < best) {
      best = d;
      hit = { kind: 'beam', id: beam.id };
    }
  }
  return hit;
}

function pointSeg(px, py, ax, ay, bx, by) {
  var abx = bx - ax;
  var aby = by - ay;
  var t = ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby || 1);
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, ax + abx * t, ay + aby * t);
}

export function deleteSelected(ctx, editor) {
  if (!editor.selected) return false;
  pushUndo(ctx.world);
  if (editor.selected.kind === 'beam') removeBeam(ctx.world, editor.selected.id);
  if (editor.selected.kind === 'box') removeBox(ctx.world, editor.selected.id);
  editor.selected = null;
  return true;
}

export function buildStats(ctx) {
  return {
    cost: materialCost(ctx.world),
    beams: ctx.world.beams.filter(function (b) {
      return !b.broken;
    }).length,
    boxes: ctx.world.boxes.length,
    cargo: ctx.wagon ? ctx.wagon.cargo : 0,
  };
}
