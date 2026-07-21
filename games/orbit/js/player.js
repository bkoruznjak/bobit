import { CONFIG } from './config.js';
import { applyDrag, clamp, length, normalize } from './math.js';

export function createPlayer() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: CONFIG.PLAYER_RADIUS,
    hp: CONFIG.PLAYER_MAX_HP,
    maxHp: CONFIG.PLAYER_MAX_HP,
    invuln: 0,
    alive: true,
    rotation: 0,
  };
}

export function resetPlayer(player, cx, cy) {
  player.x = cx;
  player.y = cy;
  player.vx = 0;
  player.vy = 0;
  player.radius = CONFIG.PLAYER_RADIUS;
  player.hp = CONFIG.PLAYER_MAX_HP;
  player.maxHp = CONFIG.PLAYER_MAX_HP;
  player.invuln = 0;
  player.alive = true;
  player.rotation = 0;
}

export function updatePlayer(player, input, dt, width, height) {
  if (!player.alive) return;

  var accelX = 0;
  var accelY = 0;

  var move = input.moveVector();
  accelX += move.x * CONFIG.PLAYER_ACCEL;
  accelY += move.y * CONFIG.PLAYER_ACCEL;

  if (input.pointerActive) {
    var dx = input.pointerX - player.x;
    var dy = input.pointerY - player.y;
    var n = normalize(dx, dy);
    if (n.len > 8) {
      accelX += n.x * CONFIG.PLAYER_ACCEL * CONFIG.POINTER_ACCEL_SCALE;
      accelY += n.y * CONFIG.PLAYER_ACCEL * CONFIG.POINTER_ACCEL_SCALE;
    }
  }

  player.vx += accelX * dt;
  player.vy += accelY * dt;

  var dragged = applyDrag(player.vx, player.vy, CONFIG.PLAYER_DRAG, dt);
  player.vx = dragged.x;
  player.vy = dragged.y;

  var spd = length(player.vx, player.vy);
  if (spd > CONFIG.PLAYER_MAX_SPEED) {
    var scale = CONFIG.PLAYER_MAX_SPEED / spd;
    player.vx *= scale;
    player.vy *= scale;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  /* Idle spin + a little extra when moving */
  var spin = CONFIG.PLAYER_SPIN_SPEED + length(player.vx, player.vy) * 0.002;
  player.rotation += spin * dt;

  var pad = player.radius;
  player.x = clamp(player.x, pad, width - pad);
  player.y = clamp(player.y, pad, height - pad);

  if (player.invuln > 0) {
    player.invuln = Math.max(0, player.invuln - dt);
  }
}

export function damagePlayer(player, amount) {
  if (!player.alive || player.invuln > 0) return false;
  player.hp -= amount;
  player.invuln = CONFIG.PLAYER_INVULN_TIME;
  if (player.hp <= 0) {
    player.hp = 0;
    player.alive = false;
  }
  return true;
}
