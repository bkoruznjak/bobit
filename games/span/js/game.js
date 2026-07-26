import { CONFIG } from './config.js';
import {
  buildStats,
  createEditor,
  deleteSelected,
  onDown,
  onMove,
  onUp,
  setTool,
} from './editor.js';
import { createInput } from './input.js';
import { DEFAULT_LEVEL_ID, getGeom, getLevel } from './levels.js';
import { createLoop } from './loop.js';
import { prepareSim, stepWorld } from './physics.js';
import { createRenderer, draw, resizeRenderer, screenToWorld } from './render.js';
import { computeScore, evaluateMedal } from './scoring.js';
import {
  createUi,
  fillFailure,
  fillSuccess,
  onClick,
  setHudMode,
  setSpeedActive,
  setToolActive,
  showOverlay,
  updateBuildUi,
  updateSimUi,
} from './ui.js';
import { createWagon, resetWagon, stepWagon, addCargo, removeCargo } from './wagon.js';
import {
  clearWorld,
  countParts,
  createWorld,
  integrity,
  materialCost,
  popUndo,
  resetIds,
  restore,
  seedAnchors,
  snapshot,
} from './world.js';

var STATE = {
  READY: 'ready',
  BUILDING: 'building',
  SIMULATING: 'simulating',
  PAUSED: 'paused',
  SUCCESS: 'success',
  FAILURE: 'failure',
};

export function createGame(canvas) {
  var level = getLevel(DEFAULT_LEVEL_ID);
  var geom = getGeom(level);
  var world = createWorld();
  var editor = createEditor();
  var wagon = createWagon(level, geom);
  var renderer = createRenderer(canvas);
  var input = createInput(canvas);
  var ui = createUi();

  var state = STATE.READY;
  var simTime = 0;
  var simSpeed = 1;
  var buildSnap = null;
  var originalBeams = 0;
  var fps = 60;
  var pointerDown = false;

  var stats = {
    broken: 0,
    peakStress: 0,
    peakDeflection: 0,
    peakBounce: 0,
  };

  var ctx = {
    level: level,
    geom: geom,
    world: world,
    editor: editor,
    wagon: wagon,
    stats: stats,
    get state() {
      return state;
    },
    get simTime() {
      return simTime;
    },
    get fps() {
      return fps;
    },
  };

  function setState(next) {
    state = next;
    if (next === STATE.READY) {
      showOverlay(ui, 'ready');
      setHudMode(ui, 'hidden');
    } else if (next === STATE.BUILDING) {
      showOverlay(ui, null);
      setHudMode(ui, 'build');
      updateBuildUi(ui, buildStats(ctx));
    } else if (next === STATE.SIMULATING) {
      showOverlay(ui, null);
      setHudMode(ui, 'sim');
    } else if (next === STATE.PAUSED) {
      showOverlay(ui, 'paused');
      setHudMode(ui, 'sim');
    } else if (next === STATE.SUCCESS) {
      showOverlay(ui, 'success');
      setHudMode(ui, 'hidden');
    } else if (next === STATE.FAILURE) {
      showOverlay(ui, 'failure');
      setHudMode(ui, 'hidden');
    }
  }

  function resize() {
    var stage = canvas.parentElement;
    resizeRenderer(
      renderer,
      Math.max(1, stage.clientWidth),
      Math.max(1, stage.clientHeight),
      level.worldWidth,
      level.worldHeight
    );
  }

  function enterBuild() {
    if (buildSnap) restore(world, buildSnap);
    for (var i = 0; i < world.beams.length; i++) {
      world.beams[i].broken = false;
      world.beams[i].stress = 0;
      world.beams[i].hold = 0;
    }
    for (var b = 0; b < world.boxes.length; b++) {
      world.boxes[b].angle = 0;
      world.boxes[b].links = null;
    }
    resetWagon(wagon, level, geom);
    simTime = 0;
    setState(STATE.BUILDING);
  }

  function resetLevel() {
    clearWorld(world);
    resetIds();
    seedAnchors(world, level);
    buildSnap = null;
    resetWagon(wagon, level, geom);
    simTime = 0;
    setTool(editor, 'beam');
    setToolActive('beam');
    setState(STATE.BUILDING);
    updateBuildUi(ui, buildStats(ctx));
  }

  function startSim() {
    buildSnap = snapshot(world);
    prepareSim(world, level);
    originalBeams = world.beams.length;
    stats.broken = 0;
    stats.peakStress = 0;
    stats.peakDeflection = 0;
    stats.peakBounce = 0;
    resetWagon(wagon, level, geom);
    simTime = 0;
    wagon.active = false;
    setState(STATE.SIMULATING);
    loop.setSpeed(simSpeed);
  }

  function onWin() {
    var parts = countParts(world);
    var integ = integrity(world, originalBeams);
    var reportStats = {
      success: true,
      materialCost: materialCostFromSnap(buildSnap),
      crossingTime: simTime,
      integrity: integ,
      peakStress: stats.peakStress,
      peakDeflection: stats.peakDeflection,
      peakBounce: stats.peakBounce,
    };
    var score = computeScore(reportStats, level);
    fillSuccess({
      crossingTime: simTime,
      materialCost: reportStats.materialCost,
      integrity: integ,
      beams: parts.beams,
      boxes: parts.boxes,
      peakStress: stats.peakStress,
      score: score,
      medal: evaluateMedal(reportStats, level),
    });
    setState(STATE.SUCCESS);
  }

  function onLose(reason) {
    fillFailure({
      reason: reason,
      crossingTime: simTime,
      broken: stats.broken,
      peakStress: stats.peakStress,
    });
    setState(STATE.FAILURE);
  }

  function materialCostFromSnap(snap) {
    if (!snap) return materialCost(world);
    var tmp = createWorld();
    restore(tmp, snap);
    return materialCost(tmp);
  }

  function fixed(dt) {
    if (state !== STATE.SIMULATING) return;
    if (!wagon.active && simTime >= CONFIG.START_DELAY) wagon.active = true;
    stepWorld(ctx, dt);
    stepWagon(ctx, dt);
    simTime += dt;

    /* Keep ticking smash debris even after fail overlay would show */
    if (wagon.shattered && state === STATE.SIMULATING) {
      /* wait until smashTimer flips lost */
    }

    if (wagon.won) {
      onWin();
      return;
    }
    if (wagon.lost) {
      onLose(wagon.reason || 'wagon_fell');
      return;
    }
    if (originalBeams > 0 && integrity(world, originalBeams) <= 0 && wagon.y > geom.topY + 20) {
      wagon.lost = true;
      onLose('bridge_collapsed');
    }
  }

  function update(dt, currentFps) {
    fps = currentFps;

    if (state === STATE.BUILDING) {
      var wp = screenToWorld(renderer, input.x, input.y);
      if (input.consumePress()) {
        onDown(ctx, editor, wp.x, wp.y);
        pointerDown = true;
      }
      onMove(ctx, editor, wp.x, wp.y, input.down && pointerDown);
      if (input.consumeRelease()) {
        onUp(ctx, editor, wp.x, wp.y);
        pointerDown = false;
        updateBuildUi(ui, buildStats(ctx));
      }
      if (input.keys.Backspace || input.keys.Delete) {
        if (deleteSelected(ctx, editor)) updateBuildUi(ui, buildStats(ctx));
        input.keys.Backspace = false;
        input.keys.Delete = false;
      }
      updateBuildUi(ui, buildStats(ctx));
    }

    if (state === STATE.SIMULATING) {
      updateSimUi(ui, {
        time: simTime,
        integrity: integrity(world, originalBeams),
        peakStress: stats.peakStress,
      });
    }

    input.endFrame();
  }

  function render() {
    draw(renderer, ctx);
  }

  var loop = createLoop({
    fixed: fixed,
    update: update,
    render: render,
    onHidden: function () {
      if (state === STATE.SIMULATING) setState(STATE.PAUSED);
    },
  });

  function bind() {
    onClick('btn-start-build', function () {
      seedAnchors(world, level);
      setState(STATE.BUILDING);
    });
    onClick('btn-test', function () {
      if (state === STATE.BUILDING) startSim();
    });
    onClick('btn-reset', function () {
      resetLevel();
    });
    onClick('btn-undo', function () {
      if (state === STATE.BUILDING && popUndo(world)) updateBuildUi(ui, buildStats(ctx));
    });
    onClick('btn-clear', function () {
      if (state !== STATE.BUILDING) return;
      clearWorld(world);
      resetIds();
      seedAnchors(world, level);
      buildSnap = null;
      updateBuildUi(ui, buildStats(ctx));
    });
    onClick('btn-delete', function () {
      if (state === STATE.BUILDING && deleteSelected(ctx, editor)) {
        updateBuildUi(ui, buildStats(ctx));
      }
    });
    onClick('btn-cargo-plus', function () {
      if (state !== STATE.BUILDING) return;
      if (addCargo(wagon)) updateBuildUi(ui, buildStats(ctx));
    });
    onClick('btn-cargo-minus', function () {
      if (state !== STATE.BUILDING) return;
      if (removeCargo(wagon)) updateBuildUi(ui, buildStats(ctx));
    });
    onClick('btn-pause', function () {
      if (state === STATE.SIMULATING) setState(STATE.PAUSED);
    });
    onClick('btn-resume', function () {
      if (state === STATE.PAUSED) setState(STATE.SIMULATING);
    });
    onClick('btn-stop', function () {
      if (state === STATE.SIMULATING || state === STATE.PAUSED) enterBuild();
    });
    onClick('btn-retry-build', function () {
      enterBuild();
    });
    onClick('btn-retry-fail', function () {
      enterBuild();
    });
    onClick('btn-retry-success', function () {
      enterBuild();
    });

    var tools = document.querySelectorAll('[data-tool]');
    for (var i = 0; i < tools.length; i++) {
      tools[i].addEventListener('click', function (e) {
        var tool = e.currentTarget.getAttribute('data-tool');
        setTool(editor, tool);
        setToolActive(tool);
      });
    }
    var speeds = document.querySelectorAll('[data-speed]');
    for (var s = 0; s < speeds.length; s++) {
      speeds[s].addEventListener('click', function (e) {
        simSpeed = Number(e.currentTarget.getAttribute('data-speed')) || 1;
        loop.setSpeed(simSpeed);
        setSpeedActive(simSpeed);
      });
    }
    setToolActive('beam');
    setSpeedActive(1);
  }

  function init() {
    resize();
    window.addEventListener('resize', resize);
    bind();
    resetWagon(wagon, level, geom);
    setState(STATE.READY);
    loop.start();
  }

  return { init: init };
}
