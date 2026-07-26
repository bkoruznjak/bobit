import { CONFIG } from './config.js';
import { getMaterial } from './materials.js';
import { stressColor } from './math.js';
import { findNode } from './world.js';

export function createRenderer(canvas) {
  return {
    canvas: canvas,
    ctx: canvas.getContext('2d'),
    dpr: 1,
    scale: 1,
    ox: 0,
    oy: 0,
  };
}

export function resizeRenderer(r, cssW, cssH, worldW, worldH) {
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  r.dpr = dpr;
  r.canvas.width = Math.max(1, (cssW * dpr) | 0);
  r.canvas.height = Math.max(1, (cssH * dpr) | 0);
  r.canvas.style.width = cssW + 'px';
  r.canvas.style.height = cssH + 'px';
  /* Cover the playable band above the HUD so the valley floor stays visible */
  var safeBottom = 108;
  var availH = Math.max(1, cssH - safeBottom);
  r.scale = Math.max(cssW / worldW, availH / worldH);
  r.ox = (cssW - worldW * r.scale) * 0.5;
  r.oy = Math.min(0, availH - worldH * r.scale);
  r.cssW = cssW;
  r.cssH = cssH;
}

export function screenToWorld(r, sx, sy) {
  return {
    x: (sx - r.ox) / r.scale,
    y: (sy - r.oy) / r.scale,
  };
}

export function draw(r, ctx) {
  var c = r.ctx;
  var dpr = r.dpr;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = CONFIG.COLOR_BG;
  c.fillRect(0, 0, r.cssW, r.cssH);

  c.save();
  c.translate(r.ox, r.oy);
  c.scale(r.scale, r.scale);

  drawBackground(c, ctx);
  if (ctx.state === 'building') drawGrid(c, ctx);
  drawCliffs(c, ctx);
  drawGoal(c, ctx);
  drawBoxes(c, ctx);
  drawBeams(c, ctx);
  drawNodes(c, ctx);
  drawWagon(c, ctx);
  drawEditor(c, ctx);

  c.restore();

  if (CONFIG.DEBUG) {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(8, 8, 160, 70);
    c.fillStyle = '#3dffa8';
    c.font = '12px monospace';
    c.fillText('fps ' + (ctx.fps | 0), 16, 28);
    c.fillText('nodes ' + ctx.world.nodes.length, 16, 44);
    c.fillText('beams ' + ctx.world.beams.length, 16, 60);
  }
}

function drawBackground(c, ctx) {
  var g = c.createLinearGradient(0, 0, 0, ctx.level.worldHeight);
  g.addColorStop(0, CONFIG.COLOR_BG);
  g.addColorStop(1, '#070a0e');
  c.fillStyle = g;
  c.fillRect(0, 0, ctx.level.worldWidth, ctx.level.worldHeight);
}

function drawGrid(c, ctx) {
  var step = CONFIG.GRID;
  var w = ctx.level.worldWidth;
  var h = ctx.level.worldHeight;
  c.strokeStyle = CONFIG.COLOR_GRID;
  c.lineWidth = 1;
  c.beginPath();
  for (var x = 0; x <= w; x += step) {
    c.moveTo(x, 0);
    c.lineTo(x, h);
  }
  for (var y = 0; y <= h; y += step) {
    c.moveTo(0, y);
    c.lineTo(w, y);
  }
  c.stroke();
}

function drawCliffs(c, ctx) {
  var geom = ctx.geom;
  var floorY = geom.floorY;
  var floorH = Math.max(48, ctx.level.worldHeight - floorY);

  function cliff(rect) {
    /* Cliff body stops on the valley floor */
    c.fillStyle = CONFIG.COLOR_CLIFF;
    c.fillRect(rect.x, rect.y, rect.w, floorY - rect.y);
    c.fillStyle = CONFIG.COLOR_PLATFORM;
    c.fillRect(rect.x, rect.y, rect.w, 10);
    c.strokeStyle = CONFIG.COLOR_EDGE;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(rect.x, rect.y);
    c.lineTo(rect.x + rect.w, rect.y);
    c.stroke();
  }
  cliff(geom.left);
  cliff(geom.right);

  /* Valley void above the floor */
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.fillRect(geom.gap.x, geom.topY, geom.gap.w, floorY - geom.topY);

  /* Continuous solid ground across the whole world bottom */
  c.fillStyle = '#141c28';
  c.fillRect(0, floorY, ctx.level.worldWidth, floorH);
  c.fillStyle = '#1e2a3a';
  c.fillRect(0, floorY, ctx.level.worldWidth, 22);
  c.fillStyle = CONFIG.COLOR_PLATFORM;
  c.fillRect(0, floorY, ctx.level.worldWidth, 12);
  c.strokeStyle = '#5a6a80';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, floorY);
  c.lineTo(ctx.level.worldWidth, floorY);
  c.stroke();
  /* Bright lip so the bottom reads clearly in the gap */
  c.strokeStyle = CONFIG.COLOR_PRIMARY;
  c.globalAlpha = 0.55;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(geom.gap.x, floorY);
  c.lineTo(geom.gap.x + geom.gap.w, floorY);
  c.stroke();
  c.globalAlpha = 1;
}

function drawGoal(c, ctx) {
  var g = ctx.geom;
  c.fillStyle = CONFIG.COLOR_GOAL;
  c.fillRect(g.goalX, g.topY - 6, g.goalW, 6);
  c.fillStyle = CONFIG.COLOR_PRIMARY;
  c.font = '600 11px sans-serif';
  c.fillText('GOAL', g.goalX + 4, g.topY - 12);
}

function drawBoxes(c, ctx) {
  var sim = ctx.state === 'simulating' || ctx.state === 'paused';
  for (var i = 0; i < ctx.world.boxes.length; i++) {
    var box = ctx.world.boxes[i];
    var mat = getMaterial(box.materialId);
    c.save();
    c.translate(box.x, box.y);
    c.rotate(box.angle || 0);
    c.fillStyle = mat.color;
    c.strokeStyle =
      ctx.editor.selected && ctx.editor.selected.id === box.id
        ? '#7c6bff'
        : mat.outline;
    c.lineWidth = 2;
    c.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
    c.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
    c.restore();
  }
}

function drawBeams(c, ctx) {
  var sim =
    ctx.state === 'simulating' ||
    ctx.state === 'paused' ||
    ctx.state === 'success' ||
    ctx.state === 'failure';
  for (var i = 0; i < ctx.world.beams.length; i++) {
    var beam = ctx.world.beams[i];
    var a = findNode(ctx.world, beam.a);
    var b = findNode(ctx.world, beam.b);
    if (!a || !b) continue;
    var mat = getMaterial(beam.materialId);

    if (beam.broken) {
      var mx = (a.x + b.x) * 0.5;
      var my = (a.y + b.y) * 0.5;
      c.strokeStyle = '#5a4030';
      c.lineWidth = mat.thickness * 0.7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(a.x + (mx - a.x) * 0.5, a.y + (my - a.y) * 0.5);
      c.moveTo(b.x, b.y);
      c.lineTo(b.x + (mx - b.x) * 0.5, b.y + (my - b.y) * 0.5);
      c.stroke();
      continue;
    }

    var color = sim ? stressColor(beam.stress, ctx.simTime) : mat.color;
    c.lineCap = 'round';
    c.strokeStyle = mat.outline;
    c.lineWidth = mat.thickness + 2;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = mat.thickness;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();

    if (ctx.editor.selected && ctx.editor.selected.id === beam.id) {
      c.setLineDash([4, 4]);
      c.strokeStyle = '#7c6bff';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
      c.setLineDash([]);
    }
  }
}

function drawNodes(c, ctx) {
  for (var i = 0; i < ctx.world.nodes.length; i++) {
    var n = ctx.world.nodes[i];
    c.beginPath();
    if (n.anchor) {
      c.strokeStyle = CONFIG.COLOR_PRIMARY;
      c.fillStyle = 'rgba(61,255,168,0.15)';
      c.lineWidth = 2;
      c.arc(n.x, n.y, 7, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(n.x - 9, n.y);
      c.lineTo(n.x + 9, n.y);
      c.moveTo(n.x, n.y - 9);
      c.lineTo(n.x, n.y + 9);
      c.stroke();
    } else {
      c.fillStyle = n.boxId ? CONFIG.COLOR_WARNING : CONFIG.COLOR_NODE;
      c.arc(n.x, n.y, n.boxId ? 5 : 3.5, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function drawWagon(c, ctx) {
  var w = ctx.wagon;

  if (w.shattered) {
    drawDebris(c, w);
    return;
  }

  c.save();
  c.translate(w.x, w.y);
  c.rotate(w.angle);

  /* Axle */
  c.strokeStyle = '#5c6573';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-w.wheelBase * 0.5, w.wheelDrop - 2);
  c.lineTo(w.wheelBase * 0.5, w.wheelDrop - 2);
  c.stroke();

  /* Basket / chariot body */
  c.fillStyle = '#d8c3a5';
  c.strokeStyle = '#8a6840';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-w.w * 0.42, -w.h * 0.15);
  c.lineTo(w.w * 0.28, -w.h * 0.15);
  c.lineTo(w.w * 0.38, w.h * 0.35);
  c.lineTo(-w.w * 0.48, w.h * 0.35);
  c.closePath();
  c.fill();
  c.stroke();

  /* Side rail */
  c.strokeStyle = CONFIG.COLOR_PRIMARY;
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-w.w * 0.4, -w.h * 0.55);
  c.lineTo(w.w * 0.22, -w.h * 0.55);
  c.lineTo(w.w * 0.22, -w.h * 0.15);
  c.stroke();

  /* Front yoke / nose */
  c.fillStyle = '#c49a6c';
  c.beginPath();
  c.moveTo(w.w * 0.28, -w.h * 0.05);
  c.lineTo(w.w * 0.55, w.h * 0.05);
  c.lineTo(w.w * 0.28, w.h * 0.25);
  c.closePath();
  c.fill();
  c.strokeStyle = '#8a6840';
  c.stroke();

  /* Accent stripe */
  c.fillStyle = CONFIG.COLOR_PRIMARY;
  c.fillRect(-w.w * 0.35, w.h * 0.05, w.w * 0.5, 3);

  /* Stacked cargo wagons / crates */
  for (var cIdx = 0; cIdx < w.cargo; cIdx++) {
    var cy = -w.h * 0.15 - 11 - cIdx * 10;
    var cx = -4 + (cIdx % 2) * 2;
    c.fillStyle = cIdx % 2 ? '#8b7355' : '#a08968';
    c.strokeStyle = '#5c4a32';
    c.lineWidth = 1.5;
    c.fillRect(cx - 12, cy - 5, 24, 10);
    c.strokeRect(cx - 12, cy - 5, 24, 10);
    c.strokeStyle = '#3dffa8';
    c.globalAlpha = 0.45;
    c.beginPath();
    c.moveTo(cx - 8, cy);
    c.lineTo(cx + 8, cy);
    c.stroke();
    c.globalAlpha = 1;
  }

  /* Wheels with spokes — compression lifts wheel toward body (stays on road) */
  for (var i = 0; i < w.wheels.length; i++) {
    var wheel = w.wheels[i];
    var wx = wheel.side * w.wheelBase * 0.5;
    var wy = w.wheelDrop - wheel.comp;
    drawChariotWheel(c, wx, wy, w.r, wheel.spin);
  }

  c.restore();
}

function drawChariotWheel(c, x, y, r, spin) {
  c.save();
  c.translate(x, y);
  c.rotate(spin);

  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fillStyle = '#6d7789';
  c.fill();
  c.strokeStyle = '#3a4250';
  c.lineWidth = 2.5;
  c.stroke();

  c.strokeStyle = '#9aa5b5';
  c.lineWidth = 1.5;
  for (var s = 0; s < 6; s++) {
    var a = (s / 6) * Math.PI * 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
    c.stroke();
  }

  c.beginPath();
  c.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  c.fillStyle = '#c49a6c';
  c.fill();
  c.strokeStyle = '#8a6840';
  c.lineWidth = 1.5;
  c.stroke();

  c.restore();
}

function drawDebris(c, w) {
  for (var i = 0; i < w.debris.length; i++) {
    var d = w.debris[i];
    if (d.life <= 0) continue;
    var alpha = Math.min(1, d.life);
    c.save();
    c.globalAlpha = alpha;
    c.translate(d.x, d.y);
    c.rotate(d.rot);

    if (d.kind === 'wheel') {
      drawChariotWheel(c, 0, 0, d.r || 10, 0);
    } else if (d.kind === 'cargo') {
      c.fillStyle = '#a08968';
      c.strokeStyle = '#5c4a32';
      c.lineWidth = 1.5;
      c.fillRect(-d.vw / 2, -d.vh / 2, d.vw, d.vh);
      c.strokeRect(-d.vw / 2, -d.vh / 2, d.vw, d.vh);
    } else if (d.kind === 'shard') {
      c.fillStyle = '#c49a6c';
      c.fillRect(-d.vw / 2, -d.vh / 2, d.vw, d.vh);
    } else {
      c.fillStyle = d.kind === 'rail' ? CONFIG.COLOR_PRIMARY : '#d8c3a5';
      c.strokeStyle = '#8a6840';
      c.lineWidth = 1.5;
      c.fillRect(-d.vw / 2, -d.vh / 2, d.vw, d.vh);
      c.strokeRect(-d.vw / 2, -d.vh / 2, d.vw, d.vh);
    }
    c.restore();
  }
  c.globalAlpha = 1;
}

function drawEditor(c, ctx) {
  if (ctx.state !== 'building') return;
  var ed = ctx.editor;
  if (ed.tool === 'beam' && ed.dragFrom && ed.dragTo) {
    c.strokeStyle = ed.valid ? 'rgba(61,255,168,0.7)' : 'rgba(255,92,122,0.7)';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ed.dragFrom.x, ed.dragFrom.y);
    c.lineTo(ed.dragTo.x, ed.dragTo.y);
    c.stroke();
  }
  if (ed.hover && (ed.tool === 'beam' || ed.tool === 'box')) {
    var joint = ed.hover.joint;
    c.strokeStyle = joint ? CONFIG.COLOR_PRIMARY : '#8b96a8';
    c.fillStyle = joint ? 'rgba(61,255,168,0.2)' : 'transparent';
    c.lineWidth = joint ? 2.5 : 1.5;
    c.beginPath();
    c.arc(ed.hover.x, ed.hover.y, joint ? 10 : 6, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
}
