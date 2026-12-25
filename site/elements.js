/* The parts of the front page you can play with: the living opening picture, the lesson stage and the tiles.
   Written for this site, without a library. Without this file the pictures and the text are still there. */
(function () {
  "use strict";
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var byId = function (id) { return document.getElementById(id); };
  var PAINT = ["#ff5c39", "#2f9e8f", "#ffffff", "#e75097", "#4f74ce"];

  /* Runs work(milliseconds) on every frame, but only while box is on screen. */
  function whileSeen(box, work) {
    var seen = false, running = false, before = 0;
    function frame(now) {
      if (!seen) { running = false; before = 0; return; }
      work(Math.min(60, before ? now - before : 16)); before = now;
      requestAnimationFrame(frame);
    }
    new IntersectionObserver(function (list) {
      seen = list[list.length - 1].isIntersecting;
      if (seen && !running) { running = true; requestAnimationFrame(frame); }
    }).observe(box);
  }

  /* ---- the opening: paint leaves the can, and your mouse is a can too ---- */
  (function () {
    var hero = byId("hero"), sheet = byId("hero-paint");
    if (!hero || calm || !sheet || !sheet.getContext) { return; }
    var pen = sheet.getContext("2d"), bits = [], marks = [], picture = hero.querySelector("img"), last = null, turn = 0, owed = 0, size = { w: 0, h: 0 };
    function fit() {
      var box = picture.getBoundingClientRect(), sharp = Math.min(2, devicePixelRatio || 1);
      size = { w: box.width, h: box.height };
      sheet.width = Math.round(box.width * sharp); sheet.height = Math.round(box.height * sharp);
      sheet.style.width = box.width + "px"; sheet.style.height = box.height + "px";
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    }
    /* Where a point of the 1920 by 1080 picture is on screen, also when its sides are cut off. */
    function place(x, y) {
      var scale = Math.max(size.w / 1920, size.h / 1080), at = getComputedStyle(picture).objectPosition.split(" ").map(parseFloat);
      return { x: x * scale + (size.w - 1920 * scale) * at[0] / 100, y: y * scale + (size.h - 1080 * scale) * at[1] / 100, scale: scale };
    }
    fit();
    addEventListener("resize", fit);
    if (!picture.complete) { picture.addEventListener("load", fit); }
    hero.addEventListener("pointermove", function (event) {
      if (event.pointerType === "touch") { return; }
      var box = sheet.getBoundingClientRect(), now = { x: event.clientX - box.left, y: event.clientY - box.top };
      if (last && Math.hypot(now.x - last.x, now.y - last.y) < 9) { return; }
      last = now;
      if (event.target.closest(".copy")) { return; }
      marks.push({ x: now.x, y: now.y, age: 0, size: 14 + Math.random() * 12, hex: PAINT[Math.floor(turn++ / 14) % PAINT.length] });
      if (marks.length > 110) { marks.shift(); }
    });
    whileSeen(hero, function (time) {
      pen.clearRect(0, 0, size.w, size.h);
      marks = marks.filter(function (m) {
        m.age += time / 2200;
        if (m.age >= 1) { return false; }
        pen.globalAlpha = (1 - m.age) * 0.85; pen.fillStyle = m.hex;
        pen.beginPath(); pen.arc(m.x, m.y, m.size * (0.7 + m.age * 0.5), 0, 6.283); pen.fill();
        if (m.size > 21) { pen.fillRect(m.x - 2, m.y, 4, m.size + m.age * 46); }
        return true;
      });
      var from = place(1180, 352), to = place(1304, 276);
      owed += time * 0.075;
      while (owed > 1) {
        owed--;
        var angle = Math.atan2(to.y - from.y, to.x - from.x) + (Math.random() - 0.5) * 0.5, speed = (0.32 + Math.random() * 0.34) * from.scale * 1.7;
        bits.push({ x: from.x, y: from.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 260 + Math.random() * 520, r: (1.6 + Math.random() * 4.4) * from.scale * 1.6, hex: PAINT[Math.floor(Math.random() * 3)] });
      }
      bits = bits.filter(function (b) {
        b.age += time; b.x += b.vx * time; b.y += b.vy * time; b.vy += 0.00035 * time * from.scale; b.vx *= 0.995;
        if (b.age > b.life) { return false; }
        pen.globalAlpha = Math.min(1, (b.life - b.age) / 180); pen.fillStyle = b.hex;
        pen.beginPath(); pen.arc(b.x, b.y, b.r, 0, 6.283); pen.fill();
        return true;
      });
      pen.globalAlpha = 1;
    });
  })();

  /* ---- the big words: they slide by, and faster while you scroll ---- */
  (function () {
    var lane = byId("lane");
    if (!lane || calm) { return; }
    var row = lane.firstElementChild, copy = row.cloneNode(true), at = 0, push = 0, before = scrollY;
    copy.setAttribute("aria-hidden", "true");
    lane.appendChild(copy);
    whileSeen(lane, function (time) {
      push += ((scrollY - before) * 0.9 - push) * 0.12; before = scrollY;
      at -= time * 0.055 + push;
      var wide = row.offsetWidth;
      if (wide) { at = ((at % wide) - wide) % wide; }
      lane.style.transform = "translateX(" + at + "px) skewX(" + Math.max(-9, Math.min(9, -push * 0.5)) + "deg)";
    });
  })();

  /* ---- the lesson stage: from outline to paint ---- */
  (function () {
    var stage = byId("stage");
    if (!stage) { return; }
    var line = byId("stage-line"), paint = byId("stage-paint"), slide = byId("stage-slide"), tabs = Array.prototype.slice.call(document.querySelectorAll("#stage-tabs button"));
    var at = 0, job = 0, hands = false;
    function show(value) { stage.style.setProperty("--cut", value + "%"); slide.value = value; }
    function sweep(end, time, after) {
      cancelAnimationFrame(job);
      if (calm) { show(end); return; }
      var start = Number(slide.value), begin = performance.now();
      (function step(now) {
        var part = Math.min(1, Math.max(0, (now - begin) / time)), soft = part < 0.5 ? 2 * part * part : 1 - Math.pow(-2 * part + 2, 2) / 2;
        show(start + (end - start) * soft);
        if (part < 1) { job = requestAnimationFrame(step); } else if (after) { job = setTimeout(after, 1900); }
      })(begin);
    }
    function pick(index, byHand) {
      cancelAnimationFrame(job); clearTimeout(job);
      if (byHand) { hands = true; }
      at = index;
      tabs.forEach(function (tab, i) { tab.setAttribute("aria-pressed", String(i === index)); });
      var name = tabs[index].dataset.word;
      line.src = "img/lesson-" + (index + 1) + "-line.webp"; line.alt = name + " as an outline to trace";
      paint.src = "img/lesson-" + (index + 1) + "-paint.webp";
      show(0);
      var ready = paint.decode ? paint.decode().catch(function () { /* shown when it arrives */ }) : Promise.resolve();
      ready.then(function () { if (at === index) { sweep(100, 2300, hands ? null : function () { pick((at + 1) % tabs.length, false); }); } });
    }
    tabs.forEach(function (tab, index) { tab.addEventListener("click", function () { pick(index, true); }); });
    slide.addEventListener("pointerdown", function () { hands = true; cancelAnimationFrame(job); clearTimeout(job); });
    slide.addEventListener("input", function () { hands = true; cancelAnimationFrame(job); clearTimeout(job); show(Number(slide.value)); });
    slide.hidden = false; byId("stage-tabs").classList.add("live");
    show(calm ? 50 : 0);
    if (!calm) {
      new IntersectionObserver(function (list, eye) { if (list[0].isIntersecting) { eye.disconnect(); if (!hands) { pick(0, false); } } }, { threshold: 0.4 }).observe(stage);
    }
  })();

  /* ---- tile: caps ---- */
  (function () {
    var slide = byId("cap-slide"), sheet = byId("cap-line"), name = byId("cap-name");
    if (!slide) { return; }
    var CAPS = [["Hairline", 3], ["Fine Skinny", 7], ["Soft Skinny", 13], ["Soft Fat", 24], ["Classic Fat", 38], ["Ultra Fat", 58]];
    var pen = sheet.getContext("2d");
    sheet.width = 900; sheet.height = 260;
    function draw() {
      var cap = CAPS[slide.value], seed = 11;
      function chance() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      name.textContent = cap[0]; slide.setAttribute("aria-valuetext", cap[0]);
      pen.clearRect(0, 0, 900, 260);
      for (var x = 70; x <= 830; x += Math.max(2, cap[1] * 0.18)) {
        var y = 130 + Math.sin(x / 105) * 48;
        pen.globalAlpha = 0.5; pen.fillStyle = "#ff5c39";
        pen.beginPath(); pen.arc(x, y, cap[1] * 0.82, 0, 6.283); pen.fill();
        for (var i = 0; i < 2; i++) {
          var turn = chance() * 6.283, far = cap[1] * (0.9 + chance() * 0.7);
          pen.globalAlpha = 0.6; pen.beginPath(); pen.arc(x + Math.cos(turn) * far, y + Math.sin(turn) * far, 1 + chance() * 2, 0, 6.283); pen.fill();
        }
      }
    }
    slide.addEventListener("input", draw);
    draw();
  })();

  /* ---- tile: undo ---- */
  (function () {
    var button = byId("undo-play"), mark = byId("undo-mark");
    if (!button) { return; }
    button.addEventListener("click", function () {
      var gone = mark.classList.toggle("gone");
      button.textContent = gone ? "Spray it again" : "Undo";
    });
  })();

  /* ---- tile: stencils ---- */
  (function () {
    var button = byId("cut-play"), field = byId("cut-field");
    if (!button) { return; }
    var CUTS = ["M16 2l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z", "M3 9l7 6 6-11 6 11 7-6-3 17H6z", "M16 28C4 19 3 13 4 9c2-5 9-6 12 0 3-6 10-5 12 0 1 4 0 10-12 19z", "M18 2L6 18h8l-2 12 13-17h-8z",
      "M2 12h15V5l13 11-13 11v-7H2z", "M16 3C8 3 4 8 4 14c0 4 2 6 4 7v6h4v-3h2v3h4v-3h2v3h4v-6c2-1 4-3 4-7 0-6-4-11-12-11zM11 18a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm10 0a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"];
    var count = 0;
    function cut() {
      var box = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path"), size = 44 + Math.random() * 46;
      box.setAttribute("viewBox", "0 0 32 32");
      path.setAttribute("d", CUTS[count % CUTS.length]); path.setAttribute("fill", ["#ff5c39", "#2f9e8f", "#e75097", "#4f74ce", "#17181c"][count % 5]); path.setAttribute("fill-rule", "evenodd");
      box.appendChild(path);
      // One free place after the other, so they rarely cover each other.
      box.style.cssText = "width:" + size + "px;left:" + (6 + (count * 37) % 78) + "%;top:" + (6 + (count * 53) % 58) + "%;--turn:" + Math.round(Math.random() * 50 - 25) + "deg";
      field.appendChild(box);
      if (field.children.length > 9) { field.firstElementChild.remove(); }
      count++;
    }
    for (var i = 0; i < 4; i++) { cut(); }
    button.addEventListener("click", cut);
  })();

  /* ---- tile: a beat, only when you press play ---- */
  (function () {
    var button = byId("beat-play"), bars = byId("beat-bars");
    if (!button || !(window.AudioContext || window.webkitAudioContext)) { if (button) { button.hidden = true; } return; }
    var sound = null, out = null, clock = 0, next = 0, step = 0, noise = null;
    var KICK = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1], BASS = [55, 0, 0, 55, 0, 0, 65.4, 0, 0, 0, 49, 0, 0, 49, 0, 0];
    function tone(when, from, to, length, loud, kind) {
      var o = sound.createOscillator(), g = sound.createGain();
      o.type = kind || "sine"; o.frequency.setValueAtTime(from, when); o.frequency.exponentialRampToValueAtTime(to, when + length);
      g.gain.setValueAtTime(loud, when); g.gain.exponentialRampToValueAtTime(0.001, when + length);
      o.connect(g); g.connect(out); o.start(when); o.stop(when + length);
    }
    function hiss(when, length, loud, low) {
      var s = sound.createBufferSource(), f = sound.createBiquadFilter(), g = sound.createGain();
      s.buffer = noise; f.type = "highpass"; f.frequency.value = low;
      g.gain.setValueAtTime(loud, when); g.gain.exponentialRampToValueAtTime(0.001, when + length);
      s.connect(f); f.connect(g); g.connect(out); s.start(when); s.stop(when + length);
    }
    function plan() {
      while (next < sound.currentTime + 0.2) {
        if (KICK[step]) { tone(next, 130, 42, 0.28, 0.9); }
        if (SNARE[step]) { hiss(next, 0.17, 0.4, 1400); tone(next, 210, 130, 0.1, 0.25, "triangle"); }
        if (step % 2 === 0) { hiss(next, step % 8 === 6 ? 0.12 : 0.04, 0.12, 7000); }
        if (BASS[step]) { tone(next, BASS[step], BASS[step], 0.24, 0.4, "triangle"); }
        next += 60 / 88 / 4 * (step % 2 ? 0.88 : 1.12); // a little swing
        step = (step + 1) % 16;
      }
    }
    function stop() { clearInterval(clock); clock = 0; if (sound) { sound.close(); sound = null; } bars.classList.remove("on"); button.textContent = "Play a beat"; }
    button.addEventListener("click", function () {
      if (clock) { stop(); return; }
      sound = new (window.AudioContext || window.webkitAudioContext)();
      out = sound.createGain(); out.gain.value = 0.5; out.connect(sound.destination);
      noise = sound.createBuffer(1, sound.sampleRate / 2, sound.sampleRate);
      var data = noise.getChannelData(0);
      for (var i = 0; i < data.length; i++) { data[i] = Math.random() * 2 - 1; }
      next = sound.currentTime + 0.06; step = 0;
      plan(); clock = setInterval(plan, 60);
      bars.classList.add("on"); button.textContent = "Stop";
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden && clock) { stop(); } });
  })();
})();
