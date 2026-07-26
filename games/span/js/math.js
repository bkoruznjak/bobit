export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function dist(ax, ay, bx, by) {
  var dx = ax - bx;
  var dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function distSq(ax, ay, bx, by) {
  var dx = ax - bx;
  var dy = ay - by;
  return dx * dx + dy * dy;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function snapGrid(v, g) {
  return Math.round(v / g) * g;
}

export function formatTime(s) {
  var m = (s / 60) | 0;
  var sec = (s % 60) | 0;
  var tenth = ((s % 1) * 10) | 0;
  return m + ':' + (sec < 10 ? '0' : '') + sec + '.' + tenth;
}

/** Closest point on segment AB to P. */
export function closestOnSeg(px, py, ax, ay, bx, by) {
  var abx = bx - ax;
  var aby = by - ay;
  var apx = px - ax;
  var apy = py - ay;
  var ab2 = abx * abx + aby * aby;
  var t = ab2 < 1e-8 ? 0 : clamp((apx * abx + apy * aby) / ab2, 0, 1);
  return { x: ax + abx * t, y: ay + aby * t, t: t };
}

/** Closest points between two segments. */
export function closestSegs(a1x, a1y, a2x, a2y, b1x, b1y, b2x, b2y) {
  var dax = a2x - a1x;
  var day = a2y - a1y;
  var dbx = b2x - b1x;
  var dby = b2y - b1y;
  var rx = a1x - b1x;
  var ry = a1y - b1y;
  var aa = dax * dax + day * day;
  var ee = dbx * dbx + dby * dby;
  var bb = dax * dbx + day * dby;
  var cc = dax * rx + day * ry;
  var ff = dbx * rx + dby * ry;
  var eps = 1e-8;
  var ta;
  var tb;
  if (aa <= eps && ee <= eps) {
    ta = 0;
    tb = 0;
  } else if (aa <= eps) {
    ta = 0;
    tb = clamp(ff / ee, 0, 1);
  } else if (ee <= eps) {
    tb = 0;
    ta = clamp(-cc / aa, 0, 1);
  } else {
    var den = aa * ee - bb * bb;
    ta = Math.abs(den) < eps ? 0 : clamp((bb * ff - cc * ee) / den, 0, 1);
    tb = (bb * ta + ff) / ee;
    if (tb < 0) {
      tb = 0;
      ta = clamp(-cc / aa, 0, 1);
    } else if (tb > 1) {
      tb = 1;
      ta = clamp((bb - cc) / aa, 0, 1);
    }
  }
  var ax = a1x + dax * ta;
  var ay = a1y + day * ta;
  var bx = b1x + dbx * tb;
  var by = b1y + dby * tb;
  var dx = ax - bx;
  var dy = ay - by;
  return { ax: ax, ay: ay, bx: bx, by: by, ta: ta, tb: tb, dist: Math.sqrt(dx * dx + dy * dy) };
}

export function stressColor(t, time) {
  t = clamp(t, 0, 1.2);
  if (t >= 0.98) return (Math.sin(time * 30) > 0 ? '#ff2d55' : '#ff8fa0');
  if (t < 0.25) return lerpHex('#3dffa8', '#c4e86a', t / 0.25);
  if (t < 0.5) return lerpHex('#c4e86a', '#ffc14d', (t - 0.25) / 0.25);
  if (t < 0.75) return lerpHex('#ffc14d', '#ff8a3d', (t - 0.5) / 0.25);
  return lerpHex('#ff8a3d', '#ff5c7a', clamp((t - 0.75) / 0.25, 0, 1));
}

function lerpHex(a, b, t) {
  var ca = hex(a);
  var cb = hex(b);
  return (
    'rgb(' +
    Math.round(lerp(ca.r, cb.r, t)) +
    ',' +
    Math.round(lerp(ca.g, cb.g, t)) +
    ',' +
    Math.round(lerp(ca.b, cb.b, t)) +
    ')'
  );
}

function hex(h) {
  h = h.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}
