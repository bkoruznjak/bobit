import { CONFIG } from './config.js';
import { clamp } from './math.js';

export function createLoop(hooks) {
  var last = 0;
  var raf = 0;
  var running = false;
  var fps = 60;
  var fpsT = 0;
  var fpsN = 0;
  var acc = 0;
  var scale = 1;

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) {
      last = now;
      acc = 0;
      return;
    }
    var dt = clamp((now - last) / 1000, 0, CONFIG.MAX_FRAME_DT);
    last = now;
    fpsT += dt;
    fpsN++;
    if (fpsT >= 0.5) {
      fps = fpsN / fpsT;
      fpsT = 0;
      fpsN = 0;
    }

    acc += dt * scale;
    var steps = 0;
    while (acc >= CONFIG.DT && steps < CONFIG.SUBSTEPS) {
      hooks.fixed(CONFIG.DT);
      acc -= CONFIG.DT;
      steps++;
    }
    if (steps === CONFIG.SUBSTEPS) acc = 0;
    hooks.update(dt * scale, fps);
    hooks.render();
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      last = performance.now();
      acc = 0;
    } else if (hooks.onHidden) {
      hooks.onHidden();
    }
  });

  return {
    start: function () {
      if (running) return;
      running = true;
      last = performance.now();
      acc = 0;
      raf = requestAnimationFrame(frame);
    },
    stop: function () {
      running = false;
      if (raf) cancelAnimationFrame(raf);
    },
    setSpeed: function (s) {
      scale = clamp(s, 0.25, 4);
    },
    get fps() {
      return fps;
    },
  };
}
