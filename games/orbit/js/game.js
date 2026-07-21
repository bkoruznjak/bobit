import { CONFIG } from './config.js';
import {
  breakAsteroid,
  createAsteroidManager,
  integrateAsteroids,
  refreshActiveList,
  resetAsteroids,
  updateAsteroidSpawning,
} from './asteroids.js';
import { addShake, createCamera, resetCamera, updateCamera } from './camera.js';
import { resolveCollisions } from './collision.js';
import {
  createCometManager,
  resetComets,
  resolveCometCollisions,
  updateComets,
} from './comets.js';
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
import {
  createSatelliteManager,
  resetSatellites,
  resolveSatelliteCollisions,
  updateSatellites,
} from './satellites.js';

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
  var satellites = createSatelliteManager();
  var comets = createCometManager();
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
    satellites: satellites,
    comets: comets,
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
    resetSatellites(satellites);
    resetComets(comets);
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
    updateSatellites(satellites, dt, player);
    updateComets(comets, dt, width, height, player, particles);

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

    var satCol = resolveSatelliteCollisions(satellites, asteroids);
    for (var si = 0; si < satCol.explosions.length; si++) {
      var ex = satCol.explosions[si];
      emitBurst(
        particles,
        ex.x,
        ex.y,
        CONFIG.PARTICLE_BURST_SATELLITE,
        CONFIG.COLOR_SATELLITE
      );
      emitBurst(particles, ex.x, ex.y, 8, CONFIG.COLOR_WARNING);
    }
    for (var ai = 0; ai < satCol.asteroidHits.length; ai++) {
      var hitAst = satCol.asteroidHits[ai];
      if (!hitAst.active) continue;
      var info = breakAsteroid(asteroids, hitAst, 0, 0, true);
      if (info) {
        emitBreak(particles, info.x, info.y, info.radius, info.color, true);
        score += info.score;
      }
    }
    if (satCol.asteroidHits.length) {
      refreshActiveList(asteroids);
    }

    var cometCol = resolveCometCollisions(comets, player, asteroids, satellites);
    for (var cb = 0; cb < cometCol.breaks.length; cb++) {
      var cbr = cometCol.breaks[cb];
      score += cbr.score;
      emitBreak(particles, cbr.x, cbr.y, cbr.radius, cbr.color, cbr.shatter);
    }
    for (var cse = 0; cse < cometCol.satelliteExplosions.length; cse++) {
      var sex = cometCol.satelliteExplosions[cse];
      emitBurst(
        particles,
        sex.x,
        sex.y,
        CONFIG.PARTICLE_BURST_SATELLITE,
        CONFIG.COLOR_SATELLITE
      );
    }
    for (var ce = 0; ce < cometCol.cometExplosions.length; ce++) {
      var cex = cometCol.cometExplosions[ce];
      emitBurst(particles, cex.x, cex.y, 20, CONFIG.FLAME_COLORS[2]);
      emitBurst(particles, cex.x, cex.y, 12, CONFIG.FLAME_COLORS[0]);
    }
    if (cometCol.playerHit) {
      var cometDmg = damagePlayer(player, cometCol.damage);
      if (cometDmg) {
        addShake(camera, CONFIG.SHAKE_STRENGTH * 1.2);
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
