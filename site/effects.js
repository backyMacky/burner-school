/* Small movements for the front page. Written for this site, in the spirit of React Bits, without its code.
   Everything here is decoration: without this file, or with motion switched off, the page is complete. */
(function () {
  "use strict";
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
  var each = function (query, work) { document.querySelectorAll(query).forEach(work); };
  var PAINT = ["#f95c45", "#ffd21a", "#37a192", "#4f74ce", "#e75097"];

  /* A few drops of paint fly from a point. */
  function splat(x, y, count, reach) {
    if (calm || !document.body.animate) { return; }
    for (var i = 0; i < count; i++) {
      var drop = document.createElement("i"), turn = Math.random() * 6.283, far = reach * (0.4 + Math.random() * 0.6), size = 5 + Math.random() * 10;
      drop.className = "drop"; drop.setAttribute("aria-hidden", "true");
      drop.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + size + "px;height:" + size + "px;background:" + PAINT[i % PAINT.length];
      document.body.appendChild(drop);
      drop.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 },
        { transform: "translate(" + Math.cos(turn) * far + "px," + (Math.sin(turn) * far - reach * 0.3) + "px) scale(1)", opacity: 1, offset: 0.55 },
        { transform: "translate(" + Math.cos(turn) * far * 1.1 + "px," + (Math.sin(turn) * far + reach * 0.5) + "px) scale(.7)", opacity: 0 }],
      { duration: 600 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = (function (gone) { return function () { gone.remove(); }; })(drop);
    }
  }
  window.BurnerEffects = {
    party: function (box) {
      var r = box.getBoundingClientRect();
      [0.2, 0.5, 0.8].forEach(function (part, i) { setTimeout(function () { splat(r.left + r.width * part, r.top + r.height * 0.4, 18, 170); }, i * 160); });
    }
  };
  if (calm) { return; }
  document.documentElement.classList.add("moves");
  each(".button", function (button) { button.addEventListener("click", function (event) { if (event.clientX) { splat(event.clientX, event.clientY, 9, 70); } }); });

  /* The headline arrives word by word. */
  each("[data-words]", function (line) {
    var words = line.textContent.trim().split(/\s+/);
    line.setAttribute("aria-label", words.join(" "));
    line.textContent = "";
    words.forEach(function (word, i) {
      var outer = document.createElement("span"), inner = document.createElement("span");
      outer.className = "word"; outer.setAttribute("aria-hidden", "true");
      inner.textContent = word; inner.style.animationDelay = i * 70 + "ms";
      outer.appendChild(inner); line.appendChild(outer); line.appendChild(document.createTextNode(" "));
    });
  });

  /* Sections slide in, and numbers count up, when they come into view. */
  if (window.IntersectionObserver) {
    var count = function (box) {
      var end = Number(box.dataset.count), begin = performance.now();
      (function step(now) {
        var part = Math.min(1, (now - begin) / 1100);
        box.textContent = Math.round(end * (1 - Math.pow(1 - part, 3)));
        if (part < 1) { requestAnimationFrame(step); }
      })(begin);
    };
    var eye = new IntersectionObserver(function (seen) {
      seen.forEach(function (item) {
        if (!item.isIntersecting) { return; }
        eye.unobserve(item.target);
        if (item.target.dataset.count) { count(item.target); } else { item.target.classList.add("seen"); }
      });
    }, { threshold: 0.2 });
    each("[data-in]", function (box) { if (box.getBoundingClientRect().top > innerHeight) { box.classList.add("waits"); eye.observe(box); } });
    each("[data-count]", function (box) { eye.observe(box); });
  }

  if (!mouse) { return; }
  /* Cards tip towards the mouse, with a soft light under it. */
  each("[data-tilt]", function (card) {
    card.addEventListener("pointermove", function (event) {
      var r = card.getBoundingClientRect(), x = (event.clientX - r.left) / r.width, y = (event.clientY - r.top) / r.height;
      card.style.setProperty("--x", x * 100 + "%"); card.style.setProperty("--y", y * 100 + "%");
      card.style.transform = "perspective(700px) rotateX(" + (0.5 - y) * 9 + "deg) rotateY(" + (x - 0.5) * 11 + "deg)";
    });
    card.addEventListener("pointerleave", function () { card.style.transform = ""; });
  });
  /* The big button leans a little towards the mouse. */
  each("[data-magnet]", function (button) {
    button.addEventListener("pointermove", function (event) {
      var r = button.getBoundingClientRect();
      button.style.transform = "translate(" + (event.clientX - r.left - r.width / 2) * 0.12 + "px," + (event.clientY - r.top - r.height / 2) * 0.2 + "px)";
    });
    button.addEventListener("pointerleave", function () { button.style.transform = ""; });
  });
})();
