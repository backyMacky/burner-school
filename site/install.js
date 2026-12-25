/* The Install button. adb.js does the talking; this file explains what is happening. */
(function () {
  "use strict";
  var ACTIVITY = "com.burnerschool.vr/com.openpacific.graffiti.GraffitiVrActivity";
  var byId = function (id) { return document.getElementById(id); };
  var go = byId("go"), goLocal = byId("go-local"), play = byId("play"), say = byId("say"), bar = byId("bar"), fix = byId("fix"), pick = byId("pick"), file = byId("file"), fileNote = byId("file-note"), fileClear = byId("file-clear");
  var session = null, chosen = null;

  /* What went wrong, in plain words, and where to go next. */
  var HELP = {
    "no-developer-mode": ["Your headset is plugged in, but developer mode is off.", "Switch it on in the phone app, restart the headset and try again.", "#step-1", "Show me step 1"],
    "cannot-open": ["The computer sees your headset but may not open it.", "On Windows this usually means Meta's USB driver is missing. Install it, unplug the cable, plug it back in and try again. On Linux your user needs USB access for Android devices.", "#step-2", "Show me step 2"],
    "busy": ["Another program on this computer is using your headset.", "Often that is adb, which stays on in the background after SideQuest or a developer tool. Restart the computer and press Install again. Or", "#other", "use the download, which works together with it"],
    "not-a-go": ["That is not an Oculus Go, so nothing was installed.", "This version is made for the Go only. Unplug the other device and choose the Go.", "", ""],
    "unplugged": ["The connection was lost.", "Check the cable, keep the headset awake and press Install again. Nothing is half installed.", "", ""],
    "full": ["Your headset is full.", "Remove an app or some videos, then press Install again.", "", ""],
    "other-copy": ["A different copy of Burner School is already on this headset.", "Remove it on the headset first. That also deletes the paintings made with it.", "#help", "More help"],
    "newer-copy": ["You already have a newer version.", "There is nothing to do. Have fun.", "", ""],
    "wrong-file": ["The app file is damaged or is not made for the Go.", "Reload this page and try again, or use the download.", "#other", "Show the download"]
  };

  function show(message, part) {
    say.textContent = message;
    bar.hidden = part === undefined;
    if (part === null) { bar.removeAttribute("value"); } else if (part !== undefined) { bar.value = Math.round(part * 100); }
  }
  function explain(error) {
    var help = HELP[error.code] || ["It did not work this time.", "Unplug the cable, plug it back in and press Install again.", "#other", "Use the download instead"];
    show(help[0]);
    fix.textContent = "";
    var line = document.createElement("p");
    line.textContent = help[1] + " ";
    if (help[2]) {
      var link = document.createElement("a");
      link.href = help[2];
      link.textContent = help[3];
      link.addEventListener("click", function () { if (help[2] === "#other") { byId("other").open = true; } });
      line.appendChild(link);
    }
    fix.appendChild(line);
    if (!HELP[error.code]) {
      var small = document.createElement("p");
      small.className = "small";
      small.textContent = "For a bug report: " + (error.code || error.name || "error") + ", " + String(error.message || "").slice(0, 200);
      fix.appendChild(small);
    }
  }

  /* The headset remembers this browser by a key. It stays in this browser. */
  async function key() {
    try {
      var saved = JSON.parse(localStorage.getItem("burner-school-key"));
      if (saved && saved.n && saved.d) { return saved; }
    } catch (ignored) { /* no storage, or nothing saved */ }
    var made = await window.GoInstall.newKey();
    try { localStorage.setItem("burner-school-key", JSON.stringify(made)); } catch (ignored) { /* it will ask again next time */ }
    return made;
  }

  async function app(useLocal) {
    if (useLocal && chosen) { return new Uint8Array(await chosen.arrayBuffer()); }
    var facts = await fetch("app/version.json", { cache: "no-store" });
    if (!facts.ok) { return null; }
    facts = await facts.json();
    var answer = await fetch("app/BurnerSchool-Go.apk?v=" + encodeURIComponent(facts.version));
    if (!answer.ok || !answer.body) { return null; }
    var reader = answer.body.getReader(), bytes = new Uint8Array(facts.size), at = 0;
    for (;;) {
      var step = await reader.read();
      if (step.done) { break; }
      if (at + step.value.length > facts.size) { throw Object.assign(new Error("too long"), { code: "wrong-file" }); }
      bytes.set(step.value, at);
      at += step.value.length;
      show("Getting the app: " + Math.round(at / 1e6) + " of " + Math.round(facts.size / 1e6) + " MB", at / facts.size);
    }
    var hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    if (at !== facts.size || hash !== facts.sha256) { throw Object.assign(new Error("checksum"), { code: "wrong-file" }); }
    return bytes;
  }

  async function start(useLocal) {
    var device;
    if (useLocal && !chosen) {
      if (fileNote) { fileNote.textContent = "Choose an .apk file first, then press Install local HD .apk via WebUSB."; }
      if (file) { file.focus(); }
      return;
    }
    fix.textContent = "";
    play.hidden = true;
    if (session) { await session.close(); session = null; }
    // The browser only opens its list right after a click, so choose the headset first.
    try { device = await navigator.usb.requestDevice({ filters: [{ vendorId: 0x2833 }] }); }
    catch (error) {
      show("No headset chosen.");
      fix.innerHTML = "<p>Was the list empty? Wake the headset, check the cable and see <a href=\"#help\">what to try</a>.</p>";
      return;
    }
    go.disabled = true;
    if (goLocal) { goLocal.disabled = true; }
    try {
      if (!window.GoInstall.findAdb(device)) { throw Object.assign(new Error("no adb"), { code: "no-developer-mode" }); }
      show(useLocal ? "Reading your local APK…" : "Getting the app…", null);
      var bytes = await app(useLocal).catch(function (error) { if (error.code) { throw error; } return null; });
      if (!bytes) {
        show("This page could not fetch the app by itself.");
        fix.innerHTML = "<p>Download it from GitHub, choose it in the local .apk card, then press Install local HD .apk via WebUSB. <a href=\"https://github.com/backyMacky/burner-school/releases/latest/download/BurnerSchool-Go.apk\">Download the app</a></p>";
        if (pick) { pick.hidden = false; }
        return;
      }
      show("Connecting…", null);
      session = await window.GoInstall.install(device, await key(), bytes, function (step, value) {
        if (step === "prompt") { show("Put the headset on now. Tick \"Always allow from this computer\" and choose OK.", null); }
        if (step === "found") { show("Connected. Copying the app…", 0); }
        if (step === "copy") { show("Copying to the headset: " + Math.round(value * 100) + "%. Leave the cable in.", value); }
        if (step === "install") { show("Almost there: the headset is installing it…", null); }
      });
      show("Done. Burner School is on your Oculus Go.", 1);
      play.hidden = false;
      if (byId("thanks") && !useLocal) { byId("thanks").hidden = false; }
      go.textContent = "Install Free SD again";
    } catch (error) { explain(error); }
    finally {
      go.disabled = false;
      if (goLocal) { goLocal.disabled = false; }
    }
  }

  function showChosen() {
    if (!fileNote) { return; }
    if (chosen) {
      fileNote.textContent = "Selected: " + chosen.name + " (" + Math.max(1, Math.round(chosen.size / 1e6)) + " MB). Ready to copy over USB.";
    } else {
      fileNote.textContent = "No local file selected.";
    }
    if (fileClear) { fileClear.hidden = !chosen; }
  }

  if (file) {
    file.addEventListener("change", function () { chosen = file.files[0] || null; showChosen(); });
  }
  if (fileClear) {
    fileClear.addEventListener("click", function () { chosen = null; if (file) { file.value = ""; } showChosen(); });
  }
  go.addEventListener("click", function () { return start(Boolean(chosen)); });
  if (goLocal) { goLocal.addEventListener("click", function () { return start(true); }); }
  play.addEventListener("click", async function () {
    try { await session.start(ACTIVITY); show("Put the headset on. You can unplug the cable.", 1); }
    catch (error) { explain(error); }
  });
  if (!navigator.usb) {
    go.disabled = true;
    if (goLocal) { goLocal.disabled = true; }
    show("This browser cannot reach a headset. Open this page in Chrome or Edge on a computer, or use the download below.");
    byId("other").open = true;
  }
})();
