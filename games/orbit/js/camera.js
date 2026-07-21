import { CONFIG } from './config.js';

export function createCamera() {
  return {
    shake: 0,
    offsetX: 0,
    offsetY: 0,
  };
}

export function resetCamera(camera) {
  camera.shake = 0;
  camera.offsetX = 0;
  camera.offsetY = 0;
}

export function addShake(camera, amount) {
  camera.shake = Math.min(24, camera.shake + amount);
}

export function updateCamera(camera, dt) {
  if (camera.shake <= 0.01) {
    camera.shake = 0;
    camera.offsetX = 0;
    camera.offsetY = 0;
    return;
  }
  camera.shake = Math.max(0, camera.shake - CONFIG.SHAKE_DECAY * dt * camera.shake);
  var mag = camera.shake * (CONFIG.SHAKE_STRENGTH / 10);
  camera.offsetX = (Math.random() * 2 - 1) * mag;
  camera.offsetY = (Math.random() * 2 - 1) * mag;
}
