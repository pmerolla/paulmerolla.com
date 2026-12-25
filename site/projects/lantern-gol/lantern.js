// Lantern, live. Every cell is computed here with Life's rules (B3/S23)
// at 30 generations per second. lantern.json holds the state at the start
// of each minute, so the watch can be set to any time without simulating hours.
(function () {
  const figure = document.getElementById("simulator");
  const RATE = 30, MINUTE = 60 * RATE, DAY = 720 * MINUTE;
  const stage = figure.querySelector(".stage");
  const canvas = stage.querySelector("canvas");
  const zoomButton = stage.querySelector("button");
  const [now, ...speeds] = figure.querySelectorAll(".moments button");
  const play = figure.querySelector(".transport button");
  const slider = figure.querySelector('.transport input[type="range"]');
  const clock = figure.querySelector(".transport span");
  const context = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let W, H, words, stride, live, next, data;
  let generation = 0;     // since 12:00:00, modulo twelve hours
  let speed = 1, playing = false, synced = true, visible = false;
  let due = 0, before = 0, request = 0;
  let zoom = 1, centerX, centerY;
  let picture, pixels, paint, owner;
  const middle = document.createElement("canvas");

  function numbers(text) {
    const bytes = atob(text), list = [];
    for (let i = 0; i < bytes.length;) {
      let n = 0, shift = 0, byte;
      do { byte = bytes.charCodeAt(i++); n += (byte & 127) * 2 ** shift; shift += 7; } while (byte > 127);
      list.push(n);
    }
    return list;
  }
  function pairs(list) {
    const result = [];
    for (let i = 0, cell = -1; i < list.length; i += 2) result.push([cell += list[i] + 1, list[i + 1]]);
    return result;
  }

  // 32 cells per word, with an empty border on every side.
  function step() {
    const s = stride;
    for (let y = 1; y <= H; y++) {
      for (let i = y * s + 1, end = i + words; i < end; i++) {
        const u = live[i - s], m = live[i], d = live[i + s];
        const ul = u << 1 | live[i - s - 1] >>> 31, ur = u >>> 1 | live[i - s + 1] << 31;
        const ml = m << 1 | live[i - 1] >>> 31, mr = m >>> 1 | live[i + 1] << 31;
        const dl = d << 1 | live[i + s - 1] >>> 31, dr = d >>> 1 | live[i + s + 1] << 31;
        if (!(m | u | d | ul | ur | ml | mr | dl | dr)) { next[i] = 0; continue; }
        const x0 = ul ^ u, s0 = x0 ^ ur, c0 = ul & u | ur & x0;
        const x1 = dl ^ d, s1 = x1 ^ dr, c1 = dl & d | dr & x1;
        const s2 = ml ^ mr, c2 = ml & mr;
        const x3 = s0 ^ s1, odd = x3 ^ s2, c3 = s0 & s1 | s2 & x3;
        const a = c0 ^ c1, b = c2 ^ c3;
        next[i] = (a ^ b) & ~(c0 & c1 | c2 & c3 | a & b) & (odd | m);
      }
      next[y * s + words] &= edge;
    }
    [live, next] = [next, live];
    generation = (generation + 1) % DAY;
  }
  let edge = -1;
  const alive = (x, y) => live[(y + 1) * stride + (x >> 5) + 1] >>> (x & 31) & 1;

  function seek(target) {
    target = (Math.floor(target) % DAY + DAY) % DAY;
    const ahead = (target - generation + DAY) % DAY;
    if (!live || ahead > MINUTE) {
      const minute = Math.floor(target / MINUTE);
      const on = data.histories.map(h => h[minute % h.length] === "1");
      live = live || new Int32Array(stride * (H + 2));
      next = next || new Int32Array(stride * (H + 2));
      live.fill(0);
      for (const [cell, history] of data.cells) {
        if (!on[history]) continue;
        const x = cell % W, y = (cell - x) / W;
        live[(y + 1) * stride + (x >> 5) + 1] |= 1 << (x & 31);
      }
      generation = minute * MINUTE;
    }
    while (generation !== target) step();
  }
  function today() {
    const d = new Date();
    return ((d.getHours() % 12 * 60 + d.getMinutes()) * 60 + d.getSeconds() + d.getMilliseconds() / 1000) * RATE;
  }

  // A lit marker is a ring of four blinkers, in either of their two phases.
  function lit([x, y]) {
    const flat = alive(x - 1, y - 3), tall = alive(x, y - 4);
    if (flat === tall || alive(x, y)) return false;
    return [[0, -1], [1, 0], [0, 1], [-1, 0]].every(([a, b]) =>
      alive(x + 3 * a, y + 3 * b) &&
      alive(x + 3 * a + (flat ? b : a), y + 3 * b + (flat ? a : b)) &&
      alive(x + 3 * a - (flat ? b : a), y + 3 * b - (flat ? a : b)));
  }

  const rgb = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  const DARK = rgb(7, 22, 28), CELL = rgb(122, 160, 171), RIM = rgb(193, 220, 217),
        NUMERAL = rgb(255, 244, 218), GOLD = rgb(255, 185, 70);

  function size() {
    const ratio = Math.min(devicePixelRatio || 1, 3), box = stage.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(box.width * ratio));
    canvas.height = Math.max(1, Math.round(box.height * ratio));
  }
  function view() {
    const scale = Math.min(canvas.width / (W + 8), canvas.height / (H + 8)) * zoom;
    const w = canvas.width / scale, h = canvas.height / scale;
    const clamp = (v, span, total) => span >= total ? total / 2 : Math.min(total - span / 2, Math.max(span / 2, v));
    centerX = clamp(centerX, w, W + 8 / zoom);
    centerY = clamp(centerY, h, H + 8 / zoom);
    return {scale, left: centerX - w / 2, top: centerY - h / 2, w, h};
  }
  function draw() {
    if (!live) return;
    const lamps = data.rings.map(lit);
    for (let y = 0, i = 0; y < H; y++) {
      const row = (y + 1) * stride + 1;
      for (let x = 0; x < W; x++, i++) {
        pixels[i] = live[row + (x >> 5)] >>> (x & 31) & 1
          ? (owner[i] && lamps[owner[i] - 1] ? GOLD : paint[i]) : DARK;
      }
    }
    data.rings.forEach(([x, y], k) => {
      if (!lamps[k]) return;
      for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
        const i = (y + b) * W + x + a;
        if (pixels[i] !== DARK) pixels[i] = GOLD;
      }
    });
    picture.context.putImageData(picture.image, 0, 0);

    // Enlarge by a whole number first so every cell comes out the same size.
    const {scale, left, top, w, h} = view();
    const x0 = Math.max(0, Math.floor(left)), y0 = Math.max(0, Math.floor(top));
    const x1 = Math.min(W, Math.ceil(left + w)), y1 = Math.min(H, Math.ceil(top + h));
    const k = Math.ceil(scale);
    middle.width = (x1 - x0) * k;
    middle.height = (y1 - y0) * k;
    const m = middle.getContext("2d");
    m.imageSmoothingEnabled = false;
    m.drawImage(picture.canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, middle.width, middle.height);
    if (scale > 7) {
      m.fillStyle = "#07161c";
      const line = Math.max(1, Math.round(k / 12));
      for (let x = 0; x < middle.width; x += k) m.fillRect(x, 0, line, middle.height);
      for (let y = 0; y < middle.height; y += k) m.fillRect(0, y, middle.width, line);
    }
    context.fillStyle = "#07161c";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(middle, (x0 - left) * scale, (y0 - top) * scale, (x1 - x0) * scale, (y1 - y0) * scale);
    context.globalCompositeOperation = "lighter";
    data.rings.forEach(([x, y], n) => {
      if (!lamps[n]) return;
      const cx = (x + 0.5 - left) * scale, cy = (y + 0.5 - top) * scale, r = 13 * scale;
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, r);
      glow.addColorStop(0, "rgba(255,160,40,.34)");
      glow.addColorStop(1, "rgba(255,160,40,0)");
      context.fillStyle = glow;
      context.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    });
    context.globalCompositeOperation = "source-over";
  }

  function label() {
    const seconds = Math.floor(generation / RATE), two = n => String(n).padStart(2, "0");
    const minute = Math.floor(seconds / 60);
    const text = (Math.floor(minute / 60) || 12) + ":" + two(minute % 60) + ":" + two(seconds % 60);
    if (clock.textContent !== text) clock.textContent = text;
    if (+slider.value !== minute) slider.value = minute;
    slider.setAttribute("aria-valuetext", text);
  }
  function buttons() {
    play.textContent = playing ? "Pause" : "Play";
    play.setAttribute("aria-label", play.textContent + " the simulation");
    now.setAttribute("aria-pressed", String(synced));
    for (const b of speeds) b.setAttribute("aria-pressed", String(+b.value === speed));
  }
  function show() { draw(); label(); }

  function frame(time) {
    request = 0;
    if (!playing || !visible) return;
    const start = generation;
    if (synced) {
      seek(today());
    } else {
      due = Math.min(due + (time - before) / 1000 * RATE * speed, RATE * speed / 4);
      const limit = performance.now() + 24;
      while (due >= 1) {
        step();
        due--;
        if (performance.now() > limit) due = 0;
      }
    }
    before = time;
    if (generation !== start) show();
    request = requestAnimationFrame(frame);
  }
  function wake() {
    if (request || !playing || !visible || !live) return;
    before = performance.now();
    due = 0;
    request = requestAnimationFrame(frame);
  }

  function setZoom(value, x, y) {
    zoom = value;
    centerX = x;
    centerY = y;
    stage.classList.toggle("zoomed", zoom > 1);
    zoomButton.textContent = zoom > 1 ? "Zoom out" : "Zoom in";
    draw();
  }
  // Click to zoom, then drag to look around. Arrow keys also move the view.
  let drag = null;
  canvas.addEventListener("pointerdown", event => {
    if (event.button) return;
    drag = {x: event.clientX, y: event.clientY, cx: centerX, cy: centerY, moved: false};
    if (zoom > 1) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (zoom === 1 || !drag.moved) return;
    const cells = canvas.width / canvas.clientWidth / view().scale;
    centerX = drag.cx - dx * cells;
    centerY = drag.cy - dy * cells;
    draw();
  });
  canvas.addEventListener("pointercancel", () => { drag = null; });
  canvas.addEventListener("pointerup", event => {
    const tap = drag && !drag.moved;
    drag = null;
    if (!tap) return;
    if (zoom > 1) return setZoom(1, W / 2, H / 2);
    const box = canvas.getBoundingClientRect(), v = view();
    setZoom(5, v.left + (event.clientX - box.left) / box.width * v.w,
               v.top + (event.clientY - box.top) / box.height * v.h);
  });
  canvas.addEventListener("keydown", event => {
    const move = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!move || zoom === 1) return;
    event.preventDefault();
    centerX += move[0] * 12;
    centerY += move[1] * 12;
    draw();
  });
  // Start on the hour dial, where the collisions are easiest to follow.
  zoomButton.addEventListener("click", () => zoom > 1 ? setZoom(1, W / 2, H / 2) : setZoom(3.5, 232, 160));

  play.addEventListener("click", () => {
    playing = !playing;
    if (!playing) synced = false;
    buttons();
    wake();
  });
  now.addEventListener("click", () => {
    speed = 1;
    synced = playing = true;
    seek(today());
    show();
    buttons();
    wake();
  });
  for (const button of speeds) button.addEventListener("click", () => {
    speed = +button.value;
    synced = false;
    playing = true;
    due = 0;
    buttons();
    wake();
  });
  // Land 15 seconds into the minute, after the old rings have cleared.
  slider.addEventListener("input", () => {
    synced = false;
    due = 0;
    seek(+slider.value * MINUTE + 15 * RATE);
    show();
    buttons();
  });

  async function load() {
    const response = await fetch("lantern.json");
    if (!response.ok) throw new Error(response.status);
    data = await response.json();
    W = data.width;
    H = data.height;
    words = Math.ceil(W / 32);
    stride = words + 2;
    edge = W % 32 ? (1 << W % 32) - 1 : -1;
    data.cells = pairs(numbers(data.cells));
    centerX = W / 2;
    centerY = H / 2;
    paint = new Uint32Array(W * H).fill(CELL);
    owner = new Uint8Array(W * H);
    for (const [cell, ring] of pairs(numbers(data.numerals))) { paint[cell] = NUMERAL; owner[cell] = ring; }
    let cell = -1;
    for (const gap of numbers(data.rim)) paint[cell += gap + 1] = RIM;
    picture = {canvas: document.createElement("canvas")};
    picture.canvas.width = W;
    picture.canvas.height = H;
    picture.context = picture.canvas.getContext("2d");
    picture.image = picture.context.createImageData(W, H);
    pixels = new Uint32Array(picture.image.data.buffer);
    size();
    seek(today());
    playing = !reduced.matches;
    synced = playing;
    show();
    buttons();
    new ResizeObserver(() => { size(); draw(); }).observe(stage);
    wake();
  }

  figure.hidden = false;
  let started = false;
  new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible && !started) {
      started = true;
      load().catch(() => { figure.querySelector(".instrument").hidden = true; });
    }
    wake();
  }, {rootMargin: "200px"}).observe(figure);
})();
