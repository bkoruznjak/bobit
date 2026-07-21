import { formatTime } from './math.js';

export function createHud(ids) {
  return {
    els: {
      overlayReady: document.getElementById(ids.overlayReady),
      overlayPause: document.getElementById(ids.overlayPause),
      overlayGameOver: document.getElementById(ids.overlayGameOver),
      hud: document.getElementById(ids.hud),
      score: document.getElementById(ids.score),
      time: document.getElementById(ids.time),
      hpFill: document.getElementById(ids.hpFill),
      hpText: document.getElementById(ids.hpText),
      goScore: document.getElementById(ids.goScore),
      goTime: document.getElementById(ids.goTime),
    },
    lastScore: -1,
    lastTime: -1,
    lastHp: -1,
  };
}

export function showOverlay(hud, which) {
  var els = hud.els;
  els.overlayReady.classList.toggle('is-visible', which === 'ready');
  els.overlayPause.classList.toggle('is-visible', which === 'paused');
  els.overlayGameOver.classList.toggle('is-visible', which === 'gameOver');
}

export function setHudVisible(hud, visible) {
  hud.els.hud.classList.toggle('is-hidden', !visible);
}

export function updateHud(hud, score, time, hp, maxHp, force) {
  if (force || score !== hud.lastScore) {
    hud.els.score.textContent = String(score | 0);
    hud.lastScore = score;
  }
  var tFloor = time | 0;
  if (force || tFloor !== hud.lastTime) {
    hud.els.time.textContent = formatTime(time);
    hud.lastTime = tFloor;
  }
  var hpCeil = Math.ceil(hp);
  if (force || hpCeil !== hud.lastHp) {
    var pct = maxHp > 0 ? (hp / maxHp) * 100 : 0;
    hud.els.hpFill.style.width = pct + '%';
    hud.els.hpText.textContent = hpCeil + ' / ' + maxHp;
    hud.lastHp = hpCeil;
  }
}

export function setGameOverStats(hud, score, time) {
  hud.els.goScore.textContent = String(score | 0);
  hud.els.goTime.textContent = formatTime(time);
}
