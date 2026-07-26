export function createInput(canvas) {
  var x = 0;
  var y = 0;
  var down = false;
  var pressed = false;
  var released = false;
  var keys = Object.create(null);

  function set(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    x = clientX - rect.left;
    y = clientY - rect.top;
  }

  canvas.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    set(e.clientX, e.clientY);
    down = true;
    pressed = true;
  });
  window.addEventListener('mousemove', function (e) {
    set(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', function (e) {
    if (e.button !== 0) return;
    set(e.clientX, e.clientY);
    if (down) released = true;
    down = false;
  });

  canvas.addEventListener(
    'touchstart',
    function (e) {
      e.preventDefault();
      var t = e.touches[0];
      set(t.clientX, t.clientY);
      down = true;
      pressed = true;
    },
    { passive: false }
  );
  canvas.addEventListener(
    'touchmove',
    function (e) {
      e.preventDefault();
      var t = e.touches[0];
      set(t.clientX, t.clientY);
    },
    { passive: false }
  );
  function endTouch(e) {
    if (e.changedTouches && e.changedTouches[0]) {
      set(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }
    if (down) released = true;
    down = false;
  }
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.code === 'Backspace' || e.code === 'Delete') e.preventDefault();
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  return {
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    get down() {
      return down;
    },
    keys: keys,
    consumePress: function () {
      if (!pressed) return false;
      pressed = false;
      return true;
    },
    consumeRelease: function () {
      if (!released) return false;
      released = false;
      return true;
    },
    endFrame: function () {
      pressed = false;
      released = false;
    },
  };
}
