import { CONFIG } from './config.js';
import { length } from './math.js';

export function createRenderer(canvas) {
  var ctx = canvas.getContext('2d');
  var stars = [];
  var i;
  for (i = 0; i < CONFIG.STAR_COUNT; i++) {
    stars.push({
      x: Math.random(),
      y: Math.random(),
      size: 0.5 + Math.random() * 1.5,
      a: 0.15 + Math.random() * 0.45,
    });
  }

  return {
    canvas: canvas,
    ctx: ctx,
    stars: stars,
    dpr: 1,
  };
}

export function setRendererDpr(renderer, dpr) {
  renderer.dpr = dpr;
}

/**
 * Draw in CSS-pixel world space. Canvas buffer is sized by DPR;
 * we clear the full buffer then scale so (width, height) fills the stage.
 */
export function render(renderer, world) {
  var ctx = renderer.ctx;
  var canvas = renderer.canvas;
  var dpr = renderer.dpr || 1;
  var w = world.width;
  var h = world.height;
  var cam = world.camera;
  var player = world.player;
  var asteroids = world.asteroids;
  var particles = world.particles;
  var debug = CONFIG.DEBUG;

  /* Clear entire device-pixel buffer (fixes leftover edge particles) */
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = CONFIG.COLOR_BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  /* Draw in CSS pixel space across the full canvas */
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.save();
  ctx.translate(cam.offsetX, cam.offsetY);

  drawStars(ctx, renderer.stars, w, h);
  drawGrid(ctx, w, h);

  if (debug || CONFIG.SHOW_GRAVITY_RING || world.showGravityHint) {
    ctx.beginPath();
    ctx.arc(player.x, player.y, CONFIG.GRAVITY_RADIUS, 0, Math.PI * 2);
    ctx.strokeStyle = CONFIG.COLOR_GRAVITY_RING;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /* Aim marker while holding pointer */
  if (world.pointerActive && world.state === 'playing') {
    ctx.beginPath();
    ctx.arc(world.pointerX, world.pointerY, 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(61, 255, 168, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(world.pointerX, world.pointerY);
    ctx.strokeStyle = 'rgba(61, 255, 168, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawAsteroids(ctx, asteroids, debug);
  drawParticles(ctx, particles);
  drawPlayer(ctx, player, world.state);

  ctx.restore();

  if (debug) {
    drawDebug(ctx, world);
  }
}

function drawStars(ctx, stars, w, h) {
  for (var i = 0; i < stars.length; i++) {
    var s = stars[i];
    ctx.globalAlpha = s.a;
    ctx.fillStyle = CONFIG.COLOR_STAR;
    ctx.fillRect(s.x * w, s.y * h, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawGrid(ctx, w, h) {
  ctx.strokeStyle = CONFIG.COLOR_GRID;
  ctx.lineWidth = 1;
  var step = CONFIG.GRID_STEP;
  var x;
  var y;
  for (x = 0; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (y = 0; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function drawAsteroids(ctx, asteroids, debug) {
  var list = asteroids.activeList;
  var pool = list && list.length ? list : asteroids.pool;

  for (var i = 0; i < pool.length; i++) {
    var a = pool[i];
    if (!a.active) continue;

    var spd = length(a.vx, a.vy);
    if (spd > CONFIG.ASTEROID_TRAIL_SPEED && a.trail) {
      ctx.beginPath();
      ctx.moveTo(a.trail[0], a.trail[1]);
      for (var t = 2; t < a.trail.length; t += 2) {
        ctx.lineTo(a.trail[t], a.trail[t + 1]);
      }
      ctx.strokeStyle = 'rgba(139, 150, 168, 0.25)';
      ctx.lineWidth = Math.max(1, a.radius * 0.25);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rotation);
    ctx.beginPath();
    var sides = a.sides;
    var r = a.radius;
    for (var s = 0; s < sides; s++) {
      var ang = (s / sides) * Math.PI * 2;
      var rr = r * (0.82 + ((s * 37) % 10) * 0.018);
      var px = Math.cos(ang) * rr;
      var py = Math.sin(ang) * rr;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = a.color || CONFIG.COLOR_ASTEROID;
    ctx.fill();
    ctx.strokeStyle = 'rgba(238, 242, 248, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    if (debug) {
      ctx.strokeStyle = 'rgba(255, 193, 77, 0.55)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + a.vx * 0.12, a.y + a.vy * 0.12);
      ctx.stroke();
    }
  }
}

function drawParticles(ctx, particles) {
  var pool = particles.pool;
  for (var i = 0; i < pool.length; i++) {
    var p = pool[i];
    if (!p.active) continue;
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, player, state) {
  if (state === 'ready' || state === 'loading') return;
  if (!player.alive && state === 'gameOver') return;

  ctx.save();
  if (player.invuln > 0 && ((player.invuln * 20) | 0) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = CONFIG.COLOR_PRIMARY;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(11, 15, 20, 0.55)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 3, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(61, 255, 168, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawDebug(ctx, world) {
  var player = world.player;
  var lines = [
    'FPS: ' + world.fps.toFixed(0),
    'Asteroids: ' + world.asteroids.activeCount,
    'Particles: ' + world.particles.activeCount,
    'Vel: ' + length(player.vx, player.vy).toFixed(1),
    'Gravity R: ' + CONFIG.GRAVITY_RADIUS,
  ];
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(8, 8, 160, 14 + lines.length * 14);
  ctx.fillStyle = CONFIG.COLOR_PRIMARY;
  ctx.font = '12px ui-monospace, monospace';
  ctx.textAlign = 'left';
  for (var i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], 14, 22 + i * 14);
  }
}
