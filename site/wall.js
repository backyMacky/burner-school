/* The wall on the front page: lesson 1, painted with a mouse, a finger or a pen.
   No library. The outline and the letter map are pictures made by scripts/burner_school_assets.py. */
(function () {
  "use strict";
  var wall = document.getElementById("wall");
  if (!wall || !wall.getContext) { return; }
  var WIDE = 1400, HIGH = 594, TOP = 14, MAP_W = 280, MAP_H = 113;
  var CANS = [["Dry Chili", "#f95c45"], ["Loud Yellow", "#ffd21a"], ["Street Spruce", "#37a192"], ["Faded Navy", "#4f74ce"],
    ["Morning Peony", "#e75097"], ["Soft Violet", "#8f4bb5"], ["Warm Bottle", "#7cc03b"], ["Night Shift", "#0c0c0f"]];
  var CAPS = { skinny: 20, soft: 38, fat: 62 };
  var byId = function (id) { return document.getElementById(id); };
  var say = byId("wall-say"), undo = byId("wall-undo"), clean = byId("wall-clean"), show = byId("wall-show"), done = byId("wall-done"), meter = byId("wall-meter"), save = byId("wall-save");
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function sheet(width, height) {
    var c = document.createElement("canvas");
    c.width = width; c.height = height;
    return c;
  }
  wall.width = WIDE; wall.height = HIGH;
  var view = wall.getContext("2d"), paintSheet = sheet(WIDE, HIGH), paint = paintSheet.getContext("2d"), bricks = sheet(WIDE, HIGH), joints = sheet(WIDE, HIGH);
  var colour = CANS[0][1], cap = CAPS.soft, history = [], drips = [], last = null, still = 0, spraying = false, auto = null, whole = false, touched = false, celebrated = false, dirty = true, letters = null, total = 0;
  var tips = {};

  /* ---- the bricks ---- */
  (function () {
    var b = bricks.getContext("2d"), j = joints.getContext("2d"), seed = 7;
    function chance() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    b.fillStyle = "#fffaf0"; b.fillRect(0, 0, WIDE, HIGH);
    j.strokeStyle = "#17181c"; j.lineWidth = 3; j.lineCap = "round";
    for (var y = 0, row = 0; y < HIGH; y += 46, row++) {
      for (var x = row % 2 ? -52 : 0; x < WIDE; x += 104) {
        if (chance() > 0.82) { b.fillStyle = "rgba(255,196,61," + (0.1 + chance() * 0.16) + ")"; b.fillRect(x, y, 104, 46); }
        j.globalAlpha = 0.3;
        if (chance() > 0.12) { j.beginPath(); j.moveTo(x + 6 + chance() * 14, y); j.lineTo(x + 98 - chance() * 16, y + chance() * 2); j.stroke(); }
        if (chance() > 0.18) { j.beginPath(); j.moveTo(x, y + 6 + chance() * 6); j.lineTo(x + chance() * 2, y + 40 - chance() * 6); j.stroke(); }
      }
    }
    b.drawImage(joints, 0, 0);
  })();

  /* ---- paint ---- */
  function tip(hex, size) {
    var name = hex + size;
    if (!tips[name]) {
      var c = tips[name] = sheet(size * 2, size * 2), g = c.getContext("2d"), fade = g.createRadialGradient(size, size, 0, size, size, size);
      fade.addColorStop(0, hex + "e6"); fade.addColorStop(0.55, hex + "8c"); fade.addColorStop(1, hex + "00");
      g.fillStyle = fade; g.fillRect(0, 0, size * 2, size * 2);
    }
    return tips[name];
  }
  function dab(x, y, hex, size) {
    paint.globalAlpha = 0.55;
    paint.drawImage(tip(hex, size), x - size, y - size);
    paint.fillStyle = hex;
    for (var i = 0; i < 7; i++) {
      var turn = Math.random() * 6.283, far = size * (0.55 + Math.random() * 0.75), dot = 0.8 + Math.random() * 1.9;
      paint.globalAlpha = 0.25 + Math.random() * 0.5;
      paint.beginPath(); paint.arc(x + Math.cos(turn) * far, y + Math.sin(turn) * far, dot, 0, 6.283); paint.fill();
    }
    paint.globalAlpha = 1;
    dirty = true;
  }
  function line(from, to, hex, size) {
    var length = Math.hypot(to.x - from.x, to.y - from.y), steps = Math.max(1, Math.ceil(length / (size * 0.28)));
    for (var i = 1; i <= steps; i++) { dab(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps, hex, size); }
  }
  function run(x, y, hex, size) {
    if (drips.length < 24) { drips.push({ x: x + (Math.random() - 0.5) * size, y: y + size * 0.3, end: y + size + 40 + Math.random() * 120, wide: 3 + Math.random() * 5, hex: hex }); }
  }
  function remember() {
    var copy = sheet(WIDE, HIGH);
    copy.getContext("2d").drawImage(paintSheet, 0, 0);
    history.push(copy);
    if (history.length > 8) { history.shift(); }
    undo.disabled = false;
  }

  /* ---- how much of START is filled in ---- */
  var small = sheet(MAP_W, MAP_H), smallView = small.getContext("2d", { willReadFrequently: true });
  function filled() {
    if (!letters) { return 0; }
    smallView.clearRect(0, 0, MAP_W, MAP_H);
    smallView.drawImage(paintSheet, 0, TOP, WIDE, 566, 0, 0, MAP_W, MAP_H);
    var data = smallView.getImageData(0, 0, MAP_W, MAP_H).data, hits = 0;
    for (var i = 0; i < letters.length; i++) { if (letters[i] && data[i * 4 + 3] > 110) { hits++; } }
    return hits / total;
  }
  function report() {
    var part = Math.min(100, Math.round(filled() / 0.9 * 100));
    meter.value = part;
    if (part >= 85) {
      say.textContent = "START, filled in. That was lesson 1.";
      done.hidden = false;
      if (!celebrated) { celebrated = true; if (window.BurnerEffects) { window.BurnerEffects.party(wall); } }
    } else if (part >= 3) {
      done.hidden = true;
      say.textContent = part + "% filled in." + (part > 55 ? " Nearly there." : " Keep going.");
    } else {
      done.hidden = true;
      say.textContent = "Your turn. Hold down and drag across the letters.";
    }
  }

  /* ---- drawing it all ---- */
  var outline = new Image(), map = new Image();
  outline.onload = function () { dirty = true; };
  outline.src = "img/wall-start.webp";
  function draw() {
    view.globalCompositeOperation = "source-over";
    view.drawImage(bricks, 0, 0);
    view.drawImage(paintSheet, 0, 0);
    view.globalAlpha = 0.55; view.drawImage(joints, 0, 0); view.globalAlpha = 1; // the wall shows through the paint
    if (outline.naturalWidth) { view.drawImage(outline, 0, TOP, WIDE, 566); }
  }
  var before = 0;
  function tick(now) {
    var pace = Math.min(6, before ? (now - before) / 16.7 : 1); // the same speed on every screen
    before = now;
    if (spraying && last) {
      dab(last.x, last.y, colour, cap);
      if (++still > 26 && still % 14 === 0) { run(last.x, last.y, colour, cap); }
    }
    drips = drips.filter(function (d) {
      var step = Math.max(0.5, (d.end - d.y) * 0.035) * Math.min(3, pace);
      paint.strokeStyle = d.hex; paint.lineWidth = d.wide; paint.lineCap = "round";
      paint.beginPath(); paint.moveTo(d.x, d.y); paint.lineTo(d.x, d.y + step); paint.stroke();
      d.y += step; dirty = true;
      return d.y < d.end - 1;
    });
    if (auto) { auto(pace); }
    if (dirty) { dirty = false; draw(); }
    if (visible) { requestAnimationFrame(tick); } else { ticking = false; }
  }
  var visible = true, ticking = true;
  requestAnimationFrame(tick);
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (seen) {
      visible = seen[seen.length - 1].isIntersecting;
      if (visible && !ticking) { ticking = true; requestAnimationFrame(tick); }
    }).observe(wall);
  }

  /* ---- painting by hand ---- */
  function spot(event) {
    var box = wall.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width * WIDE, y: (event.clientY - box.top) / box.height * HIGH };
  }
  wall.addEventListener("pointerdown", function (event) {
    if (event.button) { return; }
    event.preventDefault();
    auto = null; touched = true;
    show.textContent = "Show me"; whole = false;
    remember();
    try { wall.setPointerCapture(event.pointerId); } catch (ignored) { /* some pens do not allow it */ }
    spraying = true; still = 0; last = spot(event);
    dab(last.x, last.y, colour, cap);
  });
  wall.addEventListener("pointermove", function (event) {
    if (!spraying) { return; }
    var next = spot(event);
    if (Math.hypot(next.x - last.x, next.y - last.y) > 7) { still = 0; }
    line(last, next, colour, cap);
    last = next;
  });
  function lift() { if (spraying) { spraying = false; last = null; report(); } }
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (kind) { wall.addEventListener(kind, lift); });

  /* ---- the page paints by itself: one letter as an example, or all of them on request ---- */
  function rows(number) {
    var out = [];
    for (var y = 5, turn = 0; y < MAP_H; y += 8) {
      var from = -1, runs = [];
      for (var x = 0; x <= MAP_W; x++) {
        var inside = x < MAP_W && letters[y * MAP_W + x] === number;
        if (inside && from < 0) { from = x; }
        if (!inside && from >= 0) { if (x - from > 5) { runs.push([from + 2, x - 3]); } from = -1; }
      }
      if (runs.length) {
        if (turn++ % 2) { runs.reverse().forEach(function (r) { r.reverse(); }); }
        runs.forEach(function (r) { out.push([{ x: r[0] * 5, y: y * 5 + TOP }, { x: r[1] * 5, y: y * 5 + TOP }]); });
      }
    }
    return out;
  }
  function perform(numbers, speed, after) {
    var jobs = [];
    numbers.forEach(function (n) { rows(n).forEach(function (r) { jobs.push({ from: r[0], to: r[1], hex: CANS[(n - 1) % 4][1] }); }); });
    if (calm) { jobs.forEach(function (j) { line(j.from, j.to, j.hex, 30); }); after(); return; }
    var at = 0, along = 0;
    auto = function (pace) {
      var budget = speed * pace;
      while (budget > 0 && at < jobs.length) {
        var job = jobs[at], length = Math.max(1, Math.abs(job.to.x - job.from.x)), next = Math.min(1, along + budget / length);
        line({ x: job.from.x + (job.to.x - job.from.x) * along, y: job.from.y }, { x: job.from.x + (job.to.x - job.from.x) * next, y: job.from.y }, job.hex, 30);
        budget -= (next - along) * length + 6;
        along = next;
        if (along >= 1) { at++; along = 0; }
      }
      if (at >= jobs.length) { auto = null; after(); }
    };
  }
  map.onload = function () {
    try {
      smallView.drawImage(map, 0, 0, MAP_W, MAP_H);
      var data = smallView.getImageData(0, 0, MAP_W, MAP_H).data;
      letters = new Uint8Array(MAP_W * MAP_H);
      for (var i = 0; i < letters.length; i++) { letters[i] = Math.round(data[i * 4] / 40); if (letters[i]) { total++; } }
    } catch (ignored) { letters = null; show.hidden = true; return; } // opened as a file, without a web server
    if (!calm && !touched) { setTimeout(function () { if (!touched && !auto) { perform([1], 16, report); } }, 900); }
  };
  map.src = "img/wall-mask.png";

  /* ---- the buttons ---- */
  var rack = byId("wall-cans");
  CANS.forEach(function (can, index) {
    var button = document.createElement("button");
    button.type = "button"; button.className = "can"; button.title = can[0];
    button.style.setProperty("--paint", can[1]);
    button.setAttribute("aria-label", "Colour: " + can[0]);
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", function () {
      colour = can[1];
      rack.querySelectorAll("button").forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
    });
    rack.appendChild(button);
  });
  byId("wall-caps").addEventListener("change", function (event) { cap = CAPS[event.target.value] || cap; });
  undo.addEventListener("click", function () {
    var before = history.pop();
    if (!before) { return; }
    auto = null; drips = [];
    paint.clearRect(0, 0, WIDE, HIGH); paint.drawImage(before, 0, 0);
    undo.disabled = !history.length; dirty = true; report();
  });
  clean.addEventListener("click", function () {
    remember(); auto = null; whole = false; show.textContent = "Show me"; drips = []; touched = true; celebrated = false;
    paint.clearRect(0, 0, WIDE, HIGH); dirty = true; report();
  });
  show.addEventListener("click", function () {
    if (auto && whole) { auto = null; whole = false; show.textContent = "Show me"; report(); return; }
    if (!letters) { return; }
    touched = true; whole = true; remember();
    show.textContent = "Stop";
    perform([1, 2, 3, 4, 5], 60, function () { whole = false; show.textContent = "Show me"; report(); });
  });
  save.addEventListener("click", function () {
    draw();
    wall.toBlob(function (blob) {
      var link = document.createElement("a");
      link.href = URL.createObjectURL(blob); link.download = "my-start.png"; link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 5000);
    });
  });
  // Share the blank lesson only. Neither the artwork nor the visitor's URL parameters travel with it.
  var invite = byId("wall-invite"), feedback = byId("wall-link"), share = byId("wall-share");
  var url = document.querySelector("link[rel=canonical]").href + "#try";
  if (typeof navigator.share === "function") {
    share.hidden = false;
    share.addEventListener("click", async function () {
      try {
        await navigator.share({ title: "Burner School", text: "Can you paint START with three colours?", url: url });
      } catch (error) {
        if (error.name !== "AbortError") { feedback.textContent = url; }
      }
    });
  }
  invite.hidden = false;
  invite.addEventListener("click", async function () {
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Copied. Your friend gets a fresh wall.";
    } catch (ignored) {
      feedback.textContent = url;
    }
  });
  byId("wall-tools").hidden = false;
})();
