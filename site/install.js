/* The Install button. adb.js does the talking; this file explains what is happening. */
(function () {
  "use strict";
  var ACTIVITY = "com.burnerschool.vr/com.openpacific.graffiti.GraffitiVrActivity";
  var byId = function (id) { return document.getElementById(id); };
  var go = byId("go"), goLocal = byId("go-local"), play = byId("play"), say = byId("say"), bar = byId("bar"), fix = byId("fix"), pick = byId("pick"), file = byId("file"), fileNote = byId("file-note"), fileClear = byId("file-clear");
  var edition = byId("local-edition"), session = null, chosen = null, verified = null, attempt = 0;

  /* What went wrong, in plain words, and where to go next. */
  var HELP = {
    "no-developer-mode": ["Your headset is plugged in, but developer mode is off.", "Switch it on in the phone app, restart the headset and try again.", "#step-1", "Show me step 1"],
    "cannot-open": ["The computer sees your headset but may not open it.", "On Windows this usually means Meta's USB driver is missing. Install it, unplug the cable, plug it back in and try again. On Linux your user needs USB access for Android devices.", "#step-2", "Show me step 2"],
    "busy": ["Another program on this computer is using your headset.", "Often that is adb, which stays on in the background after SideQuest or a developer tool. Restart the computer and press Install again. Or", "#other", "use the download, which works together with it"],
    "not-a-go": ["That is not an Oculus Go, so nothing was installed.", "This version is made for the Go only. Unplug the other device and choose the Go.", "", ""],
    "unplugged": ["The connection was lost.", "Check the cable, keep the headset awake and press Install again. Nothing is half installed.", "", ""],
    "full": ["Your headset is full.", "Remove an app or some videos, then press Install again.", "", ""],
    "other-copy": ["A different copy of Burner School is already on this headset.", "Back up your paintings before changing copies. Removing an app also deletes paintings made with it.", "#help", "More help"],
    "newer-copy": ["You already have a newer version.", "There is nothing to do. Have fun.", "", ""],
    "wrong-file": ["The app file is damaged or is not made for the Go.", "Reload this page and try again, or use the download.", "#other", "Show the download"],
    "zip": ["Extract the ZIP first.", "Open the extracted folder and choose its .apk file. Nothing was installed.", "#hd-help", "Show extraction steps"],
    "sd-for-hd": ["This is Free SD. You selected Supporter HD.", "Choose the ZIP or APK from your HD order, or select Free SD if you want to install SD. Nothing was installed.", "#local-hd", "Check my file"],
    "hd-for-sd": ["This is Supporter HD. You selected Free SD.", "Select Supporter HD to install this file. Nothing was installed.", "#local-hd", "Check my file"],
    "wrong-local": ["That file doesn’t match the current SD or HD release.", "Check the version and download again from the original source. For HD, use your existing order. Nothing was installed.", "#hd-help", "Find my download"],
    "read-failed": ["Couldn’t read this file.", "Save it to your computer, then select the extracted APK again. Nothing was installed.", "#local-hd", "Choose another file"],
    "no-manifest": ["Couldn’t check your file against the current release.", "Check your internet connection and try again. Nothing was installed.", "#local-hd", "Back to your file"]
  };

  function show(message, part) {
    say.textContent = message;
    bar.hidden = part === undefined;
    if (part === null) { bar.removeAttribute("value"); } else if (part !== undefined) { bar.value = Math.round(part * 100); }
  }
  function explain(error, local) {
    var help = HELP[error.code] || ["It did not work this time.", "Unplug the cable, plug it back in and press Install again.", "#other", "Use the download instead"];
    if (local && help[2] === "#other") {
      help = [help[0], "Close other USB tools, reconnect your Go and retry with your verified file.", "#hd-help", "HD installation help"];
    }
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

  async function hash(bytes) {
    var digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  async function manifest() {
    var facts = await fetch("app/version.json", { cache: "no-store" });
    return facts.ok ? facts.json() : null;
  }

  async function streamSD() {
    var facts = await manifest();
    if (!facts) { return null; }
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
    if (at !== facts.size || await hash(bytes) !== facts.sha256) { throw Object.assign(new Error("checksum"), { code: "wrong-file" }); }
    return { bytes: bytes, edition: "Free SD" };
  }

  // Hash before the Install click. A slow disk or network could consume the browser's
  // short user activation window if we did this between the click and requestDevice.
  async function checkChosen() {
    var local = chosen, current = ++attempt;
    verified = null;
    fileNote.dataset.status = local ? "checking" : "empty";
    fix.textContent = "";
    fileClear.hidden = !local;
    goLocal.textContent = "Install selected APK";
    goLocal.disabled = !navigator.usb;
    if (!local) {
      fileNote.textContent = "No local file selected.";
      show("Choose your HD ZIP or an APK, or install Free SD from the web.");
      return;
    }
    play.hidden = true;
    if (byId("thanks")) { byId("thanks").hidden = true; }
    var hd = edition.value === "hd";
    function reject(code) {
      fileNote.dataset.status = "error";
      fileNote.textContent = HELP[code][0];
      goLocal.textContent = "Check file again";
      goLocal.disabled = false;
      explain({ code: code });
    }
    var zip = /\.zip$/i.test(local.name), info = file.dataset || {};
    if (zip && (!local.size || local.size !== Number(info.zipSize))) { reject("zip"); return; }
    goLocal.disabled = true;
    fileNote.textContent = "Checking " + local.name + " on this computer…";
    show("Checking the current release…", null);
    var facts = await manifest().catch(function () { return null; });
    if (current !== attempt) { return; }
    if (!facts || !((hd || zip) ? facts.hdSha256 : facts.sha256)) { reject("no-manifest"); return; }
    if (!zip && (!local.size || (local.size !== facts.hdSizeBytes && local.size !== facts.size))) { reject("wrong-local"); return; }
    var bytes, digest;
    try {
      bytes = new Uint8Array(await local.arrayBuffer());
      digest = await hash(bytes);
      if (current !== attempt) { return; }
      if (zip) {
        // The Shop may rename the ZIP. Authenticate the whole file before taking
        // the stored APK from its known position. Never unpack arbitrary archives.
        var offset = Number(info.zipOffset);
        if (digest !== info.zipSha256 || !Number.isSafeInteger(offset) || offset < 30 ||
            !Number.isSafeInteger(facts.hdSizeBytes) || facts.hdSizeBytes <= 0 ||
            offset + facts.hdSizeBytes >= bytes.length) { reject("wrong-local"); return; }
        bytes = bytes.subarray(offset, offset + facts.hdSizeBytes);
        digest = await hash(bytes);
      }
    } catch (error) {
      if (current === attempt) { reject("read-failed"); }
      return;
    }
    if (current !== attempt) { return; }
    var isHD = bytes.length === facts.hdSizeBytes && digest === facts.hdSha256;
    var isSD = !zip && bytes.length === facts.size && digest === facts.sha256;
    if (!isHD && !isSD) { reject("wrong-local"); return; }
    if (hd && !isHD) { reject("sd-for-hd"); return; }
    if (!hd && !isSD) { reject("hd-for-sd"); return; }
    verified = { bytes: bytes, edition: hd ? "Supporter HD" : "Free SD" };
    fileNote.dataset.status = "verified";
    fileNote.textContent = "Verified " + verified.edition + " · " + local.name;
    goLocal.disabled = !navigator.usb;
    show(navigator.usb ? "Ready. Press Install selected APK to connect your Go." : "File verified. Open this page in Chrome or Edge on a computer to install.");
  }

  async function start(useLocal) {
    var device, release = useLocal ? verified : null;
    if (useLocal && !chosen) {
      if (fileNote) { fileNote.textContent = "Choose your HD ZIP or an .apk file first, then press Install selected APK."; }
      if (file) { file.focus(); }
      return;
    }
    if (useLocal && !release) { return checkChosen(); }
    if (!useLocal && chosen && !verified && goLocal.disabled) {
      // The independent Free SD action cancels a pending check, including its late result.
      ++attempt;
      fileNote.dataset.status = "empty";
      fileNote.textContent = "File check cancelled. Check your file again before installing.";
      goLocal.textContent = "Check file again";
    }
    fix.textContent = "";
    play.hidden = true;
    if (byId("thanks")) { byId("thanks").hidden = true; }
    byId("install-status").scrollIntoView({ block: "nearest" });
    go.disabled = true;
    goLocal.disabled = file.disabled = fileClear.disabled = edition.disabled = true;
    try {
      try { device = await navigator.usb.requestDevice({ filters: [{ vendorId: 0x2833 }] }); }
      catch (error) {
        show("No headset chosen.");
        fix.innerHTML = "<p>Was the list empty? Wake the headset, check the cable and see <a href=\"#help\">what to try</a>.</p>";
        return;
      }
      if (session) { await session.close(); session = null; }
      if (!window.GoInstall.findAdb(device)) { throw Object.assign(new Error("no adb"), { code: "no-developer-mode" }); }
      if (!useLocal) {
        show("Getting Free SD…", null);
        release = await streamSD().catch(function (error) { if (error.code) { throw error; } return null; });
      }
      if (!release) {
        show("This page could not fetch the app by itself.");
        fix.innerHTML = "<p><a href=\"#other\">Download a Free SD installer or the APK for SideQuest.</a></p>";
        if (pick) { pick.hidden = false; }
        return;
      }
      show("Connecting…", null);
      session = await window.GoInstall.install(device, await key(), release.bytes, function (step, value) {
        if (step === "prompt") { show("Put the headset on now. Tick \"Always allow from this computer\" and choose OK.", null); }
        if (step === "found") { show("Connected. Copying the app…", 0); }
        if (step === "copy") { show("Copying to the headset: " + Math.round(value * 100) + "%. Leave the cable in.", value); }
        if (step === "install") { show("Almost there: the headset is installing it…", null); }
      });
      show("Done. Burner School " + release.edition + " is on your Oculus Go.", 1);
      play.hidden = false;
      if (byId("thanks") && release.edition === "Free SD") { byId("thanks").hidden = false; }
      if (!useLocal) { go.textContent = "Install Free SD again"; }
      else { verified = null; goLocal.textContent = "Check file again"; }
    } catch (error) { explain(error, useLocal); }
    finally {
      go.disabled = false;
      if (goLocal) { goLocal.disabled = false; }
      file.disabled = fileClear.disabled = edition.disabled = false;
      byId("install-status").scrollIntoView({ block: "nearest" });
    }
  }

  file.addEventListener("change", function () { chosen = file.files[0] || null; return checkChosen(); });
  edition.addEventListener("change", checkChosen);
  fileClear.addEventListener("click", function () { chosen = null; file.value = ""; return checkChosen(); });
  go.addEventListener("click", function () { return start(false); });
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
