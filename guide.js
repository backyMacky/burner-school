/* Turns the install page into one step at a time. Without this file all steps are simply below each other. */
(function () {
  "use strict";
  var list = document.querySelector(".walk"), steps = Array.prototype.slice.call(list.children), at = 0, all = false;
  var bar = document.getElementById("guide"), dots = document.getElementById("guide-dots"), back = document.getElementById("guide-back"), next = document.getElementById("guide-next"), every = document.getElementById("guide-all"), note = document.getElementById("guide-note");
  var system = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  var phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(system) && navigator.maxTouchPoints > 1);
  var windows = /Win/i.test(system), skip = windows || phone ? -1 : 1; // only Windows needs the driver

  steps.forEach(function (step, index) {
    var dot = document.createElement("button");
    dot.type = "button"; dot.textContent = index + 1;
    dot.setAttribute("aria-label", "Step " + (index + 1) + ": " + step.querySelector("h2").textContent);
    dot.addEventListener("click", function () { go(index, true); });
    dots.appendChild(dot);
  });

  function paint() {
    steps.forEach(function (step, index) { step.hidden = !all && index !== at; step.style.counterIncrement = all ? "" : "step " + (index + 1); });
    dots.querySelectorAll("button").forEach(function (dot, index) {
      if (index === at) { dot.setAttribute("aria-current", "step"); } else { dot.removeAttribute("aria-current"); }
      dot.className = index < at ? "past" : index === skip ? "skipped" : "";
    });
    dots.hidden = back.hidden = next.hidden = all;
    back.disabled = at === 0;
    next.hidden = all || at === steps.length - 1;
    next.textContent = at === 0 ? "Developer mode is on. Next" : at === 1 ? "The driver is in. Next" : at === 2 ? "It is plugged in. Next" : "It is installed. Next";
    note.textContent = !all && at === 2 && skip === 1 ? "You are not on Windows, so we skipped step 2, the USB driver." : "";
    every.textContent = all ? "One step at a time" : "Show all steps";
  }
  function go(index, move) {
    at = Math.max(0, Math.min(steps.length - 1, index));
    paint();
    if (move) {
      history.replaceState(null, "", "#" + steps[at].id);
      bar.scrollIntoView({ block: "start" });
      var title = steps[at].querySelector("h2");
      title.tabIndex = -1; title.focus({ preventScroll: true });
    }
  }
  function follow() {
    var index = steps.findIndex(function (step) { return "#" + step.id === location.hash; });
    if (index >= 0) { go(index, false); bar.scrollIntoView({ block: "start" }); }
    if (location.hash === "#hd-help") {
      var help = document.getElementById("hd-help");
      help.open = true;
      help.scrollIntoView({ block: "start" });
    }
    // The local file and download links point inside step four, which starts hidden.
    if (["#other", "#local-hd", "#installer"].includes(location.hash)) {
      var target = document.getElementById(location.hash.slice(1));
      go(steps.indexOf(target.closest("li")), false);
      if (target.id === "other") { target.open = true; }
      target.scrollIntoView({ block: "start" });
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  }
  next.addEventListener("click", function () { go(at + 1 === skip ? at + 2 : at + 1, true); });
  back.addEventListener("click", function () { go(at - 1 === skip ? at - 2 : at - 1, true); });
  every.addEventListener("click", function () { all = !all; paint(); });
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a[href^='#step-'], a[href='#other'], a[href='#local-hd'], a[href='#installer'], a[href='#hd-help']");
    if (link) { setTimeout(follow, 0); }
  });
  addEventListener("hashchange", follow);
  bar.hidden = false;
  list.classList.add("single");
  paint();
  follow();

  /* On a phone the button cannot work, so help people get this page onto their computer. */
  if (phone) {
    var box = document.getElementById("phone"), send = document.getElementById("phone-send"), told = document.getElementById("phone-told");
    box.hidden = false;
    send.addEventListener("click", function () {
      // Share the installer without any purchase or referral parameters.
      var address = location.origin + location.pathname + (location.hash === "#local-hd" ? "#local-hd" : "");
      if (navigator.share) { navigator.share({ title: document.title, url: address }).catch(function () { /* closed */ }); return; }
      if (!navigator.clipboard) { told.textContent = address; return; }
      navigator.clipboard.writeText(address).then(function () { told.textContent = "Copied. Paste it into a message to yourself."; },
        function () { told.textContent = address; });
    });
  }
})();
