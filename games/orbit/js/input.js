/**
 * Pointer / touch / keyboard input.
 * Coordinates are always in CSS pixels (same space as the simulation).
 */
export function createInput(canvas) {
  var keys = Object.create(null);
  var pointerX = 0;
  var pointerY = 0;
  var pointerActive = false;
  var pausePressed = false;
  var pauseLatch = false;

  function setPointer(clientX, clientY, active) {
    var rect = canvas.getBoundingClientRect();
    /* CSS pixels — same coordinate space as the simulation */
    pointerX = clientX - rect.left;
    pointerY = clientY - rect.top;
    pointerActive = active;
  }

  function onKeyDown(e) {
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'Space') {
      if (!pauseLatch) {
        pausePressed = true;
        pauseLatch = true;
      }
      e.preventDefault();
    }
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    keys[e.code] = false;
    if (e.code === 'Escape' || e.code === 'Space') {
      pauseLatch = false;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  canvas.addEventListener('mousedown', function (e) {
    if (e.button === 0) setPointer(e.clientX, e.clientY, true);
  });
  canvas.addEventListener('mousemove', function (e) {
    setPointer(e.clientX, e.clientY, pointerActive);
  });
  window.addEventListener('mouseup', function () {
    pointerActive = false;
  });

  canvas.addEventListener(
    'touchstart',
    function (e) {
      e.preventDefault();
      var t = e.touches[0];
      setPointer(t.clientX, t.clientY, true);
    },
    { passive: false }
  );
  canvas.addEventListener(
    'touchmove',
    function (e) {
      e.preventDefault();
      var t = e.touches[0];
      setPointer(t.clientX, t.clientY, true);
    },
    { passive: false }
  );
  canvas.addEventListener('touchend', function () {
    pointerActive = false;
  });
  canvas.addEventListener('touchcancel', function () {
    pointerActive = false;
  });

  function moveVector() {
    var x = 0;
    var y = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (x !== 0 || y !== 0) {
      var len = Math.sqrt(x * x + y * y);
      return { x: x / len, y: y / len };
    }
    return { x: 0, y: 0 };
  }

  function consumePause() {
    if (!pausePressed) return false;
    pausePressed = false;
    return true;
  }

  return {
    moveVector: moveVector,
    get pointerX() {
      return pointerX;
    },
    get pointerY() {
      return pointerY;
    },
    get pointerActive() {
      return pointerActive;
    },
    consumePause: consumePause,
  };
}
