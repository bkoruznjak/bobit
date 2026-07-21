import { CONFIG } from './config.js';
import {
  createAsteroidManager,
  integrateAsteroids,
  resetAsteroids,
  updateAsteroidSpawning,
} from './asteroids.js';
import { addShake, createCamera, resetCamera, updateCamera } from './camera.js';
import { resolveCollisions } from './collision.js';
import { applyGravity } from './gravity.js';
import {
  createHud,
  setGameOverStats,
  setHudVisible,
  showOverlay,
  updateHud,
} from './hud.js';
import { createInput } from './input.js';
import { createLoop } from './loop.js';
import {
  createParticleSystem,
  emitBreak,
  emitBurst,
  resetParticles,
  updateParticles,
} from './particles.js';
import {
  createPlayer,
  damagePlayer,
  resetPlayer,
  updatePlayer,
} from './player.js';
import { createRenderer, render, setRendererDpr } from './renderer.js';

var STATES = {
  LOADING: 'loading',
  READY: 'ready',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameOver',
};

export function createGame(canvas) {
  var renderer = createRenderer(canvas);
  var input = createInput(canvas);
  var player = createPlayer();
  var asteroids = createAsteroidManager();
  var particles = createParticleSystem();
  var camera = createCamera();
  var hud = createHud({
    overlayReady: 'overlay-ready',
    overlayPause: 'overlay-pause',
    overlayGameOver: 'overlay-gameover',
    hud: 'game-hud',
    score: 'hud-score',
    time: 'hud-time',
    hpFill: 'hud-hp-fill',
    hpText: 'hud-hp-text',
    goScore: 'go-score',
    goTime: 'go-time',
  });

  var state = STATES.LOADING;
  var score = 0;
  var time = 0;
  var width = 0;
  var height = 0;
  var fps = 60;
  var wasPlayingBeforeHide = false;

  var world = {
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    get state() {
      return state;
    },
    get fps() {
      return fps;
    },
    get pointerActive() {
      return input.pointerActive;
    },
    get pointerX() {
      return input.pointerX;
    },
    get pointerY() {
      return input.pointerY;
    },
    player: player,
    asteroids: asteroids,
    particles: particles,
    camera: camera,
    showGravityHint: false,
  };

  function resize() {
    var stage = canvas.parentElement;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cssW = Math.max(1, stage.clientWidth);
    var cssH = Math.max(1, stage.clientHeight);
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas._worldWidth = cssW;
    canvas._worldHeight = cssH;
    setRendererDpr(renderer, dpr);
    width = cssW;
    height = cssH;
  }

  function setState(next) {
    state = next;
    if (next === STATES.READY) {
      showOverlay(hud, 'ready');
      setHudVisible(hud, false);
    } else if (next === STATES.PLAYING) {
      showOverlay(hud, null);
      setHudVisible(hud, true);
      updateHud(hud, score, time, player.hp, player.maxHp, true);
    } else if (next === STATES.PAUSED) {
      showOverlay(hud, 'paused');
      setHudVisible(hud, true);
    } else if (next === STATES.GAME_OVER) {
      setGameOverStats(hud, score, time);
      showOverlay(hud, 'gameOver');
      setHudVisible(hud, false);
    }
    /* HUD visibility changes stage size — refresh canvas bounds */
    resize();
  }

  function startRun() {
    resetAsteroids(asteroids);
    resetParticles(particles);
    resetCamera(camera);
    score = 0;
    time = 0;
    setState(STATES.PLAYING);
    resetPlayer(player, width * 0.5, height * 0.5);
    loop.resetClock();
  }

  function pause() {
    if (state !== STATES.PLAYING) return;
    setState(STATES.PAUSED);
  }

  function resume() {
    if (state !== STATES.PAUSED) return;
    setState(STATES.PLAYING);
    loop.resetClock();
  }

  function togglePause() {
    if (state === STATES.PLAYING) pause();
    else if (state === STATES.PAUSED) resume();
  }

  function endGame() {
    emitBurst(
      particles,
      player.x,
      player.y,
      CONFIG.PARTICLE_BURST_DEATH,
      CONFIG.COLOR_PRIMARY
    );
    setState(STATES.GAME_OVER);
  }

  function update(dt, currentFps) {
    fps = currentFps;

    if (input.consumePause()) {
      if (state === STATES.PLAYING || state === STATES.PAUSED) {
        togglePause();
      }
    }

    if (state !== STATES.PLAYING) {
      updateCamera(camera, dt);
      updateParticles(particles, dt, width, height);
      return;
    }

    time += dt;
    score += CONFIG.SCORE_PER_SECOND * dt;

    updatePlayer(player, input, dt, width, height);
    updateAsteroidSpawning(asteroids, dt, width, height, player, time);
    applyGravity(asteroids, player, dt);
    integrateAsteroids(asteroids, dt, width, height);

    var col = resolveCollisions(player, asteroids);
    if (col.nearMisses > 0) {
      score += col.nearMisses * CONFIG.SCORE_NEAR_MISS;
    }

    for (var b = 0; b < col.breaks.length; b++) {
      var br = col.breaks[b];
      score += br.score;
      emitBreak(particles, br.x, br.y, br.radius, br.color, br.shatter);
    }

    if (col.hit) {
      var damaged = damagePlayer(player, col.damage);
      if (damaged) {
        addShake(camera, CONFIG.SHAKE_STRENGTH);
        for (var i = 0; i < col.impacts.length; i++) {
          var imp = col.impacts[i];
          if (!imp.strong) continue;
          if (imp.kind === 'shatter') continue;
          emitBurst(
            particles,
            imp.x,
            imp.y,
            CONFIG.PARTICLE_BURST_HIT,
            CONFIG.COLOR_DANGER
          );
        }
        if (!player.alive) {
          endGame();
        }
      }
    }

    updateParticles(particles, dt, width, height);
    updateCamera(camera, dt);
    updateHud(hud, score, time, player.hp, player.maxHp, false);
  }

  function draw() {
    render(renderer, world);
  }

  var loop = createLoop({
    update: update,
    render: draw,
    onHidden: function () {
      if (state === STATES.PLAYING) {
        wasPlayingBeforeHide = true;
        pause();
      }
    },
    onVisible: function () {
      wasPlayingBeforeHide = false;
    },
  });

  function bindUi() {
    document.getElementById('btn-play').addEventListener('click', startRun);
    document.getElementById('btn-resume').addEventListener('click', resume);
    document.getElementById('btn-restart-pause').addEventListener('click', startRun);
    document.getElementById('btn-restart-go').addEventListener('click', startRun);
    document.getElementById('btn-pause').addEventListener('click', togglePause);
  }

  function init() {
    bindUi();
    resize();
    window.addEventListener('resize', resize);
    resetPlayer(player, width * 0.5, height * 0.5);
    setState(STATES.READY);
    loop.start();
  }

  return {
    init: init,
    startRun: startRun,
    pause: pause,
    resume: resume,
  };
}
