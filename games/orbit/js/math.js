export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distSq(ax, ay, bx, by) {
  var dx = ax - bx;
  var dy = ay - by;
  return dx * dx + dy * dy;
}

export function length(x, y) {
  return Math.sqrt(x * x + y * y);
}

export function normalize(x, y) {
  var len = Math.sqrt(x * x + y * y);
  if (len < 1e-8) return { x: 0, y: 0, len: 0 };
  return { x: x / len, y: y / len, len: len };
}

export function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function randInt(a, b) {
  return (a + Math.random() * (b - a + 1)) | 0;
}

export function formatTime(s) {
  var m = Math.floor(s / 60);
  var sec = Math.floor(s % 60);
  return m + ':' + (sec < 10 ? '0' : '') + sec;
}

/** Soft exponential drag: v *= exp(-drag * dt) */
export function applyDrag(vx, vy, drag, dt) {
  var factor = Math.exp(-drag * dt);
  return { x: vx * factor, y: vy * factor };
}
