import { formatTime } from './math.js';

export function createUi() {
  return {
    overlayReady: $('overlay-ready'),
    overlaySuccess: $('overlay-success'),
    overlayFailure: $('overlay-failure'),
    overlayPaused: $('overlay-paused'),
    hud: $('game-hud'),
    hudBuild: $('hud-build'),
    hudSim: $('hud-sim'),
    statCost: $('stat-cost'),
    statBeams: $('stat-beams'),
    statBoxes: $('stat-boxes'),
    statCargo: $('stat-cargo'),
    statTime: $('stat-time'),
    statIntegrity: $('stat-integrity'),
    statPeak: $('stat-peak-stress'),
    integrityFill: $('integrity-fill'),
  };
}

function $(id) {
  return document.getElementById(id);
}

export function showOverlay(ui, name) {
  var map = {
    ready: ui.overlayReady,
    success: ui.overlaySuccess,
    failure: ui.overlayFailure,
    paused: ui.overlayPaused,
  };
  for (var k in map) {
    if (!map[k]) continue;
    map[k].classList.toggle('is-visible', k === name);
  }
}

export function setHudMode(ui, mode) {
  if (ui.hud) ui.hud.classList.toggle('is-hidden', mode === 'hidden');
  if (ui.hudBuild) ui.hudBuild.classList.toggle('is-hidden', mode !== 'build');
  if (ui.hudSim) ui.hudSim.classList.toggle('is-hidden', mode !== 'sim');
}

export function updateBuildUi(ui, stats) {
  if (ui.statCost) ui.statCost.textContent = String(stats.cost);
  if (ui.statBeams) ui.statBeams.textContent = String(stats.beams);
  if (ui.statBoxes) ui.statBoxes.textContent = String(stats.boxes);
  if (ui.statCargo) ui.statCargo.textContent = String(stats.cargo || 0);
}

export function updateSimUi(ui, data) {
  if (ui.statTime) ui.statTime.textContent = formatTime(data.time);
  if (ui.statIntegrity) ui.statIntegrity.textContent = Math.round(data.integrity * 100) + '%';
  if (ui.statPeak) ui.statPeak.textContent = (data.peakStress * 100).toFixed(0) + '%';
  if (ui.integrityFill) ui.integrityFill.style.width = Math.round(data.integrity * 100) + '%';
}

export function fillSuccess(report) {
  setText('suc-medal', medalLabel(report.medal));
  setText('suc-rating', report.score.rating);
  setText('suc-time', formatTime(report.crossingTime));
  setText('suc-cost', String(report.materialCost));
  setText('suc-integrity', Math.round(report.integrity * 100) + '%');
  setText('suc-beams', String(report.beams));
  setText('suc-boxes', String(report.boxes));
  setText('suc-peak', (report.peakStress * 100).toFixed(0) + '%');
  setText('suc-material', String(report.score.material));
  setText('suc-speed', String(report.score.speed));
  setText('suc-stability', String(report.score.stability));
  setText('suc-integrity-score', String(report.score.integrity));
  setText('suc-total', String(report.score.total));
}

export function fillFailure(report) {
  setText('fail-reason', reasonText(report.reason));
  setText('fail-time', formatTime(report.crossingTime));
  setText('fail-broken', String(report.broken));
  setText('fail-peak', (report.peakStress * 100).toFixed(0) + '%');
}

function setText(id, text) {
  var el = $(id);
  if (el) el.textContent = text;
}

function medalLabel(m) {
  if (m === 'perfect') return '✦ Perfect';
  if (m === 'gold') return '● Gold';
  if (m === 'silver') return '● Silver';
  if (m === 'bronze') return '● Bronze';
  return 'Completed';
}

function reasonText(r) {
  if (r === 'wagon_fell') return 'Chariot fell into the gap';
  if (r === 'wagon_stuck') return 'Chariot became stuck';
  if (r === 'chariot_broke') return 'Chariot smashed from the fall';
  if (r === 'bridge_collapsed') return 'Bridge collapsed';
  return 'Crossing failed';
}

export function setToolActive(tool) {
  var buttons = document.querySelectorAll('[data-tool]');
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].classList.toggle('is-active', buttons[i].getAttribute('data-tool') === tool);
  }
}

export function setSpeedActive(speed) {
  var buttons = document.querySelectorAll('[data-speed]');
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].classList.toggle(
      'is-active',
      Number(buttons[i].getAttribute('data-speed')) === speed
    );
  }
}

export function onClick(id, fn) {
  var el = $(id);
  if (el) el.addEventListener('click', fn);
}
