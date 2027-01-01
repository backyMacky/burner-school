/* Talks to an Oculus Go over USB from the browser (WebUSB), using Android's ADB protocol.
   No library, no server: the app file goes straight from this page to the headset.
   Also loads in Node, where tests/burner_installer_test.cjs drives it. */
(function (root) {
  "use strict";

  var CNXN = 0x4e584e43, AUTH = 0x48545541, OPEN = 0x4e45504f, OKAY = 0x59414b4f, CLSE = 0x45534c43, WRTE = 0x45545257;
  var VERSION = 0x01000000, MAX_DATA = 256 * 1024, SYNC_CHUNK = 64 * 1024;
  var text = new TextEncoder(), untext = new TextDecoder();

  function fail(code, message) {
    var error = new Error(message || code);
    error.code = code;
    return error;
  }

  function join(parts) {
    var size = parts.reduce(function (n, p) { return n + p.length; }, 0), out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  /* ---- key: the headset remembers it after "Always allow" ---- */

  function big(bytes) {
    var hex = "";
    bytes.forEach(function (b) { hex += (b < 16 ? "0" : "") + b.toString(16); });
    return BigInt("0x" + (hex || "0"));
  }
  function unbig(value, size, littleEndian) {
    var hex = value.toString(16).padStart(size * 2, "0"), out = new Uint8Array(size);
    for (var i = 0; i < size; i++) { out[littleEndian ? size - 1 - i : i] = parseInt(hex.substr(i * 2, 2), 16); }
    return out;
  }
  function fromUrl64(value) {
    var raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  }
  function power(base, exponent, modulus) {
    var result = 1n;
    base %= modulus;
    while (exponent > 0n) {
      if (exponent & 1n) { result = result * base % modulus; }
      base = base * base % modulus;
      exponent >>= 1n;
    }
    return result;
  }

  function newKey() {
    return crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-1" },
      true, ["sign", "verify"]
    ).then(function (pair) { return crypto.subtle.exportKey("jwk", pair.privateKey); })
      .then(function (jwk) { return { n: jwk.n, d: jwk.d }; });
  }

  /* The headset sends 20 random bytes and expects them signed as if they were a SHA-1 digest. */
  function signToken(key, token) {
    if (!token || token.length !== 20) { throw fail("auth-failed", "unexpected ADB auth token length"); }
    var info = [0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14];
    var block = new Uint8Array(256).fill(0xff);
    block[0] = 0; block[1] = 1;
    block[256 - 20 - info.length - 1] = 0;
    block.set(info, 256 - 20 - info.length);
    block.set(token, 256 - 20);
    return unbig(power(big(block), big(fromUrl64(key.d)), big(fromUrl64(key.n))), 256, false);
  }

  /* Android's own public key layout: word count, n0inv, modulus, R squared, exponent. */
  function publicKey(key) {
    var n = big(fromUrl64(key.n)), word = 1n << 32n, inverse = 1n, low = n % word;
    for (var i = 0; i < 5; i++) { inverse = inverse * (2n - low * inverse) % word; }
    inverse = ((inverse % word) + word) % word;
    var out = new Uint8Array(524), view = new DataView(out.buffer);
    view.setUint32(0, 64, true);
    view.setUint32(4, Number((word - inverse) % word), true);
    out.set(unbig(n, 256, true), 8);
    out.set(unbig((1n << 4096n) % n, 256, true), 264);
    view.setUint32(520, 65537, true);
    var raw = "";
    out.forEach(function (b) { raw += String.fromCharCode(b); });
    return text.encode(btoa(raw) + " burner-school@browser\0");
  }

  /* ---- USB ---- */

  function findAdb(device) {
    var found = null;
    (device.configurations || []).forEach(function (configuration) {
      configuration.interfaces.forEach(function (item) {
        item.alternates.forEach(function (alt) {
          if (!found && alt.interfaceClass === 0xff && alt.interfaceSubclass === 0x42 && alt.interfaceProtocol === 1) {
            var input = alt.endpoints.find(function (e) { return e.direction === "in" && e.type === "bulk"; });
            var output = alt.endpoints.find(function (e) { return e.direction === "out" && e.type === "bulk"; });
            if (input && output) {
              found = { configuration: configuration.configurationValue, number: item.interfaceNumber, input: input, output: output };
            }
          }
        });
      });
    });
    return found;
  }

  function Usb(device) {
    this.device = device;
    this.pending = new Uint8Array(0);
  }
  Usb.prototype.open = async function () {
    var spot = this.spot = findAdb(this.device);
    if (!spot) { throw fail("no-developer-mode"); }
    try {
      await this.device.open();
      if (!this.device.configuration || this.device.configuration.configurationValue !== spot.configuration) {
        await this.device.selectConfiguration(spot.configuration);
      }
    } catch (error) { throw fail("cannot-open", String(error && error.message)); }
    try { await this.device.claimInterface(spot.number); }
    catch (error) { throw fail("busy", String(error && error.message)); }
  };
  /* The browser throws its own errors when the cable goes; give them one name. */
  Usb.prototype.transfer = async function (kind, endpoint, value) {
    var result;
    try { result = await this.device[kind](endpoint, value); }
    catch (error) { throw fail("unplugged", String(error && error.message)); }
    if (result.status !== "ok") { throw fail("unplugged", kind + " " + result.status); }
    return result;
  };
  Usb.prototype.write = async function (bytes) {
    await this.transfer("transferOut", this.spot.output.endpointNumber, bytes);
    // A transfer that ends exactly on a packet border needs an empty packet behind it.
    if (bytes.length && bytes.length % this.spot.output.packetSize === 0) {
      await this.transfer("transferOut", this.spot.output.endpointNumber, new Uint8Array(0));
    }
  };
  Usb.prototype.read = async function (size) {
    var packet = this.spot.input.packetSize;
    while (this.pending.length < size) {
      var want = Math.ceil((size - this.pending.length) / packet) * packet;
      var result = await this.transfer("transferIn", this.spot.input.endpointNumber, want);
      if (result.data && result.data.byteLength) {
        this.pending = join([this.pending, new Uint8Array(result.data.buffer, result.data.byteOffset, result.data.byteLength)]);
      }
    }
    var out = this.pending.slice(0, size);
    this.pending = this.pending.slice(size);
    return out;
  };
  Usb.prototype.close = async function () {
    try { await this.device.releaseInterface(this.spot.number); } catch (ignored) { /* already gone */ }
    try { await this.device.close(); } catch (ignored) { /* already gone */ }
  };

  /* ---- ADB ---- */

  function Adb(usb) {
    this.usb = usb;
    this.streams = new Map();
    this.nextId = 1;
    this.maxData = 4096;
    this.info = {};
  }
  Adb.prototype.send = function (command, a, b, payload) {
    payload = payload || new Uint8Array(0);
    var head = new DataView(new ArrayBuffer(24)), sum = 0;
    for (var i = 0; i < payload.length; i++) { sum += payload[i]; }
    [command, a, b, payload.length, sum >>> 0, (command ^ 0xffffffff) >>> 0].forEach(function (value, index) {
      head.setUint32(index * 4, value, true);
    });
    var self = this;
    // Header and data must stay together, so messages queue up behind each other.
    var work = (this.sending || Promise.resolve()).then(async function () {
      await self.usb.write(new Uint8Array(head.buffer));
      if (payload.length) { await self.usb.write(payload); }
    });
    this.sending = work.catch(function () { /* reported to the caller */ });
    return work;
  };
  Adb.prototype.receive = async function () {
    for (;;) {
      var raw = await this.usb.read(24), view = new DataView(raw.buffer, raw.byteOffset, 24);
      var command = view.getUint32(0, true), size = view.getUint32(12, true);
      if (((command ^ 0xffffffff) >>> 0) !== view.getUint32(20, true) || size > 1024 * 1024) {
        this.usb.pending = new Uint8Array(0); // left over from an earlier session
        continue;
      }
      return { command: command, a: view.getUint32(4, true), b: view.getUint32(8, true), data: size ? await this.usb.read(size) : new Uint8Array(0) };
    }
  };
  /* onPrompt runs when the headset shows "Allow USB debugging?". */
  Adb.prototype.connect = async function (key, onPrompt) {
    await this.send(CNXN, VERSION, MAX_DATA, text.encode("host::\0"));
    var signed = false, asked = false;
    for (;;) {
      var message = await this.receive();
      if (message.command === CNXN) {
        this.maxData = Math.min(message.b, MAX_DATA);
        var self = this;
        untext.decode(message.data).replace(/\0/g, "").replace(/^[a-z]+::/, "").split(";").forEach(function (part) {
          var cut = part.indexOf("=");
          if (cut > 0) { self.info[part.slice(0, cut)] = part.slice(cut + 1); }
        });
        this.pump();
        return this.info;
      }
      if (message.command === AUTH && message.a === 1) {
        if (!signed) {
          signed = true;
          await this.send(AUTH, 2, 0, signToken(key, message.data));
        } else if (!asked) {
          asked = true;
          if (onPrompt) { onPrompt(); }
          await this.send(AUTH, 3, 0, publicKey(key));
        }
      }
    }
  };
  Adb.prototype.pump = async function () {
    try {
      for (;;) {
        var message = await this.receive(), stream = this.streams.get(message.b);
        if (!stream) { continue; }
        if (message.command === OKAY) {
          stream.remote = message.a;
          stream.wake("ready");
        } else if (message.command === WRTE) {
          stream.chunks.push(message.data);
          stream.wake("data");
          await this.send(OKAY, message.b, message.a);
        } else if (message.command === CLSE) {
          this.streams.delete(message.b);
          if (stream.remote) { await this.send(CLSE, message.b, message.a); }
          stream.end();
        }
      }
    } catch (error) {
      var lost = error.code ? error : fail("unplugged", String(error && error.message));
      this.streams.forEach(function (stream) { stream.end(lost); });
      this.streams.clear();
    }
  };
  Adb.prototype.open = async function (service) {
    var id = this.nextId++, self = this, waiting = {};
    var stream = {
      remote: 0, chunks: [], closed: false, error: null,
      wake: function (kind) { var go = waiting[kind]; delete waiting[kind]; if (go) { go.resolve(); } },
      end: function (error) {
        stream.closed = true;
        stream.error = error || null;
        Object.keys(waiting).forEach(function (kind) {
          var go = waiting[kind];
          delete waiting[kind];
          if (kind === "ready" || error) { go.reject(error || fail("refused", service + " closed")); } else { go.resolve(); }
        });
      },
      wait: function (kind) {
        if (stream.closed) { return kind === "data" && !stream.error ? Promise.resolve() : Promise.reject(stream.error || fail("refused", service + " closed")); }
        return new Promise(function (resolve, reject) { waiting[kind] = { resolve: resolve, reject: reject }; });
      },
      write: async function (bytes) {
        for (var at = 0; at < bytes.length; at += self.maxData) {
          var ready = stream.wait("ready");
          ready.catch(function () { /* handled by the await below */ });
          await self.send(WRTE, id, stream.remote, bytes.subarray(at, at + self.maxData));
          await ready;
        }
      },
      read: async function () {
        if (!stream.chunks.length) { await stream.wait("data"); }
        return stream.chunks.shift() || null;
      }
    };
    this.streams.set(id, stream);
    var ready = stream.wait("ready");
    ready.catch(function () { /* handled by the await below */ });
    await this.send(OPEN, id, 0, text.encode(service + "\0"));
    await ready;
    return stream;
  };
  Adb.prototype.shell = async function (command) {
    var stream = await this.open("shell:" + command), parts = [], chunk;
    while ((chunk = await stream.read())) { parts.push(chunk); }
    return untext.decode(join(parts)).replace(/\r\n/g, "\n").trim();
  };
  Adb.prototype.push = async function (bytes, path, onProgress) {
    var stream = await this.open("sync:");
    function packet(id, value, body) {
      var out = new Uint8Array(8 + (body ? body.length : 0));
      out.set(text.encode(id));
      new DataView(out.buffer).setUint32(4, value, true);
      if (body) { out.set(body, 8); }
      return out;
    }
    var target = text.encode(path + ",33188");
    await stream.write(packet("SEND", target.length, target));
    for (var at = 0; at < bytes.length; at += SYNC_CHUNK) {
      var part = bytes.subarray(at, at + SYNC_CHUNK);
      await stream.write(packet("DATA", part.length, part));
      if (stream.chunks.length) { break; } // the headset only speaks up early when something failed
      if (onProgress) { onProgress(Math.min(1, (at + part.length) / bytes.length)); }
    }
    if (!stream.chunks.length) { await stream.write(packet("DONE", Math.floor(Date.now() / 1000))); }
    var answer = await stream.read();
    if (!answer || untext.decode(answer.subarray(0, 4)) !== "OKAY") {
      throw fail("copy-failed", answer ? untext.decode(answer.subarray(8)) : "no answer");
    }
    await stream.write(packet("QUIT", 0)).catch(function () { /* the headset may close first */ });
  };
  Adb.prototype.close = function () { return this.usb.close(); };

  /* ---- the whole installation ---- */

  function installError(output) {
    var known = [
      ["INSUFFICIENT_STORAGE", "full"], ["UPDATE_INCOMPATIBLE", "other-copy"], ["INCONSISTENT_CERTIFICATES", "other-copy"],
      ["VERSION_DOWNGRADE", "newer-copy"], ["NO_MATCHING_ABIS", "wrong-file"], ["PARSE_FAILED", "wrong-file"], ["INVALID_APK", "wrong-file"]
    ];
    var hit = known.find(function (pair) { return output.indexOf(pair[0]) >= 0; });
    return fail(hit ? hit[1] : "install-failed", output.split("\n").pop());
  }

  /* steps(name, value) reports: prompt, found, copy (0..1), install, done */
  async function install(device, key, apk, steps, options) {
    options = options || {};
    var usb = new Usb(device), adb = new Adb(usb), remote = "/data/local/tmp/burner-school.apk";
    await usb.open();
    try {
      var info = await adb.connect(key, function () { steps("prompt"); });
      if (!options.anyDevice && info["ro.product.device"] !== "pacific") { throw fail("not-a-go", info["ro.product.model"] || "unknown"); }
      steps("found", info["ro.product.model"]);
      try {
        await adb.push(apk, remote, function (part) { steps("copy", part); });
        steps("install");
        var output = await adb.shell("pm install -r " + remote);
        if (!/^Success/m.test(output)) { throw installError(output); }
      } finally { await adb.shell("rm -f " + remote).catch(function () { /* unplugged */ }); }
      steps("done");
    } catch (error) {
      await adb.close();
      throw error;
    }
    return {
      start: function (component) { return adb.shell("am start -n " + component); },
      close: function () { return adb.close(); }
    };
  }

  /* Copy a signed zip-1 expansion pack into Android/data/<pkg>/files/packs/<id>.zip atomically via .part -> mv. */
  async function pushPackZip(device, key, bytes, pack, steps, options) {
    options = options || {};
    var packId = pack && String(pack.id || "");
    var tier = pack && String(pack.tier || "");
    if (!/^[a-z0-9_]{1,48}$/.test(packId) || (tier !== "standard" && tier !== "hd")) {
      throw fail("wrong-file", "Invalid pack metadata");
    }
    var usb = new Usb(device), adb = new Adb(usb);
    await usb.open();
    try {
      var info = await adb.connect(key, function () { steps("prompt"); });
      if (!options.anyDevice && info["ro.product.device"] !== "pacific") { throw fail("not-a-go", info["ro.product.model"] || "unknown"); }
      steps("found", info["ro.product.model"]);
      var targets = [];
      var candidates = ["com.burnerschool.vr", "com.burnerschool.vr.dev"];
      for (var i = 0; i < candidates.length; i++) {
        var pkg = candidates[i];
        var pm = await adb.shell("pm path " + pkg).catch(function () { return ""; });
        if (!/^package:/m.test(pm)) { continue; }
        var dump = await adb.shell("dumpsys package " + pkg).catch(function () { return ""; });
        var m = dump.match(/versionName=([^\s]+)/);
        var vn = m ? m[1] : "";
        var okTier = tier === "standard" ? /-sd$/.test(vn) : (/-hd$/.test(vn) || /-dev$/.test(vn));
        if (okTier) { targets.push(pkg); }
      }
      if (!targets.length) {
        throw fail(tier === "hd" ? "hd-missing" : "sd-missing", "No matching Burner School " + tier.toUpperCase() + " app installed on this Go");
      }
      for (var t = 0; t < targets.length; t++) {
        var folder = "/sdcard/Android/data/" + targets[t] + "/files/packs";
        var part = folder + "/" + packId + ".zip.part";
        var dest = folder + "/" + packId + ".zip";
        await adb.shell("mkdir -p " + folder);
        try {
          await adb.push(bytes, part, function (frac) { steps("copy", (t + frac) / targets.length); });
          await adb.shell("mv " + part + " " + dest);
        } catch (err) {
          await adb.shell("rm -f " + part).catch(function () { /* unplugged */ });
          throw err;
        }
      }
      steps("done", targets.join(", "));
      return {
        targets: targets,
        start: function (component) { return adb.shell("am start -n " + component); },
        close: function () { return adb.close(); }
      };
    } catch (error) {
      await adb.close();
      throw error;
    }
  }

  root.GoInstall = { install: install, pushPackZip: pushPackZip, newKey: newKey, findAdb: findAdb, Adb: Adb, Usb: Usb, signToken: signToken, publicKey: publicKey };
})(typeof module === "object" && module.exports ? module.exports : window);
