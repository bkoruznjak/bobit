import { CONFIG } from './config.js';
import { clamp } from './math.js';

/**
 * requestAnimationFrame loop with dt clamp and visibility handling.
 */
export function createLoop(hooks) {
  var lastTime = 0;
  var rafId = 0;
  var running = false;
  var fps = 60;
  var fpsAccum = 0;
  var fpsFrames = 0;

  function frame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    if (document.hidden) {
      lastTime = now;
      return;
    }

    var dt = clamp((now - lastTime) / 1000, 0, CONFIG.MAX_DT);
    lastTime = now;

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.5) {
      fps = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }

    hooks.update(dt, fps);
    hooks.render();
  }

  function start() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function resetClock() {
    lastTime = performance.now();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (hooks.onHidden) hooks.onHidden();
    } else {
      resetClock();
      if (hooks.onVisible) hooks.onVisible();
    }
  });

  return {
    start: start,
    stop: stop,
    resetClock: resetClock,
    get fps() {
      return fps;
    },
  };
}
