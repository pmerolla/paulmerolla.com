// The original film and the live reaction can both be stepped with the arrow keys.
function transport(figure, label) {
  const bar = figure.querySelector(".transport");
  const button = bar.querySelector("button");
  const slider = bar.querySelector('input[type="range"]');
  bar.hidden = false;
  function update(playing, frame, description) {
    slider.value = frame;
    slider.setAttribute("aria-valuetext", description);
    const action = playing ? "Pause" : frame >= +slider.max ? "Replay" : "Play";
    button.textContent = action;
    button.setAttribute("aria-label", action + " " + label);
  }
  return {button, slider, update};
}

function hourChange(figure) {
  const [normal, missed] = figure.querySelectorAll("video");
  if (!normal.canPlayType("video/mp4")) return;
  const pulse = figure.querySelector('input[type="checkbox"]');
  const caption = figure.querySelector("figcaption");
  const withPulse = caption.textContent + " Try switching off the pulse.";
  const withoutPulse = "Five cells are missing at the start. With no pulse to reset its latch, 11 stays lit. Switch the pulse back on to compare the same instant.";
  let video = normal;
  pulse.checked = true;
  caption.textContent = withPulse;
  const {button, slider, update} = transport(figure, "the hour change");
  const fps = 60;
  function sync() {
    const frame = Math.min(+slider.max, Math.round(video.currentTime * fps));
    update(!video.paused && !video.ended, frame, video.currentTime.toFixed(1) + " seconds");
  }
  function play(clip) {
    clip.play().catch(error => {
      if (error.name !== "AbortError") clip.controls = true;
    });
  }
  function toggle() {
    if (!video.paused) {
      video.pause();
    } else {
      if (video.ended || +slider.value === +slider.max) video.currentTime = 0;
      play(video);
    }
    sync();
  }
  function seek(time) {
    video.currentTime = time;
    if (video.readyState === 0) video.preload = "auto";
  }
  button.addEventListener("click", toggle);
  slider.addEventListener("input", () => {
    video.pause();
    seek(+slider.value / fps);
  });
  pulse.addEventListener("change", () => {
    const playing = !video.paused;
    const time = Math.min(video.currentTime, +slider.max / fps);
    video.pause();
    video.hidden = true;
    video = pulse.checked ? normal : missed;
    video.hidden = false;
    caption.textContent = pulse.checked ? withPulse : withoutPulse;
    if (time || video.currentTime) seek(time);
    if (playing) play(video);
    sync();
  });
  for (const clip of [normal, missed]) {
    clip.controls = false;
    clip.addEventListener("click", () => { if (!clip.controls) toggle(); });
    for (const event of ["timeupdate", "pause", "play", "ended", "seeked"]) {
      clip.addEventListener(event, sync);
    }
  }
  sync();
}

// Each shortcut is a frame from the same phase of a different 36-second pass.
function innerDial(figure) {
  const video = figure.querySelector("video");
  if (!video.canPlayType("video/mp4")) return;
  const stops = figure.querySelector(".moments");
  const clock = figure.querySelector(".transport span");
  const {button, slider, update} = transport(figure, "the inner dial video");
  const fps = 60;
  const duration = (+slider.max + 1) / fps;
  const stamp = seconds => "0:" + String(Math.floor(seconds)).padStart(2, "0");

  function sync() {
    const playing = !video.paused && !video.ended;
    const frame = Math.min(+slider.max, Math.round(video.currentTime * fps));
    const time = video.ended ? duration : video.currentTime;
    clock.textContent = stamp(time) + " / " + stamp(duration);
    update(playing, frame, time.toFixed(1) + " seconds of " + duration);
    for (const stop of stops.children) {
      stop.setAttribute("aria-pressed", String(!playing && frame === +stop.value));
    }
  }
  function seek(frame) {
    video.pause();
    video.currentTime = frame / fps;
    if (video.readyState === 0) video.preload = "auto";
    sync();
  }
  function toggle() {
    if (!video.paused) video.pause();
    else {
      if (video.ended || +slider.value === +slider.max) video.currentTime = 0;
      video.play().catch(error => {
        if (error.name !== "AbortError") video.controls = true;
      });
    }
    sync();
  }
  video.controls = false;
  stops.hidden = false;
  for (const stop of stops.children) stop.addEventListener("click", () => seek(+stop.value));
  button.addEventListener("click", toggle);
  video.addEventListener("click", () => { if (!video.controls) toggle(); });
  slider.addEventListener("input", () => seek(+slider.value));
  for (const event of ["timeupdate", "pause", "play", "ended", "seeked"]) {
    video.addEventListener(event, sync);
  }
  sync();
}

// A small patch of B3/S23, with (0, 0) at the center of the 12 o'clock marker.
// Coordinates are from Lantern, 56 generations before each hour.
function collision(figure) {
  const row = [[-12,-13], [-11,-12], [-13,-11], [-12,-11], [-11,-11]];
  const column = [[12,-17], [11,-16], [11,-15], [12,-15], [13,-15]];
  const erase = [[18,14], [19,14], [18,15], [20,15], [18,16]];
  const light = [-1, 0, 1].flatMap(i => [[i,-3], [i,3], [-3,i], [3,i]]);
  const seeds = {3: row, 4: column, 12: [...row, ...column], 13: [...light, ...erase]};
  const descriptions = {
    3: "At 3 am the first glider passes above 12. With nothing to collide with, it keeps going.",
    4: "At 4 am the other glider crosses the same spot. The 12 stays dark.",
    12: "Try 3 am and 4 am, then replay noon. The collision leaves a ring that lasts until a third glider clears it at 1 pm.",
    13: "At 1 pm a third glider arrives from below and breaks up the ring."
  };
  // This reaction stays within 24 cells of the origin in either direction.
  const index = ([x, y]) => (y + 32) * 64 + x + 32;
  function step(live) {
    const counts = new Map();
    for (const cell of live) {
      for (const d of [-65, -64, -63, -1, 1, 63, 64, 65]) {
        counts.set(cell + d, (counts.get(cell + d) || 0) + 1);
      }
    }
    const next = new Set();
    for (const [cell, n] of counts) {
      if (n === 3 || (n === 2 && live.has(cell))) next.add(cell);
    }
    return next;
  }

  const diagram = figure.querySelector(".crossing");
  const signal = diagram.querySelector(".signal");
  const lamp = diagram.querySelector(".lamp");
  const choices = figure.querySelector(".moments");
  const {button, slider, update} = transport(figure, "the glider reaction");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frames, hour, frame, timer;
  function draw(n) {
    frame = n;
    let gliders = "", ring = "";
    for (const cell of frames[n]) {
      const x = cell % 64 - 32, y = Math.floor(cell / 64) - 32;
      const square = "M" + x + " " + y + "h.94v.94h-.94z";
      if ((hour === 12 && n >= 56) || (hour === 13 && Math.max(Math.abs(x), Math.abs(y)) <= 4)) {
        ring += square;
      } else {
        gliders += square;
      }
    }
    signal.setAttribute("d", gliders);
    lamp.setAttribute("d", ring);
    update(!!timer, frame, "Step " + frame + " of " + (frames.length - 1));
  }
  function pause() {
    clearTimeout(timer);
    timer = null;
  }
  function play(n) {
    pause();
    if (n < frames.length - 1) {
      // Show the two phases of the new light slowly. Sample its steady
      // phase every other step while the eraser approaches.
      const hold = hour === 12 && n >= 56;
      const stride = hour === 13 && n < 44 && n % 2 === 0 ? 2 : 1;
      timer = setTimeout(() => play(n + stride), hold ? 430 : 42 * stride);
    }
    draw(n);
  }
  function select(value, start) {
    pause();
    hour = value;
    frames = [new Set(seeds[hour].map(index))];
    const last = hour === 12 ? 60 : 112;
    while (frames.length <= last) frames.push(step(frames[frames.length - 1]));
    slider.max = last;
    diagram.dataset.hour = hour;
    for (const choice of choices.children) {
      choice.setAttribute("aria-pressed", +choice.value === hour);
    }
    figure.querySelector("figcaption").textContent = descriptions[hour];
    if (start && !reduced.matches) play(0);
    else draw(start ? 0 : last);
  }
  for (const choice of choices.children) {
    choice.addEventListener("click", () => select(+choice.value, true));
  }
  button.addEventListener("click", () => {
    if (timer) {
      pause();
      draw(frame);
    } else {
      play(frame === frames.length - 1 ? 0 : frame);
    }
  });
  slider.addEventListener("input", () => {
    pause();
    draw(+slider.value);
  });
  choices.hidden = false;
  select(12, false);
}

// Choose once so turning the phone never interrupts playback. The wide
// film, poster and captions also work without JavaScript.
function chooseFilm(figure) {
  if (!matchMedia("(max-width: 540px) and (orientation: portrait)").matches) return;
  const video = figure.querySelector("video");
  const track = video.querySelector("track");
  video.classList.add("vertical-film");
  video.width = 1080;
  video.height = 1920;
  video.poster = video.dataset.portraitPoster;
  video.src = video.dataset.portraitSrc;
  track.src = track.dataset.portrait;
  for (const link of figure.querySelectorAll("a")) link.href = video.src;
}

// The native controls would cover the bottom of the watch, so click to play.
function clip(box) {
  const video = box.querySelector("video");
  const button = box.querySelector("button");
  if (!video.canPlayType("video/mp4")) return;
  video.controls = false;
  button.hidden = false;
  function toggle() {
    if (video.controls) return;
    if (!video.paused) return video.pause();
    video.play().catch(error => {
      if (error.name === "AbortError") return;
      video.controls = true;
      button.hidden = true;
    });
  }
  function sync() {
    box.classList.toggle("playing", !video.paused);
    button.setAttribute("aria-label", (video.paused ? "Play" : "Pause") + " the e-ink video");
  }
  video.addEventListener("click", toggle);
  button.addEventListener("click", toggle);
  video.addEventListener("play", sync);
  video.addEventListener("pause", sync);
}

clip(document.querySelector(".clip"));
chooseFilm(document.getElementById("film"));
hourChange(document.getElementById("hours"));
innerDial(document.getElementById("first-watch"));
collision(document.getElementById("collision"));

// Open the original design when a link points to it.
function openOriginal() {
  if (location.hash !== "#original-design") return;
  const section = document.getElementById("original-design");
  section.open = true;
  section.scrollIntoView();
}
for (const link of document.querySelectorAll('a[href="#original-design"]')) {
  link.addEventListener("click", () => { document.getElementById("original-design").open = true; });
}
addEventListener("hashchange", openOriginal);
openOriginal();
