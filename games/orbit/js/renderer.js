import { CONFIG } from './config.js';
import { length } from './math.js';
import { getSatelliteFacing } from './satellites.js';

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
  drawSatellites(ctx, world.satellites, player);
  drawComets(ctx, world.comets);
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

function drawSatellites(ctx, satellites, player) {
  if (!satellites || !satellites.list) return;
  var list = satellites.list;
  var wingW = CONFIG.SATELLITE_WING_W;
  var wingH = CONFIG.SATELLITE_WING_H;
  var bodyR = CONFIG.SATELLITE_BODY_RADIUS;

  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (!s.alive) continue;

    /* Faint orbital path (circle or ellipse) */
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(s.orbitTilt || 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, s.orbitRx, s.orbitRy, 0, 0, Math.PI * 2);
    ctx.strokeStyle =
      'rgba(77, 163, 255, ' + CONFIG.SATELLITE_ORBIT_RING_ALPHA + ')';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    var facing = getSatelliteFacing(s);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(facing);

    /* Wings */
    ctx.fillStyle = CONFIG.COLOR_SATELLITE_WING;
    ctx.fillRect(-wingW - bodyR * 0.2, -wingH * 0.5, wingW, wingH);
    ctx.fillRect(bodyR * 0.2, -wingH * 0.5, wingW, wingH);

    /* Body */
    ctx.beginPath();
    ctx.arc(0, 0, bodyR, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.COLOR_SATELLITE;
    ctx.fill();
    ctx.strokeStyle = 'rgba(238, 242, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }
}

function drawComets(ctx, comets) {
  if (!comets || !comets.pool) return;
  var pool = comets.pool;
  for (var i = 0; i < pool.length; i++) {
    var c = pool[i];
    if (!c.active) continue;

    var ang = Math.atan2(c.vy, c.vx);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ang);

    /* Hot elongated core */
    var grd = ctx.createLinearGradient(-c.radius * 2.2, 0, c.radius * 1.4, 0);
    grd.addColorStop(0, 'rgba(255, 90, 30, 0)');
    grd.addColorStop(0.35, 'rgba(255, 154, 31, 0.55)');
    grd.addColorStop(0.7, '#ffd24a');
    grd.addColorStop(1, '#fff3a0');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(0, 0, c.radius * 1.8, c.radius * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(c.radius * 0.15, 0, c.radius * 0.65, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8e0';
    ctx.fill();

    ctx.restore();
  }
}

function drawPlayer(ctx, player, state) {
  if (state === 'ready' || state === 'loading') return;
  if (!player.alive && state === 'gameOver') return;

  var x = player.x;
  var y = player.y;
  var r = player.radius;
  var rot = player.rotation || 0;

  ctx.save();
  if (player.invuln > 0 && ((player.invuln * 20) | 0) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  /* Atmosphere halo */
  ctx.beginPath();
  ctx.arc(x, y, r + 4, 0, Math.PI * 2);
  ctx.strokeStyle = CONFIG.COLOR_ATMOSPHERE;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  /* Clip to globe disk */
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();

  /* Ocean base */
  var ocean = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  ocean.addColorStop(0, '#2a6db0');
  ocean.addColorStop(0.55, CONFIG.COLOR_OCEAN);
  ocean.addColorStop(1, CONFIG.COLOR_OCEAN_DEEP);
  ctx.fillStyle = ocean;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  /* Rotating continents (orthographic longitude projection) */
  drawContinents(ctx, x, y, r, rot);

  /* Soft clouds */
  drawClouds(ctx, x, y, r, rot);

  /* Limb shading for a round look */
  var shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  shade.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(0.75, 'rgba(11, 15, 20, 0)');
  shade.addColorStop(1, CONFIG.COLOR_GLOBE_SHADE);
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  /* Crisp rim */
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(238, 242, 248, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

/* Stylized land masses: lon/lat in radians, size in globe radii */
var CONTINENTS = [
  { lon: -0.4, lat: 0.25, rw: 0.42, rh: 0.28 },
  { lon: 0.35, lat: -0.15, rw: 0.28, rh: 0.22 },
  { lon: 1.6, lat: 0.1, rw: 0.5, rh: 0.26 },
  { lon: 2.4, lat: -0.35, rw: 0.22, rh: 0.18 },
  { lon: -1.8, lat: -0.2, rw: 0.32, rh: 0.2 },
  { lon: 3.0, lat: 0.45, rw: 0.18, rh: 0.14 },
];

var CLOUDS = [
  { lon: 0.2, lat: 0.4, rw: 0.35, rh: 0.1 },
  { lon: 1.1, lat: -0.3, rw: 0.28, rh: 0.08 },
  { lon: -1.2, lat: 0.05, rw: 0.4, rh: 0.09 },
  { lon: 2.2, lat: 0.2, rw: 0.25, rh: 0.07 },
];

function projectGlobe(lon, lat, rot, r) {
  var L = lon + rot;
  var cosLat = Math.cos(lat);
  var x = Math.sin(L) * cosLat;
  var z = Math.cos(L) * cosLat;
  var y = Math.sin(lat);
  return { x: x * r, y: y * r, z: z, visible: z > -0.15 };
}

function drawContinents(ctx, cx, cy, r, rot) {
  for (var i = 0; i < CONTINENTS.length; i++) {
    var c = CONTINENTS[i];
    var p = projectGlobe(c.lon, c.lat, rot, r);
    if (!p.visible) continue;
    var scale = 0.55 + 0.45 * Math.max(0, p.z);
    ctx.beginPath();
    ctx.ellipse(
      cx + p.x,
      cy + p.y,
      c.rw * r * scale,
      c.rh * r * scale,
      c.lon * 0.3,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = p.z > 0.35 ? CONFIG.COLOR_LAND : CONFIG.COLOR_LAND_DIM;
    ctx.fill();
  }
}

function drawClouds(ctx, cx, cy, r, rot) {
  ctx.fillStyle = CONFIG.COLOR_CLOUD;
  for (var i = 0; i < CLOUDS.length; i++) {
    var c = CLOUDS[i];
    var p = projectGlobe(c.lon, c.lat, rot * 1.15, r);
    if (!p.visible) continue;
    var scale = 0.6 + 0.4 * Math.max(0, p.z);
    ctx.beginPath();
    ctx.ellipse(
      cx + p.x,
      cy + p.y,
      c.rw * r * scale,
      c.rh * r * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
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
