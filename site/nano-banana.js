/* IQ100 HD-Only Nano Banana 3 Studio & Asset Organizer for Burner School.
   - Strict HD gate: verifies the owner's Supporter HD APK or Shop ZIP locally via WebCrypto SHA-256
     against app/version.json (Free SD APKs are explicitly rejected; nothing is ever uploaded).
   - Strict API-key hygiene: GEMINI_API_KEY stays strictly in tab RAM and is NEVER written to
     IndexedDB, exports, cookies, or logs. Sent only to Google's v1beta generateContent endpoint.
   - Local organizer: collections, tags, favorites, notes, reordering, local PNG cutout processing,
     prompt scoring/boosting, +3 smart variations, history, and pack-blueprint JSON export.
   - Zero external CDNs, zero cookies, safe DOM APIs only (createElement / textContent / replaceChildren). */
(function () {
  "use strict";

  var DEFAULT_MODEL = "gemini-nano-banana-3";
  var FALLBACK_MODEL = "gemini-nano-banana-2.1";
  var MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/;
  var ENDPOINT_FMT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent";
  var ALLOWED_ENDPOINT_RE = /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}:generateContent$/;
  var MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
  var KEY_LIKE_RE = /AIza[0-9A-Za-z_-]{20,}/g;
  var DB_NAME = "burner_school_nb_studio_v1";
  var DB_VER = 1;
  var STORE_ITEMS = "items";
  var STORE_META = "meta";

  var DEFAULT_COLS = [
    { id: "col_inbox", name: "Inbox" },
    { id: "col_stencils", name: "Crew Stencils" },
    { id: "col_props", name: "Yard Props" },
    { id: "col_worlds", name: "4K Views" },
    { id: "col_queue", name: "Queued" }
  ];

  var MOODS = [
    { id: "", label: "None", phrase: "" },
    { id: "golden_hour", label: "Golden hour", phrase: "warm low golden-hour sunlight with long soft atmospheric depth" },
    { id: "blue_hour", label: "Blue hour", phrase: "deep cobalt blue-hour twilight with subtle amber practical glow" },
    { id: "sodium_night", label: "Sodium night", phrase: "nighttime illuminated by warm orange sodium-vapor streetlamps" },
    { id: "rainy_neon", label: "Rainy neon", phrase: "after-rain midnight atmosphere with crisp cyan and coral neon bounce" },
    { id: "dawn_fog", label: "Dawn fog", phrase: "quiet crisp dawn fog with soft cool directional skylight" },
    { id: "overcast", label: "Overcast", phrase: "even shadowless overcast daylight with balanced neutral color" },
    { id: "fluorescent", label: "Fluorescent", phrase: "cool industrial fluorescent tunnel lighting with gritty contrast" },
    { id: "hard_rim", label: "Hard rim", phrase: "dramatic warm rim lighting accentuating worn edges and relief" }
  ];

  var STYLES = [
    { id: "", label: "None", phrase: "" },
    { id: "photoreal_35mm", label: "35mm photo", phrase: "shot on 35mm documentary lens, crisp natural micro-texture, subtle authentic grain" },
    { id: "documentary", label: "Raw doc", phrase: "raw unedited street photography aesthetic, true-to-life muted grit" },
    { id: "analog_90s", label: "90s film", phrase: "authentic 1990s urban film color response, tactile weathered tone" },
    { id: "brutalist", label: "Brutalist", phrase: "clean brutalist industrial geometry, raw structural honesty" },
    { id: "bold_stencil", label: "Bold stencil", phrase: "ultra-clean hand-cut vector stencil linework with uniform line weight" },
    { id: "woodblock", label: "Woodblock", phrase: "bold graphic woodblock ink silhouette with sturdy connecting bridges" },
    { id: "risograph", label: "Risograph", phrase: "sharp high-contrast screenprint stencil ink edges with clean negative space" }
  ];

  var SURFACES = [
    { id: "", label: "None", phrase: "" },
    { id: "wet_asphalt", label: "Wet asphalt", phrase: "damp reflective asphalt ground with shallow rain puddles" },
    { id: "dry_concrete", label: "Dry concrete", phrase: "dry sun-baked concrete with hairline cracks and dust" },
    { id: "rusted_steel", label: "Rusted steel", phrase: "weathered flaking oxide steel with fine edge patina" },
    { id: "mossy_stone", label: "Mossy stone", phrase: "aged damp masonry with subtle green moss in crevices" },
    { id: "raw_plywood", label: "Raw plywood", phrase: "scuffed weathered construction timber with fine grain" },
    { id: "frost_mist", label: "Frost mist", phrase: "crisp cold concrete rimmed with light morning condensation" }
  ];

  var ENHANCERS = {
    template: "bold stencil bridges, symmetrical readable silhouette, clean interior cutouts",
    prop: "front 3/4 view, grounded industrial proportions, weathered authentic materials",
    location: "wide eye-level vista, unobstructed flat foreground wall centered for painting, balanced sky",
    surface: "even matte-to-satin surface wear, consistent repeating scale across all four edges",
    fx: "crisp high-frequency detail tapering cleanly to zero before edges",
    cap: "dense luminous center core tapering to realistic micro-droplet overspray"
  };

  var ASSET_SPECS = {
    template: {
      label: "Stencil",
      folder: "templates",
      filename: "dragon_stencil.png",
      aspect: "1:1 (TRANSPARENT)",
      previewMode: "checker",
      cutoutLabel: "Paper key-out on canvas (removes white paper, keeps bold black outlines)",
      note: "High-contrast black-line stencil exported with transparent alpha and an 8 px safety margin.",
      template: "Clean high-contrast black-line graffiti coloring template stencil: {raw}. Transparent RGBA background, crisp bold uniform outlines with sturdy stencil bridges connecting inner islands, generous clear outer margin, no paper background, no grey shading, no shadows, no watermarks, no logos.",
      presets: [
        { name: "Paper tram", file: "paper_tram.png", tags: "transit,outline", prompt: "folded origami vintage city tramcar with crisp panel folds and bold stencil bridges" },
        { name: "Wildstyle dragon", file: "dragon_stencil.png", tags: "wildstyle,dragon", prompt: "coiled urban dragon head framing interlocking wildstyle arrows, heavy black stencil bridges" },
        { name: "Crown & arrow", file: "crown_arrow.png", tags: "crown,classic", prompt: "three-point street crown crossed with a bold curving arrow, clean cut bridges" },
        { name: "Alley cat", file: "alley_cat.png", tags: "character,cat", prompt: "crouching rooftop cat silhouette with lightning-shaped tail, bold ink lines" },
        { name: "Subway lead car", file: "subway_king.png", tags: "train,subway", prompt: "front 3/4 ribbed stainless steel subway lead car surrounded by sparks, bold black cut lines" },
        { name: "Cassette wings", file: "cassette_wings.png", tags: "boombox,90s", prompt: "retro 90s audio cassette with unspooled tape forming bold symmetrical stencil wings" }
      ]
    },
    prop: {
      label: "Prop cutout",
      folder: "props",
      filename: "prop_milk_crate.png",
      aspect: "1:1 (white cutout)",
      previewMode: "checker",
      cutoutLabel: "Border flood-fill white to alpha on canvas (threshold 240, keeps interior whites)",
      note: "Product cutout on flat pure white (#FFFFFF) with no floor shadow so border flood-fill isolates it cleanly.",
      template: "Clean product cutout of {raw}, completely flat solid pure white (#FFFFFF) background, centered with generous margin, realistic worn street texture, crisp soft studio light, NO floor shadow, NO reflections, NO text watermarks, NO logos.",
      presets: [
        { name: "Milk crate", file: "prop_milk_crate.png", tags: "yard,cans", prompt: "weathered black plastic urban milk crate holding colorful spray cans, front 3/4 view" },
        { name: "Traffic cone", file: "prop_traffic_cone.png", tags: "street,safety", prompt: "scuffed orange street traffic cone with white reflective bands and dark rubber base, front view" },
        { name: "Work floodlight", file: "prop_cage_worklight.png", tags: "light,night", prompt: "gritty yellow portable industrial steel-cage construction work floodlight, softly glowing LED, front 3/4 view" },
        { name: "Rail warning sign", file: "prop_warning_sign.png", tags: "rail,sign", prompt: "weathered painted steel rail-yard warning sign plate, yellow-black hazard border, lightning icon, front view" },
        { name: "Dual respirator", file: "prop_respirator.png", tags: "gear,mask", prompt: "matte charcoal dual-cartridge painting respirator with worn coral straps, front 3/4 view" },
        { name: "Yard boombox", file: "prop_boombox.png", tags: "music,retro", prompt: "scuffed silver-and-tar 1980s dual-cassette portable boombox with subtle paint mist speckles, front view" }
      ]
    },
    location: {
      label: "Famous/Travel 4K view",
      folder: "locations",
      filename: "tokyo_alley_4k.png",
      aspect: "16:9 (opaque)",
      previewMode: "photo",
      cutoutLabel: "Opaque 16:9 panorama (alpha processing disabled so sky and lights stay intact)",
      note: "Wide 16:9 equirectangular 4K panoramic view with wraparound horizon and open foreground wall/yard.",
      template: "Wide 16:9 equirectangular 4K panoramic street environment view of {raw}, seamless wraparound horizon aligned strictly at vertical midpoint (50%), crisp photorealistic lighting and atmospheric depth, open unobstructed foreground wall or rail yard suitable for VR painting, NO characters, NO crowds, NO text watermarks, NO borders, NO split-screen.",
      presets: [
        { name: "Tokyo rain alley", file: "tokyo_alley_4k.png", tags: "tokyo,night,rain", prompt: "rain-slick Tokyo concrete overpass alley at midnight with warm sodium lamps and distant glowing lanterns, open wall straight ahead" },
        { name: "Paris Seine arch", file: "paris_seine_4k.png", tags: "paris,famous", prompt: "quiet limestone Paris Seine riverfront underpass at golden hour with iron railings and open sunlit stone quay wall" },
        { name: "Brooklyn yard", file: "brooklyn_yard_4k.png", tags: "nyc,freight", prompt: "elevated Brooklyn steel viaduct freight yard at dusk with weathered concrete retaining wall and amber streetlights" },
        { name: "Lisbon tramway", file: "lisbon_tramway_4k.png", tags: "lisbon,dawn", prompt: "sun-warmed Lisbon hillside tiled viaduct wall at dawn overlooking pastel terracotta rooftops, calm horizon" },
        { name: "Cargo airport apron", file: "airport_apron_4k.png", tags: "travel,night", prompt: "wide night cargo tarmac apron next to corrugated steel hangar door, amber floodlights, wet asphalt reflections, open bay wall" },
        { name: "Alpine rail portal", file: "alpine_portal_4k.png", tags: "alps,travel", prompt: "crisp morning mountain railway siding beside weathered board-form concrete retaining wall, ballast gravel, pine ridge fog" }
      ]
    },
    surface: {
      label: "Wall surface",
      folder: "surfaces",
      filename: "brick_depot.png",
      aspect: "1:1 (opaque)",
      previewMode: "photo",
      cutoutLabel: "Opaque seamless tile (alpha processing disabled to preserve every grain pixel)",
      note: "Orthographic straight-on wall texture tile with zero perspective distortion and even diffuse lighting.",
      template: "Orthographic flat front-facing seamless wall tile texture of {raw}, strictly straight-on perpendicular camera with zero perspective distortion, tileable edge-to-edge on all four sides, even diffuse lighting without cast shadows or vignette, realistic tactile micro-detail, NO graffiti tags, NO text watermarks.",
      presets: [
        { name: "Aged red brick", file: "brick_depot.png", tags: "brick,depot", prompt: "weathered railway depot red brick wall with recessed lime mortar and subtle efflorescence, diffuse wear" },
        { name: "Board concrete", file: "concrete_panel.png", tags: "concrete,brutalist", prompt: "raw brutalist board-formed concrete panel with tie-rod holes and faint rainwater streaks, matte wear" },
        { name: "Corrugated shutter", file: "roll_shutter.png", tags: "steel,shutter", prompt: "painted slate-grey corrugated steel roll-up shop shutter with fine edge wear and faint dust" },
        { name: "Subway tile", file: "metro_tile.png", tags: "tile,metro", prompt: "off-white glossy rectangular ceramic metro wall tiles with dark grey aged grout lines and light scuff" },
        { name: "Rusted container", file: "container_teal.png", tags: "steel,cargo", prompt: "vertical corrugated shipping container steel wall in faded harbor teal with subtle edge rust and chipped primer" },
        { name: "Buffed brick", file: "buffed_brick.png", tags: "brick,primer", prompt: "weathered red clay brick wall partly rolled over with matte warm gray primer patch, crisp mortar depth" }
      ]
    },
    fx: {
      label: "FX map",
      folder: "fx",
      filename: "fx_drip_mist.png",
      aspect: "1:1 (black-bg)",
      previewMode: "dark",
      cutoutLabel: "Opaque black-background map (alpha processing disabled to keep luminance intact)",
      note: "Solid pure black (#000000) FX overlay, splatter map, or normal detail ready for additive/screen blending.",
      template: "Isolated high-contrast FX texture map, splatter overlay, or surface normal detail of {raw} on completely solid pure black (#000000) background, crisp centered composition with clean black margin on all edges, no border frame, no vignette, NO text watermarks.",
      presets: [
        { name: "Aerosol mist halo", file: "fx_aerosol_mist.png", tags: "mist,fx", prompt: "delicate airborne spray-paint aerosol mist wisps and tiny floating droplets tapering cleanly" },
        { name: "Paint drip streak", file: "fx_drip_streak.png", tags: "drip,wet", prompt: "glossy vertical wet paint run and gravity drip trail with fine splash edge" },
        { name: "Fine splatter ring", file: "fx_splatter_ring.png", tags: "splatter,fx", prompt: "energetic radial speckle splatter burst droplets from a pressurized can" },
        { name: "Cracked normal", file: "fx_cracked_normal.png", tags: "normal,relief", prompt: "tangent-space purple-cyan normal map relief of fine weathered stucco plaster fissures" },
        { name: "Ripple normal", file: "fx_ripple_normal.png", tags: "normal,rain", prompt: "tangent-space purple-cyan normal map of concentric raindrop ripples across still puddle water" },
        { name: "Diagonal rain", file: "fx_rain_curtain.png", tags: "rain,weather", prompt: "fine falling diagonal wind-blown rain streaks varying in brightness isolated cleanly" }
      ]
    },
    cap: {
      label: "Spray cap",
      folder: "caps",
      filename: "cap_fat_burst.png",
      aspect: "1:1 (white-on-black)",
      previewMode: "dark",
      cutoutLabel: "Opaque white-on-black nozzle dab (luminance defines spray density in VR)",
      note: "White (#FFFFFF) nozzle stamp on pure black (#000000) so the renderer treats brightness directly as paint opacity.",
      template: "Isolated pure white (#FFFFFF) spray-paint nozzle dab burst of {raw}, centered on completely solid pure black (#000000) background, soft radial feathered mist halo and authentic splatter dots, circular stamp footprint with generous black margin on all edges, NO frame, NO text watermarks.",
      presets: [
        { name: "Soft fat cap", file: "cap_soft_fat.png", tags: "fat,soft", prompt: "broad soft fat cap circular fog burst with dense powdery core and airy outer mist halo" },
        { name: "Skinny outline", file: "cap_skinny.png", tags: "skinny,line", prompt: "tight crisp skinny cap circular dot core with minimal soft overspray edge" },
        { name: "Calligraphy chisel", file: "cap_chisel.png", tags: "chisel,flat", prompt: "angled 45-degree flat calligraphy chisel nozzle elliptical spray fan bar with soft edge mist" },
        { name: "Astro ultra-wide", file: "cap_astro.png", tags: "astro,wide", prompt: "explosive ultra-wide fat cap burst with bright core and speckled perimeter droplets" },
        { name: "Needle liner", file: "cap_needle.png", tags: "needle,detail", prompt: "ultra-fine precision needle cap pinpoint dot core with faint delicate mist halo" },
        { name: "Raw splatter", file: "cap_splatter.png", tags: "splatter,fx", prompt: "low-pressure sputter paint droplet burst in crisp radiating white speckles" }
      ]
    }
  };

  var LIGHT_WORDS = ["light", "hour", "dusk", "dawn", "night", "midnight", "sun", "fog", "neon", "sodium", "overcast", "twilight", "morning", "shadow", "glow", "fluorescent", "rim", "diffuse", "lamp"];
  var ANGLE_WORDS = ["front", "3/4", "straight-on", "eye-level", "wide", "orthographic", "centered", "radial", "flat-lit", "perpendicular"];
  var WALL_WORDS = ["wall", "facade", "retaining", "parapet", "bay", "panel", "pier", "siding", "alley", "platform", "deck", "terrace", "concrete", "brick", "door"];
  var BRIDGE_WORDS = ["bridge", "bold", "cut", "stencil", "outline", "line", "silhouette", "thick", "geometric"];

  var state = {
    unlocked: false,
    hdReceipt: null,
    assetType: "template",
    mood: "",
    style: "",
    surface: "",
    lastImage: null,
    lastDataUrl: "",
    downloadUrl: "",
    collections: DEFAULT_COLS.slice(),
    activeCol: "all", // all | fav | png | prompt | col_*
    saveTargetCol: "col_inbox",
    items: [],
    history: [],
    editingId: ""
  };

  function byId(id) { return document.getElementById(id); }
  function hasAny(text, list) {
    for (var i = 0; i < list.length; i++) {
      if (text.indexOf(list[i]) !== -1) { return true; }
    }
    return false;
  }
  function uid(prefix) { return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); }
  function findById(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } }
    return null;
  }

  function stripKeyLike(val) {
    if (typeof val !== "string") { return ""; }
    return val.replace(KEY_LIKE_RE, "[redacted]");
  }

  function sanitizeForStorage(item) {
    // Defense in depth: never persist API keys or credentials inside IndexedDB or JSON exports.
    var safe = {
      id: String(item.id || uid("itm")),
      title: stripKeyLike(String(item.title || "Untitled")).slice(0, 100),
      type: ASSET_SPECS[item.type] ? item.type : "template",
      subject: stripKeyLike(String(item.subject || "")).slice(0, 4000),
      mood: findById(MOODS, item.mood || "") ? (item.mood || "") : "",
      style: findById(STYLES, item.style || "") ? (item.style || "") : "",
      surface: findById(SURFACES, item.surface || "") ? (item.surface || "") : "",
      negative: stripKeyLike(String(item.negative || "")).slice(0, 300),
      filename: sanitizeFilename(item.filename || "", (ASSET_SPECS[item.type] || ASSET_SPECS.template).filename),
      collectionId: String(item.collectionId || "col_inbox"),
      tags: Array.isArray(item.tags) ? item.tags.map(function (t) { return stripKeyLike(String(t)).trim().toLowerCase(); }).filter(Boolean).slice(0, 16) : [],
      notes: stripKeyLike(String(item.notes || "")).slice(0, 1000),
      favorite: Boolean(item.favorite),
      score: typeof item.score === "number" ? item.score : 0,
      order: typeof item.order === "number" ? item.order : Date.now(),
      createdAt: Number(item.createdAt) || Date.now(),
      dataUrl: (typeof item.dataUrl === "string" && item.dataUrl.indexOf("data:image/") === 0 && item.dataUrl.length < 10 * 1024 * 1024) ? item.dataUrl : "",
      compiledPrompt: ""
    };
    safe.compiledPrompt = buildPrompt(safe.subject, safe.type, safe.mood, safe.style, safe.surface, safe.negative);
    return safe;
  }

  /* IndexedDB wrapper (gracefully falls back to memory if unavailable). */
  var dbPromise = null;
  function openDb() {
    if (dbPromise) { return dbPromise; }
    dbPromise = new Promise(function (resolve) {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      try {
        var req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_ITEMS)) { db.createObjectStore(STORE_ITEMS, { keyPath: "id" }); }
          if (!db.objectStoreNames.contains(STORE_META)) { db.createObjectStore(STORE_META, { keyPath: "key" }); }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (err) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function dbPut(store, obj) {
    var db = await openDb();
    if (!db) { return; }
    return new Promise(function (resolve) {
      var tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(obj);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }

  async function dbDelete(store, key) {
    var db = await openDb();
    if (!db) { return; }
    return new Promise(function (resolve) {
      var tx = db.transaction(store, "readwrite");
      tx.objectStore(store).delete(key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }

  async function dbClear(store) {
    var db = await openDb();
    if (!db) { return; }
    return new Promise(function (resolve) {
      var tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  }

  async function dbGetAll(store) {
    var db = await openDb();
    if (!db) { return []; }
    return new Promise(function (resolve) {
      var tx = db.transaction(store, "readonly");
      var req = tx.objectStore(store).getAll();
      req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
      req.onerror = function () { resolve([]); };
    });
  }

  async function saveMeta() {
    await dbPut(STORE_META, { key: "collections", value: state.collections });
    await dbPut(STORE_META, { key: "history", value: state.history.slice(0, 20) });
  }

  async function loadPersisted() {
    var metas = await dbGetAll(STORE_META);
    for (var i = 0; i < metas.length; i++) {
      var row = metas[i];
      if (row.key === "collections" && Array.isArray(row.value) && row.value.length) {
        state.collections = row.value.filter(function (c) { return c && c.id && c.name; });
      } else if (row.key === "history" && Array.isArray(row.value)) {
        state.history = row.value.slice(0, 20);
      } else if (row.key === "hdReceipt" && row.value && row.value.edition === "hd" && /^[0-9a-f]{16}$/.test(row.value.sha16 || "")) {
        state.hdReceipt = row.value;
        state.unlocked = true;
      }
    }
    var rows = await dbGetAll(STORE_ITEMS);
    state.items = rows.map(sanitizeForStorage).sort(function (a, b) { return a.order - b.order; });
  }

  /* Endpoint & prompt compiler (exact parity with scripts/gemini_asset_gen.py). */
  function buildEndpoint(model) {
    if (typeof model !== "string" || !MODEL_RE.test(model)) {
      throw new Error("Invalid image model name");
    }
    var url = ENDPOINT_FMT.replace("{model}", model);
    if (!ALLOWED_ENDPOINT_RE.test(url)) {
      throw new Error("Blocked non-Google endpoint URL");
    }
    return url;
  }

  function scorePrompt(raw, assetType) {
    var text = String(raw || "").trim();
    var low = text.toLowerCase();
    var score = text ? 20 : 0;
    var tips = [];
    var warnings = [];
    var words = text ? text.split(/\s+/).filter(Boolean) : [];
    if (words.length >= 6) { score += 20; }
    else if (words.length >= 3) { score += 10; tips.push("Add material, setting, or color detail (aim for 6+ vivid words)."); }
    else { tips.push("Expand your short idea with material, setting, and framing."); }
    if (words.length > 60) { warnings.push("Very long subject prompt; trim fluff so Gemini focuses on key shapes."); score -= 5; }

    if (assetType === "template") {
      if (hasAny(low, BRIDGE_WORDS)) { score += 25; } else { tips.push("Mention bold outlines or stencil bridges so inner cutouts stay attached."); }
      if (hasAny(low, ["shading", "gradient", "photorealistic", "3d render", "blur"])) { warnings.push("Avoid shading/blur/3D render on stencils — use bold flat ink lines."); score -= 10; } else { score += 20; }
      if (hasAny(low, ["white background", "paper"])) { warnings.push("Avoid paper/white background wording; templates request transparent RGBA."); score -= 10; } else { score += 15; }
    } else if (assetType === "prop") {
      if (hasAny(low, ANGLE_WORDS)) { score += 20; } else { tips.push("Specify camera view (e.g. front 3/4 view or straight-on front view)."); }
      if (hasAny(low, ["rust", "scuffed", "weathered", "steel", "plastic", "wood", "matte", "painted", "worn", "leather", "metal"])) { score += 20; } else { tips.push("Name real materials/wear (weathered steel, scuffed plastic, painted wood)."); }
      if (hasAny(low, ["floor shadow", "drop shadow", "cast shadow", "on a street", "on concrete", "background"])) { warnings.push("Avoid scenes or cast shadows on props — border flood-fill needs pure #FFFFFF."); score -= 15; } else { score += 20; }
    } else if (assetType === "location") {
      if (hasAny(low, LIGHT_WORDS)) { score += 25; } else { tips.push("Add lighting/time of day (golden hour, blue hour, sodium night, dawn fog)."); }
      if (hasAny(low, WALL_WORDS)) { score += 20; } else { tips.push("Include an open paintable foreground wall, pier, or rail bay."); }
      if (hasAny(low, ["people", "crowd", "person", "character", "transparent", "selfie"])) { warnings.push("Remove people/transparent wording from opaque 4K VR panoramas."); score -= 15; } else { score += 15; }
    } else if (assetType === "surface") {
      if (hasAny(low, ["brick", "concrete", "tile", "steel", "shutter", "wood", "plaster", "stone", "copper", "terrazzo", "mortar"])) { score += 25; } else { tips.push("Specify exact substrate material (brick, board-formed concrete, corrugated steel)."); }
      if (hasAny(low, ["perspective", "angled", "tilt", "dramatic shadow", "graffiti", "tag"])) { warnings.push("Remove perspective/shadow/graffiti wording so tiles stay straight-on and paintable."); score -= 15; } else { score += 20; }
      if (hasAny(low, ["weathered", "grout", "wear", "matte", "diffuse", "cracked", "aged", "scuff"])) { score += 15; } else { tips.push("Add subtle wear/grout detail so 2K tiling feels authentic up close."); }
    } else {
      if (hasAny(low, ["mist", "halo", "droplet", "splatter", "ripple", "flare", "rain", "normal", "soft", "core", "fat", "skinny", "chisel", "drip", "steam"])) { score += 30; } else { tips.push("Describe edge behavior (feathered mist halo, crisp dot, fine splatter droplets)."); }
      if (hasAny(low, ["white background", "transparent", "paper"])) { warnings.push("Avoid white/transparent background wording — FX and caps need solid pure #000000."); score -= 15; } else { score += 30; }
    }
    score = Math.max(0, Math.min(100, score));
    var extra = ENHANCERS[assetType] || "";
    var boosted = text;
    if (extra && score < 90) {
      boosted = (text ? text.replace(/[,\s]+$/, "") + ", " : "") + extra;
    }
    return { score: score, tips: tips, warnings: warnings, boosted: boosted };
  }

  function buildPrompt(raw, assetType, moodId, styleId, surfaceId, negative) {
    var spec = ASSET_SPECS[assetType];
    if (!spec) { throw new Error("Unsupported asset type"); }
    var clauses = [String(raw || "").trim()];
    var mood = findById(MOODS, moodId || "");
    var style = findById(STYLES, styleId || "");
    var surface = findById(SURFACES, surfaceId || "");
    if (mood && mood.phrase) { clauses.push(mood.phrase); }
    if (style && style.phrase) { clauses.push(style.phrase); }
    if (surface && surface.phrase) { clauses.push(surface.phrase); }
    var out = spec.template.replace("{raw}", clauses.filter(Boolean).join(", "));
    var neg = String(negative || "").trim();
    if (neg) { out += " Avoid: " + neg + "."; }
    return out;
  }

  function buildPayload(prompt, model, assetType) {
    var config = { responseModalities: ["IMAGE"] };
    if (model === DEFAULT_MODEL) {
      if (assetType === "template") {
        config.imageConfig = { background: "TRANSPARENT", aspectRatio: "1:1" };
      } else if (assetType === "location") {
        config.imageConfig = { aspectRatio: "16:9" };
      } else if (assetType === "surface" || assetType === "fx" || assetType === "cap") {
        config.imageConfig = { aspectRatio: "1:1" };
      }
    }
    return JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: config
    });
  }

  function sanitizeFilename(name, fallbackName) {
    var clean = String(name || "").trim().replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
    if (!clean) { clean = fallbackName || "asset.png"; }
    if (clean.toLowerCase().slice(-4) !== ".png") { clean += ".png"; }
    return clean;
  }

  function shellDoubleQuote(value) {
    var text = String(value || "").replace(/[\r\n\t]+/g, " ").trim();
    return "\"" + text.replace(/([\\"$`])/g, "\\$1") + "\"";
  }

  function buildCliCommand(assetType, rawPrompt, filename, model, fallback, mood, style, surface, negative) {
    var spec = ASSET_SPECS[assetType] || ASSET_SPECS.template;
    var safeFile = sanitizeFilename(filename, spec.filename);
    var parts = [
      "python3 scripts/gemini_asset_gen.py",
      assetType,
      "--prompt", shellDoubleQuote(rawPrompt || spec.presets[0].prompt),
      "--out", "work/graffiti/assets/" + spec.folder + "/" + safeFile
    ];
    if (mood) { parts.push("--mood", mood); }
    if (style) { parts.push("--style", style); }
    if (surface) { parts.push("--surface", surface); }
    if (negative && negative.trim()) { parts.push("--negative", shellDoubleQuote(negative)); }
    if (model && model !== DEFAULT_MODEL) { parts.push("--model", model); }
    if (typeof fallback === "string" && fallback !== FALLBACK_MODEL) { parts.push("--fallback", fallback || "\"\""); }
    parts.push("--ask-key");
    return parts.join(" ");
  }

  function extractImage(reply) {
    if (!reply || typeof reply !== "object" || !Array.isArray(reply.candidates)) {
      throw new Error("Gemini returned an unexpected response shape");
    }
    for (var i = 0; i < reply.candidates.length; i++) {
      var parts = reply.candidates[i] && reply.candidates[i].content && reply.candidates[i].content.parts;
      if (!Array.isArray(parts)) { continue; }
      for (var j = 0; j < parts.length; j++) {
        var part = parts[j];
        if (!part || part.thought) { continue; }
        var inline = part.inlineData || part.inline_data;
        if (!inline || !inline.data) { continue; }
        var mime = inline.mimeType || inline.mime_type || "image/png";
        if (mime && mime.indexOf("image/") !== 0) { continue; }
        return { mime: mime || "image/png", data: String(inline.data) };
      }
    }
    throw new Error("Gemini returned no final inline image");
  }

  /* Canvas processing (paper key-out for stencils, border flood-fill for props). */
  function isOpaqueType(assetType) {
    return assetType === "location" || assetType === "surface" || assetType === "fx" || assetType === "cap";
  }

  function applyFloodFillWhiteToAlpha(ctx, w, h, threshold) {
    var imageData = ctx.getImageData(0, 0, w, h);
    var d = imageData.data;
    var total = w * h;
    var visited = new Uint8Array(total);
    var queue = new Int32Array(total);
    var head = 0, tail = 0;
    function push(x, y) {
      var idx = y * w + x;
      if (!visited[idx]) { visited[idx] = 1; queue[tail++] = idx; }
    }
    for (var x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
    for (var y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (head < tail) {
      var cur = queue[head++];
      var p = cur * 4;
      if (d[p + 3] > 0 && d[p] >= threshold && d[p + 1] >= threshold && d[p + 2] >= threshold) {
        d[p + 3] = 0;
        var cx = cur % w, cy = (cur - cx) / w;
        if (cx > 0) { push(cx - 1, cy); }
        if (cx + 1 < w) { push(cx + 1, cy); }
        if (cy > 0) { push(cx, cy - 1); }
        if (cy + 1 < h) { push(cx, cy + 1); }
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function applyPaperKeyOut(canvas) {
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
    var imageData = ctx.getImageData(0, 0, w, h), d = imageData.data;
    var left = w, top = h, right = -1, bottom = -1, ink = 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var luma = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
        var coverage = Math.max(0, Math.min(255, Math.floor(((205 - luma) * 255) / 120)));
        var alpha = Math.floor((coverage * d[i + 3]) / 255);
        if (alpha <= 8) { alpha = 0; }
        d[i] = 8; d[i + 1] = 10; d[i + 2] = 14; d[i + 3] = alpha;
        if (alpha >= 64) { ink++; }
        if (alpha > 0) {
          if (x < left) { left = x; } if (x > right) { right = x; }
          if (y < top) { top = y; } if (y > bottom) { bottom = y; }
        }
      }
    }
    if (right < left || ink < Math.max(8, Math.floor((w * h) / 10000)) || ink > w * h * 0.85) {
      throw new Error("Expected high-contrast stencil line art with both ink and empty space");
    }
    ctx.putImageData(imageData, 0, 0);
    var margin = Math.max(0, 8 - Math.min(left, top, w - 1 - right, h - 1 - bottom));
    if (!margin) { return canvas; }
    var padded = document.createElement("canvas");
    padded.width = w + margin * 2;
    padded.height = h + margin * 2;
    padded.getContext("2d").drawImage(canvas, margin, margin);
    return padded;
  }

  function loadImageFromSrc(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Could not decode the image")); };
      img.src = src;
    });
  }

  function drawResult(img, assetType, applyCutout) {
    var src = document.createElement("canvas");
    src.width = img.naturalWidth || img.width;
    src.height = img.naturalHeight || img.height;
    var ctx = src.getContext("2d");
    ctx.drawImage(img, 0, 0);
    if (applyCutout && assetType === "template") { return applyPaperKeyOut(src); }
    if (applyCutout && assetType === "prop") { applyFloodFillWhiteToAlpha(ctx, src.width, src.height, 240); }
    return src;
  }

  /* HD-only local SHA-256 verification against app/version.json (zero uploads!). */
  async function sha256Hex(bytes) {
    var digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  function setStatusEl(el, message, tone) {
    el.textContent = message;
    el.className = "nb-status" + (tone ? " " + tone : "");
  }

  function applyGateView() {
    var gate = byId("nb-gate");
    var ws = byId("nb-workspace");
    var badge = byId("nb-hd-badge");
    var lockBtn = byId("nb-lock-hd");
    gate.hidden = state.unlocked;
    ws.hidden = !state.unlocked;
    badge.hidden = !state.unlocked;
    lockBtn.hidden = !state.unlocked;
    if (state.unlocked && state.hdReceipt) {
      badge.textContent = "HD Verified · v" + state.hdReceipt.version + " · " + state.hdReceipt.sha16.slice(0, 8);
    }
  }

  async function verifyHdFile(file) {
    var st = byId("nb-gate-status");
    if (!file) { return; }
    setStatusEl(st, "Loading release checksums from app/version.json...", "busy");
    var facts;
    try {
      var res = await fetch("app/version.json", { cache: "no-store" });
      if (!res.ok) { throw new Error("Could not load app/version.json"); }
      facts = await res.json();
    } catch (err) {
      setStatusEl(st, "Could not fetch app/version.json to verify your HD file. Reload and retry.", "err");
      return;
    }

    var hdList = [];
    if (facts.hdSizeBytes && facts.hdSha256) {
      hdList.push({ version: facts.version || "0.9.4", size: facts.hdSizeBytes, sha256: facts.hdSha256 });
    }
    if (Array.isArray(facts.allowedHd)) {
      for (var i = 0; i < facts.allowedHd.length; i++) {
        var r = facts.allowedHd[i];
        if (r && r.size && /^[0-9a-f]{64}$/.test(r.sha256 || "")) { hdList.push(r); }
      }
    }
    var sdList = [];
    if (facts.size && facts.sha256) {
      sdList.push({ version: facts.version || "0.9.4", size: facts.size, sha256: facts.sha256 });
    }
    if (Array.isArray(facts.knownSd)) {
      for (var j = 0; j < facts.knownSd.length; j++) {
        var s = facts.knownSd[j];
        if (s && s.size && /^[0-9a-f]{64}$/.test(s.sha256 || "")) { sdList.push(s); }
      }
    }
    var zipList = [];
    if (Array.isArray(facts.hdZips)) {
      for (var k = 0; k < facts.hdZips.length; k++) {
        if (facts.hdZips[k] && facts.hdZips[k].size && /^[0-9a-f]{64}$/.test(facts.hdZips[k].sha256 || "")) {
          zipList.push(facts.hdZips[k]);
        }
      }
    }

    setStatusEl(st, "Hashing " + file.name + " locally on your computer...", "busy");
    var bytes, digest;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
      digest = await sha256Hex(bytes);
    } catch (err) {
      setStatusEl(st, "Could not read that file locally. Save it to disk and try again.", "err");
      return;
    }

    var isSd = sdList.some(function (x) { return x.size === bytes.length && x.sha256 === digest; });
    if (isSd) {
      setStatusEl(st, "This file is Free SD, not Supporter HD. Nano Banana Studio requires Supporter HD — compare editions below or select your HD APK/ZIP.", "err");
      return;
    }
    var matchedHd = null;
    for (var m = 0; m < hdList.length; m++) {
      if (hdList[m].size === bytes.length && hdList[m].sha256 === digest) { matchedHd = hdList[m]; break; }
    }
    if (!matchedHd) {
      for (var z = 0; z < zipList.length; z++) {
        if (zipList[z].size === bytes.length && zipList[z].sha256 === digest) { matchedHd = zipList[z]; break; }
      }
    }
    if (!matchedHd) {
      setStatusEl(st, "That file does not match a known Supporter HD release checksum. Pick your original Supporter HD ZIP or APK.", "err");
      return;
    }

    state.hdReceipt = {
      edition: "hd",
      version: String(matchedHd.version || facts.version || "HD"),
      sha16: digest.slice(0, 16),
      verifiedAt: Date.now()
    };
    state.unlocked = true;
    await dbPut(STORE_META, { key: "hdReceipt", value: state.hdReceipt });
    applyGateView();
    setStatusEl(byId("nb-status"), "Supporter HD verified locally (v" + state.hdReceipt.version + "). Studio unlocked!", "ok");
  }

  /* Composer UI rendering. */
  function renderModChips(containerId, list, activeId, onPick) {
    var wrap = byId(containerId);
    wrap.replaceChildren();
    for (var i = 0; i < list.length; i++) {
      (function (opt) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nb-chip sm";
        btn.textContent = opt.label;
        btn.setAttribute("aria-pressed", String(opt.id === activeId));
        btn.addEventListener("click", function () { onPick(opt.id); });
        wrap.appendChild(btn);
      })(list[i]);
    }
  }

  function renderPresets(assetType) {
    var wrap = byId("nb-presets");
    wrap.replaceChildren();
    var presets = ASSET_SPECS[assetType].presets;
    for (var i = 0; i < presets.length; i++) {
      (function (preset) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nb-chip";
        btn.textContent = preset.name;
        btn.addEventListener("click", function () {
          byId("nb-prompt").value = preset.prompt;
          byId("nb-title").value = preset.name;
          byId("nb-filename").value = preset.file;
          byId("nb-tags").value = preset.tags || "";
          refreshPreviews();
        });
        wrap.appendChild(btn);
      })(presets[i]);
    }
  }

  function refreshDoctor(rawPrompt) {
    // Score the subject TOGETHER with selected mood/style/surface modifiers so active chips count honestly!
    var m = findById(MOODS, state.mood);
    var st = findById(STYLES, state.style);
    var sf = findById(SURFACES, state.surface);
    var scoredText = [rawPrompt, m && m.phrase, st && st.phrase, sf && sf.phrase].filter(Boolean).join(", ");
    var res = scorePrompt(scoredText, state.assetType);
    byId("nb-score-num").textContent = res.score + " / 100";
    var fill = byId("nb-score-fill");
    fill.style.width = res.score + "%";
    fill.style.background = res.score >= 85 ? "#2f9e8f" : res.score >= 55 ? "#ffc43d" : "#ff5c39";
    var tipsEl = byId("nb-doc-tips");
    tipsEl.replaceChildren();
    var added = 0;
    for (var i = 0; i < res.warnings.length; i++) {
      var wl = document.createElement("li");
      wl.className = "warn";
      wl.textContent = "Conflict: " + res.warnings[i];
      tipsEl.appendChild(wl);
      added++;
    }
    for (var j = 0; j < res.tips.length; j++) {
      var tl = document.createElement("li");
      tl.textContent = res.tips[j];
      tipsEl.appendChild(tl);
      added++;
    }
    if (!added) {
      var ok = document.createElement("li");
      ok.textContent = "IQ100 ready — crisp framing, lighting/material detail, and zero conflicts.";
      tipsEl.appendChild(ok);
    }
    return res;
  }

  function refreshPreviews() {
    var spec = ASSET_SPECS[state.assetType];
    var rawPrompt = byId("nb-prompt").value.trim() || spec.presets[0].prompt;
    var model = byId("nb-model").value;
    var fallback = byId("nb-fallback").value;
    var filename = byId("nb-filename").value;
    var negative = byId("nb-negative").value;

    refreshDoctor(rawPrompt);
    byId("nb-full-prompt").textContent = buildPrompt(rawPrompt, state.assetType, state.mood, state.style, state.surface, negative);
    byId("nb-cli").textContent = buildCliCommand(state.assetType, rawPrompt, filename, model, fallback, state.mood, state.style, state.surface, negative);
    byId("nb-meta-type").textContent = "Type: " + spec.label;
    byId("nb-meta-aspect").textContent = "Ratio: " + (model === DEFAULT_MODEL ? spec.aspect : "model default");
  }

  function selectType(assetType, loadDefaultPreset) {
    var spec = ASSET_SPECS[assetType];
    if (!spec) { return; }
    state.assetType = assetType;
    var btns = document.querySelectorAll("#nb-types .nb-type");
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute("aria-pressed", String(btns[i].dataset.type === assetType));
    }
    byId("nb-type-note").textContent = spec.note;
    byId("nb-cutout-label").textContent = spec.cutoutLabel;
    var cutout = byId("nb-cutout");
    var opaque = isOpaqueType(assetType);
    cutout.disabled = opaque;
    cutout.checked = !opaque;
    var box = byId("nb-preview-box");
    box.className = "nb-preview-box" + (spec.previewMode === "dark" ? " mode-dark" : spec.previewMode === "photo" ? " mode-photo" : "");
    renderPresets(assetType);
    if (loadDefaultPreset || !byId("nb-prompt").value.trim()) {
      byId("nb-prompt").value = spec.presets[0].prompt;
      byId("nb-title").value = spec.presets[0].name;
      byId("nb-filename").value = spec.presets[0].file;
      byId("nb-tags").value = spec.presets[0].tags || "";
    }
    refreshPreviews();
  }

  function updateCanvasFromState() {
    if (!state.lastImage) { return; }
    var outCanvas = drawResult(state.lastImage, state.assetType, byId("nb-cutout").checked);
    var preview = byId("nb-canvas");
    preview.width = outCanvas.width;
    preview.height = outCanvas.height;
    preview.getContext("2d").drawImage(outCanvas, 0, 0);
    preview.hidden = false;
    byId("nb-empty").hidden = true;
    byId("nb-meta-size").textContent = "Size: " + outCanvas.width + " x " + outCanvas.height + " PNG";
    byId("nb-download").disabled = false;
    try { state.lastDataUrl = outCanvas.toDataURL("image/png"); } catch (err) { state.lastDataUrl = ""; }
  }

  function clearCanvas() {
    state.lastImage = null;
    state.lastDataUrl = "";
    var preview = byId("nb-canvas");
    preview.hidden = true;
    byId("nb-empty").hidden = false;
    byId("nb-meta-size").textContent = "Size: —";
    byId("nb-download").disabled = true;
  }

  function parseTags(str) {
    return String(str || "").split(",").map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean);
  }

  async function pushHistory(compiled) {
    var clean = stripKeyLike(compiled);
    state.history = [clean].concat(state.history.filter(function (h) { return h !== clean; })).slice(0, 20);
    await saveMeta();
    renderHistory();
  }

  async function addItemToLibrary(opts) {
    var item = sanitizeForStorage(opts);
    state.items.push(item);
    await dbPut(STORE_ITEMS, item);
    renderLibrary();
    renderPackTree();
    return item;
  }

  /* Organizer rendering. */
  function renderCollectionSelects() {
    var targetSel = byId("nb-active-col");
    var editSel = byId("nb-ed-col");
    var prevT = state.saveTargetCol;
    targetSel.replaceChildren();
    editSel.replaceChildren();
    for (var i = 0; i < state.collections.length; i++) {
      var c = state.collections[i];
      var o1 = document.createElement("option"); o1.value = c.id; o1.textContent = c.name; targetSel.appendChild(o1);
      var o2 = document.createElement("option"); o2.value = c.id; o2.textContent = c.name; editSel.appendChild(o2);
    }
    if (!findById(state.collections, prevT)) { state.saveTargetCol = state.collections[0].id; }
    targetSel.value = state.saveTargetCol;
  }

  function renderSmartAndCollections() {
    byId("nb-count-badge").textContent = String(state.items.length);
    var smartWrap = byId("nb-smart-views");
    smartWrap.replaceChildren();
    var smarts = [
      { id: "all", label: "All items", count: state.items.length },
      { id: "fav", label: "★ Favorites", count: state.items.filter(function (x) { return x.favorite; }).length },
      { id: "png", label: "With PNG", count: state.items.filter(function (x) { return Boolean(x.dataUrl); }).length },
      { id: "prompt", label: "Prompts only", count: state.items.filter(function (x) { return !x.dataUrl; }).length }
    ];
    for (var i = 0; i < smarts.length; i++) {
      (function (s) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "nb-col-btn";
        b.setAttribute("aria-pressed", String(state.activeCol === s.id));
        var l = document.createElement("span"); l.textContent = s.label;
        var n = document.createElement("span"); n.textContent = String(s.count);
        b.appendChild(l); b.appendChild(n);
        b.addEventListener("click", function () { state.activeCol = s.id; renderLibrary(); });
        smartWrap.appendChild(b);
      })(smarts[i]);
    }

    var colWrap = byId("nb-col-list");
    colWrap.replaceChildren();
    for (var j = 0; j < state.collections.length; j++) {
      (function (col) {
        var cnt = state.items.filter(function (x) { return x.collectionId === col.id; }).length;
        var b = document.createElement("button");
        b.type = "button"; b.className = "nb-col-btn";
        b.setAttribute("aria-pressed", String(state.activeCol === col.id));
        var l = document.createElement("span"); l.textContent = col.name;
        var n = document.createElement("span"); n.textContent = String(cnt);
        b.appendChild(l); b.appendChild(n);
        b.addEventListener("click", function () {
          state.activeCol = col.id;
          state.saveTargetCol = col.id;
          renderLibrary();
        });
        colWrap.appendChild(b);
      })(state.collections[j]);
    }
    renderCollectionSelects();
  }

  function filteredItems() {
    var q = byId("nb-lib-search").value.trim().toLowerCase();
    var tFilter = byId("nb-lib-type").value;
    var sort = byId("nb-lib-sort").value;
    var out = state.items.filter(function (it) {
      if (state.activeCol === "fav" && !it.favorite) { return false; }
      if (state.activeCol === "png" && !it.dataUrl) { return false; }
      if (state.activeCol === "prompt" && it.dataUrl) { return false; }
      if (state.activeCol !== "all" && state.activeCol !== "fav" && state.activeCol !== "png" && state.activeCol !== "prompt" && it.collectionId !== state.activeCol) { return false; }
      if (tFilter !== "all" && it.type !== tFilter) { return false; }
      if (q) {
        var hay = [it.title, it.subject, it.filename, it.notes, it.type, it.tags.join(" ")].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) { return false; }
      }
      return true;
    });
    out.sort(function (a, b) {
      if (sort === "newest") { return b.createdAt - a.createdAt; }
      if (sort === "score") { return b.score - a.score; }
      if (sort === "name") { return a.title.localeCompare(b.title); }
      return a.order - b.order;
    });
    return out;
  }

  function loadItemIntoComposer(it) {
    selectType(it.type, false);
    byId("nb-prompt").value = it.subject;
    byId("nb-title").value = it.title;
    byId("nb-filename").value = it.filename;
    byId("nb-tags").value = it.tags.join(", ");
    byId("nb-negative").value = it.negative;
    state.mood = it.mood;
    state.style = it.style;
    state.surface = it.surface;
    syncModChipGroups();
    refreshPreviews();
    switchTab("compose");
    setStatusEl(byId("nb-status"), "Loaded \"" + it.title + "\" into Composer for remixing.", "ok");
  }

  function openEditDialog(it) {
    state.editingId = it.id;
    renderCollectionSelects();
    byId("nb-ed-title").value = it.title;
    byId("nb-ed-file").value = it.filename;
    byId("nb-ed-col").value = findById(state.collections, it.collectionId) ? it.collectionId : state.collections[0].id;
    byId("nb-ed-tags").value = it.tags.join(", ");
    byId("nb-ed-notes").value = it.notes;
    byId("nb-edit-dialog").showModal();
  }

  function renderLibrary() {
    renderSmartAndCollections();
    var grid = byId("nb-org-grid");
    grid.replaceChildren();
    var list = filteredItems();
    byId("nb-lib-status").textContent = "Showing " + list.length + " of " + state.items.length + " item(s) (stored locally on this computer).";
    if (!list.length) {
      var empty = document.createElement("div");
      empty.className = "nb-card";
      empty.textContent = "No items here yet. Save a prompt, generate an image, click +3 Variations, or import a Library JSON.";
      grid.appendChild(empty);
      return;
    }
    for (var i = 0; i < list.length; i++) {
      (function (it, idx) {
        var spec = ASSET_SPECS[it.type] || ASSET_SPECS.template;
        var card = document.createElement("article");
        card.className = "nb-item";
        var thumb = document.createElement("div");
        thumb.className = "nb-item-thumb" + (spec.previewMode === "dark" ? " mode-dark" : spec.previewMode === "photo" ? " mode-photo" : "");
        if (it.dataUrl) {
          var img = document.createElement("img");
          img.src = it.dataUrl;
          img.alt = it.title;
          thumb.appendChild(img);
        } else {
          var ph = document.createElement("span");
          ph.className = "nb-item-placeholder";
          ph.textContent = spec.folder + "/" + it.filename;
          thumb.appendChild(ph);
        }
        card.appendChild(thumb);

        var body = document.createElement("div");
        body.className = "nb-item-body";
        var head = document.createElement("div"); head.className = "nb-item-head";
        var title = document.createElement("div"); title.className = "nb-item-title"; title.textContent = it.title;
        var star = document.createElement("button"); star.type = "button"; star.className = "nb-btn-sm";
        star.textContent = it.favorite ? "★" : "☆";
        star.setAttribute("aria-label", it.favorite ? "Remove favorite" : "Add favorite");
        star.addEventListener("click", async function () {
          it.favorite = !it.favorite;
          await dbPut(STORE_ITEMS, it);
          renderLibrary();
        });
        head.appendChild(title); head.appendChild(star); body.appendChild(head);

        var sub = document.createElement("div"); sub.className = "nb-item-sub";
        sub.textContent = spec.label + " · IQ " + it.score + " · " + it.filename;
        body.appendChild(sub);

        var pr = document.createElement("div"); pr.className = "nb-item-prompt"; pr.textContent = it.subject;
        body.appendChild(pr);

        if (it.tags.length) {
          var tw = document.createElement("div"); tw.className = "nb-item-tags";
          for (var t = 0; t < it.tags.length; t++) {
            var tg = document.createElement("span"); tg.className = "nb-tag"; tg.textContent = "#" + it.tags[t];
            tw.appendChild(tg);
          }
          body.appendChild(tw);
        }

        var acts = document.createElement("div"); acts.className = "nb-item-acts";
        var bRemix = document.createElement("button"); bRemix.type = "button"; bRemix.className = "nb-btn-sm teal"; bRemix.textContent = "Remix";
        bRemix.addEventListener("click", function () { loadItemIntoComposer(it); });
        var bEdit = document.createElement("button"); bEdit.type = "button"; bEdit.className = "nb-btn-sm"; bEdit.textContent = "Edit";
        bEdit.addEventListener("click", function () { openEditDialog(it); });
        var bCli = document.createElement("button"); bCli.type = "button"; bCli.className = "nb-btn-sm"; bCli.textContent = "CLI";
        bCli.addEventListener("click", function () {
          copyText(buildCliCommand(it.type, it.subject, it.filename, DEFAULT_MODEL, FALLBACK_MODEL, it.mood, it.style, it.surface, it.negative), "CLI for " + it.title, byId("nb-lib-status"));
        });
        acts.appendChild(bRemix); acts.appendChild(bEdit); acts.appendChild(bCli);
        if (it.dataUrl) {
          var bDl = document.createElement("a"); bDl.className = "nb-btn-sm"; bDl.textContent = "PNG";
          bDl.href = it.dataUrl; bDl.download = it.filename; bDl.style.textDecoration = "none";
          acts.appendChild(bDl);
        }
        if (idx > 0) {
          var bUp = document.createElement("button"); bUp.type = "button"; bUp.className = "nb-btn-sm"; bUp.textContent = "↑";
          bUp.addEventListener("click", async function () {
            var prev = list[idx - 1];
            var tmp = it.order; it.order = prev.order; prev.order = tmp;
            if (it.order === prev.order) { it.order -= 1; }
            await dbPut(STORE_ITEMS, it); await dbPut(STORE_ITEMS, prev); renderLibrary();
          });
          acts.appendChild(bUp);
        }
        if (idx + 1 < list.length) {
          var bDn = document.createElement("button"); bDn.type = "button"; bDn.className = "nb-btn-sm"; bDn.textContent = "↓";
          bDn.addEventListener("click", async function () {
            var next = list[idx + 1];
            var tmp = it.order; it.order = next.order; next.order = tmp;
            if (it.order === next.order) { it.order += 1; }
            await dbPut(STORE_ITEMS, it); await dbPut(STORE_ITEMS, next); renderLibrary();
          });
          acts.appendChild(bDn);
        }
        var bDel = document.createElement("button"); bDel.type = "button"; bDel.className = "nb-btn-sm danger"; bDel.textContent = "Delete";
        bDel.addEventListener("click", async function () {
          state.items = state.items.filter(function (x) { return x.id !== it.id; });
          await dbDelete(STORE_ITEMS, it.id);
          renderLibrary(); renderPackTree();
        });
        acts.appendChild(bDel);
        body.appendChild(acts);
        card.appendChild(body);
        grid.appendChild(card);
      })(list[i], i);
    }
  }

  function renderPackTree() {
    var wrap = byId("nb-pack-tree");
    wrap.replaceChildren();
    var target = (state.activeCol.indexOf("col_") === 0) ? state.items.filter(function (x) { return x.collectionId === state.activeCol; }) : state.items;
    var types = Object.keys(ASSET_SPECS);
    for (var i = 0; i < types.length; i++) {
      var k = types[i], spec = ASSET_SPECS[k];
      var subset = target.filter(function (x) { return x.type === k; });
      var box = document.createElement("div"); box.className = "nb-folder";
      var h = document.createElement("h4");
      var s1 = document.createElement("span"); s1.textContent = "assets/graffiti/" + spec.folder + "/";
      var s2 = document.createElement("span"); s2.textContent = String(subset.length);
      h.appendChild(s1); h.appendChild(s2); box.appendChild(h);
      var ul = document.createElement("ul");
      if (!subset.length) {
        var li0 = document.createElement("li"); li0.textContent = "(empty)"; ul.appendChild(li0);
      } else {
        for (var j = 0; j < subset.length; j++) {
          var li = document.createElement("li");
          li.textContent = subset[j].filename + " — " + subset[j].title + (subset[j].dataUrl ? " [PNG]" : " [prompt]");
          ul.appendChild(li);
        }
      }
      box.appendChild(ul);
      wrap.appendChild(box);
    }
  }

  function renderHistory() {
    var wrap = byId("nb-hist-list");
    wrap.replaceChildren();
    if (!state.history.length) {
      var p = document.createElement("p"); p.className = "small"; p.textContent = "No compiled prompts yet in this browser.";
      wrap.appendChild(p); return;
    }
    for (var i = 0; i < state.history.length; i++) {
      (function (txt) {
        var b = document.createElement("button"); b.type = "button"; b.className = "nb-hist-btn";
        b.textContent = txt.length > 180 ? txt.slice(0, 180) + "…" : txt;
        b.addEventListener("click", function () {
          switchTab("compose");
          copyText(txt, "History prompt", byId("nb-status"));
        });
        wrap.appendChild(b);
      })(state.history[i]);
    }
  }

  function switchTab(name) {
    var tabs = document.querySelectorAll(".nb-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute("aria-selected", String(tabs[i].dataset.tab === name));
    }
    byId("tab-compose").hidden = name !== "compose";
    byId("tab-library").hidden = name !== "library";
    byId("tab-pack").hidden = name !== "pack";
    if (name === "library") { renderLibrary(); }
    if (name === "pack") { renderPackTree(); renderHistory(); }
  }

  function syncModChipGroups() {
    renderModChips("nb-mods-mood", MOODS, state.mood, function (id) { state.mood = id; syncModChipGroups(); refreshPreviews(); });
    renderModChips("nb-mods-style", STYLES, state.style, function (id) { state.style = id; syncModChipGroups(); refreshPreviews(); });
    renderModChips("nb-mods-surface", SURFACES, state.surface, function (id) { state.surface = id; syncModChipGroups(); refreshPreviews(); });
  }

  async function copyText(text, label, statusEl) {
    var el = statusEl || byId("nb-copy-status");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        el.textContent = label + " copied.";
        return;
      }
    } catch (err) { /* manual fallback */ }
    el.textContent = "Clipboard unavailable here — select and copy manually.";
  }

  function downloadJson(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2) + "\n"], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a"); a.href = url; a.download = filename; a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function revokeDownloadUrl() {
    if (state.downloadUrl) { URL.revokeObjectURL(state.downloadUrl); state.downloadUrl = ""; }
  }

  async function requestImage(prompt, apiKey, model, fallback, assetType) {
    var models = fallback && fallback !== model ? [model, fallback] : [model];
    for (var i = 0; i < models.length; i++) {
      var activeModel = models[i];
      var response = await fetch(buildEndpoint(activeModel), {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: { "Content-Type": "application/json; charset=UTF-8", "x-goog-api-key": apiKey },
        body: buildPayload(prompt, activeModel, assetType)
      });
      if (!response.ok) {
        if (response.status === 503 && i + 1 < models.length) {
          setStatusEl(byId("nb-status"), activeModel + " is at capacity. Retrying with " + models[i + 1] + "...", "busy");
          continue;
        }
        throw new Error("Google Gemini returned HTTP " + response.status + " from " + activeModel);
      }
      var text = await response.text();
      if (text.length > MAX_RESPONSE_BYTES) { throw new Error("Gemini returned an oversize response"); }
      var parsed = JSON.parse(text);
      return { image: extractImage(parsed), model: activeModel };
    }
    throw new Error("Image generation failed");
  }

  async function handleLocalImage(file) {
    if (!file || !file.type || file.type.indexOf("image/") !== 0) {
      setStatusEl(byId("nb-status"), "Pick a PNG, JPG, or WEBP image file.", "err"); return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setStatusEl(byId("nb-status"), "Image is larger than 12 MB — resize first.", "err"); return;
    }
    var reader = new FileReader();
    reader.onload = async function () {
      try {
        state.lastImage = await loadImageFromSrc(String(reader.result));
        if (!byId("nb-filename").value) { byId("nb-filename").value = sanitizeFilename(file.name, "local.png"); }
        updateCanvasFromState();
        setStatusEl(byId("nb-status"), "Loaded " + file.name + " locally. Toggle auto-cutout, Download PNG, or Save to Library.", "ok");
      } catch (err) {
        setStatusEl(byId("nb-status"), err.message || "Could not process local image", "err");
      }
    };
    reader.readAsDataURL(file);
  }

  async function init() {
    await loadPersisted();
    applyGateView();

    // Gate events
    var hdInput = byId("nb-hd-file");
    hdInput.addEventListener("change", function () { if (hdInput.files && hdInput.files[0]) { verifyHdFile(hdInput.files[0]); } });
    var drop = byId("nb-hd-drop");
    drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("drag"); });
    drop.addEventListener("dragleave", function () { drop.classList.remove("drag"); });
    drop.addEventListener("drop", function (e) {
      e.preventDefault(); drop.classList.remove("drag");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) { verifyHdFile(e.dataTransfer.files[0]); }
    });
    byId("nb-lock-hd").addEventListener("click", async function () {
      state.unlocked = false; state.hdReceipt = null;
      await dbDelete(STORE_META, "hdReceipt");
      applyGateView();
      setStatusEl(byId("nb-gate-status"), "Locked. Select a Supporter HD APK or Shop ZIP to unlock again.");
    });

    // Tabs
    var tabBtns = document.querySelectorAll(".nb-tab");
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].addEventListener("click", function () { switchTab(this.dataset.tab); });
    }
    byId("nb-active-col").addEventListener("change", function () { state.saveTargetCol = this.value; });

    // Types & Composer
    var typeBtns = document.querySelectorAll("#nb-types .nb-type");
    for (var j = 0; j < typeBtns.length; j++) {
      typeBtns[j].addEventListener("click", function () { selectType(this.dataset.type, true); });
    }
    ["nb-prompt", "nb-filename", "nb-negative"].forEach(function (id) { byId(id).addEventListener("input", refreshPreviews); });
    ["nb-model", "nb-fallback"].forEach(function (id) { byId(id).addEventListener("change", refreshPreviews); });
    byId("nb-boost").addEventListener("click", function () {
      var res = scorePrompt(byId("nb-prompt").value, state.assetType);
      byId("nb-prompt").value = res.boosted;
      if (!state.mood && state.assetType === "location") { state.mood = "blue_hour"; }
      if (!state.style && state.assetType === "template") { state.style = "bold_stencil"; }
      if (!state.style && state.assetType === "location") { state.style = "photoreal_35mm"; }
      syncModChipGroups();
      refreshPreviews();
      setStatusEl(byId("nb-status"), "Prompt boosted to IQ100 framing & guardrails.", "ok");
    });

    byId("nb-cutout").addEventListener("change", function () {
      try { updateCanvasFromState(); } catch (err) { setStatusEl(byId("nb-status"), err.message, "err"); }
    });
    byId("nb-toggle-key").addEventListener("click", function () {
      var input = byId("nb-api-key"), show = input.type === "password";
      input.type = show ? "text" : "password";
      this.textContent = show ? "Hide" : "Show";
      this.setAttribute("aria-pressed", String(show));
    });
    byId("nb-clear-key").addEventListener("click", function () {
      var input = byId("nb-api-key");
      input.value = ""; input.type = "password";
      byId("nb-toggle-key").textContent = "Show";
      byId("nb-toggle-key").setAttribute("aria-pressed", "false");
      setStatusEl(byId("nb-status"), "API key cleared from RAM.", "ok");
    });
    byId("nb-copy-cli").addEventListener("click", function () { copyText(byId("nb-cli").textContent, "Offline CLI command"); });
    byId("nb-copy-prompt").addEventListener("click", function () { copyText(byId("nb-full-prompt").textContent, "Full prompt"); });

    // Local image drop/upload
    var localImg = byId("nb-local-img");
    localImg.addEventListener("change", function () { if (localImg.files && localImg.files[0]) { handleLocalImage(localImg.files[0]); } });
    var pbox = byId("nb-preview-box");
    pbox.addEventListener("dragover", function (e) { e.preventDefault(); pbox.classList.add("drag"); });
    pbox.addEventListener("dragleave", function () { pbox.classList.remove("drag"); });
    pbox.addEventListener("drop", function (e) {
      e.preventDefault(); pbox.classList.remove("drag");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) { handleLocalImage(e.dataTransfer.files[0]); }
    });
    byId("nb-clear-canvas").addEventListener("click", clearCanvas);

    // Save current item to Library
    byId("nb-save-item").addEventListener("click", async function () {
      if (!state.unlocked) { return; }
      var raw = byId("nb-prompt").value.trim();
      if (!raw) { setStatusEl(byId("nb-status"), "Enter a subject prompt before saving.", "err"); return; }
      var spec = ASSET_SPECS[state.assetType];
      var sc = refreshDoctor(raw).score;
      var saved = await addItemToLibrary({
        title: byId("nb-title").value.trim() || spec.presets[0].name,
        type: state.assetType,
        subject: raw,
        mood: state.mood,
        style: state.style,
        surface: state.surface,
        negative: byId("nb-negative").value.trim(),
        filename: sanitizeFilename(byId("nb-filename").value, spec.filename),
        collectionId: state.saveTargetCol,
        tags: parseTags(byId("nb-tags").value),
        score: sc,
        dataUrl: state.lastDataUrl
      });
      await pushHistory(saved.compiledPrompt);
      setStatusEl(byId("nb-status"), "Saved \"" + saved.title + "\" to your Library" + (saved.dataUrl ? " (with PNG)." : " (prompt recipe)."), "ok");
    });

    // +3 Smart Variations into Queue
    byId("nb-queue-vars").addEventListener("click", async function () {
      if (!state.unlocked) { return; }
      var raw = byId("nb-prompt").value.trim();
      if (!raw) { setStatusEl(byId("nb-status"), "Enter a subject prompt first.", "err"); return; }
      var spec = ASSET_SPECS[state.assetType];
      var baseName = sanitizeFilename(byId("nb-filename").value, spec.filename).replace(/\.png$/i, "");
      var baseTitle = byId("nb-title").value.trim() || spec.label;
      var recipes = state.assetType === "location"
        ? [{ label: "Golden", mood: "golden_hour", surf: "dry_concrete" }, { label: "Neon Rain", mood: "rainy_neon", surf: "wet_asphalt" }, { label: "Dawn Fog", mood: "dawn_fog", surf: "frost_mist" }]
        : state.assetType === "template"
          ? [{ label: "Vector", style: "bold_stencil" }, { label: "Woodblock", style: "woodblock" }, { label: "Risograph", style: "risograph" }]
          : [{ label: "Clean", mood: "overcast", surf: "dry_concrete" }, { label: "Weathered", mood: "hard_rim", surf: "rusted_steel" }, { label: "90s Film", style: "analog_90s", surf: "mossy_stone" }];
      for (var v = 0; v < recipes.length; v++) {
        var r = recipes[v];
        await addItemToLibrary({
          title: baseTitle + " · " + r.label,
          type: state.assetType,
          subject: raw,
          mood: r.mood || state.mood,
          style: r.style || state.style,
          surface: r.surf || state.surface,
          negative: byId("nb-negative").value.trim(),
          filename: baseName + "_" + r.label.toLowerCase().replace(/[^a-z0-9]+/g, "_") + ".png",
          collectionId: "col_queue",
          tags: parseTags(byId("nb-tags").value).concat(["variation"]),
          score: scorePrompt([raw, (findById(MOODS, r.mood || state.mood) || {}).phrase, (findById(STYLES, r.style || state.style) || {}).phrase, (findById(SURFACES, r.surf || state.surface) || {}).phrase].filter(Boolean).join(", "), state.assetType).score
        });
      }
      setStatusEl(byId("nb-status"), "Queued 3 smart variations into \"Queued\". Open Library & Organizer to edit or export.", "ok");
    });

    byId("nb-download").addEventListener("click", function () {
      var canvas = byId("nb-canvas");
      if (canvas.hidden) { return; }
      var outName = sanitizeFilename(byId("nb-filename").value, ASSET_SPECS[state.assetType].filename);
      canvas.toBlob(function (blob) {
        if (!blob) { setStatusEl(byId("nb-status"), "Could not encode PNG.", "err"); return; }
        revokeDownloadUrl();
        state.downloadUrl = URL.createObjectURL(blob);
        var a = document.createElement("a"); a.href = state.downloadUrl; a.download = outName; a.click();
        setTimeout(revokeDownloadUrl, 2000);
        setStatusEl(byId("nb-status"), "Saved " + outName + " locally (" + canvas.width + " x " + canvas.height + " PNG).", "ok");
      }, "image/png");
    });

    byId("nb-generate").addEventListener("click", async function () {
      if (!state.unlocked) { setStatusEl(byId("nb-status"), "Verify your Supporter HD file first.", "err"); return; }
      var btn = this;
      var apiKey = byId("nb-api-key").value.trim();
      var rawPrompt = byId("nb-prompt").value.trim();
      var model = byId("nb-model").value;
      var fallback = byId("nb-fallback").value;
      if (!rawPrompt) { setStatusEl(byId("nb-status"), "Enter a subject prompt or pick a starter blueprint first.", "err"); return; }
      if (!apiKey) { setStatusEl(byId("nb-status"), "No API key entered. Paste your own Gemini key above, or copy the offline --ask-key CLI command.", "err"); return; }
      if (!/^[!-~]{1,2048}$/.test(apiKey)) { setStatusEl(byId("nb-status"), "That API key contains unexpected whitespace or characters.", "err"); return; }
      var fullPrompt = buildPrompt(rawPrompt, state.assetType, state.mood, state.style, state.surface, byId("nb-negative").value);
      btn.disabled = true;
      setStatusEl(byId("nb-status"), "Sending directly to Google Gemini (" + model + ")...", "busy");
      try {
        var result = await requestImage(fullPrompt, apiKey, model, fallback, state.assetType);
        state.lastImage = await loadImageFromSrc("data:" + result.image.mime + ";base64," + result.image.data);
        updateCanvasFromState();
        await pushHistory(fullPrompt);
        if (byId("nb-autosave").checked) {
          await addItemToLibrary({
            title: byId("nb-title").value.trim() || ASSET_SPECS[state.assetType].presets[0].name,
            type: state.assetType,
            subject: rawPrompt,
            mood: state.mood,
            style: state.style,
            surface: state.surface,
            negative: byId("nb-negative").value.trim(),
            filename: sanitizeFilename(byId("nb-filename").value, ASSET_SPECS[state.assetType].filename),
            collectionId: state.saveTargetCol,
            tags: parseTags(byId("nb-tags").value),
            score: scorePrompt(rawPrompt, state.assetType).score,
            dataUrl: state.lastDataUrl
          });
        }
        var canvas = byId("nb-canvas");
        setStatusEl(byId("nb-status"), "Ready (" + canvas.width + " x " + canvas.height + " PNG from " + result.model + ").", "ok");
      } catch (err) {
        var msg = (err && err.message) ? err.message : "Image request failed";
        setStatusEl(byId("nb-status"), msg.split(apiKey).join("[redacted]"), "err");
      } finally {
        btn.disabled = false;
      }
    });

    // Organizer controls
    byId("nb-lib-search").addEventListener("input", renderLibrary);
    byId("nb-lib-type").addEventListener("change", renderLibrary);
    byId("nb-lib-sort").addEventListener("change", renderLibrary);
    byId("nb-add-col").addEventListener("click", async function () {
      var name = byId("nb-new-col").value.trim();
      if (!name) { return; }
      var col = { id: uid("col"), name: name.slice(0, 40) };
      state.collections.push(col);
      state.activeCol = col.id;
      state.saveTargetCol = col.id;
      byId("nb-new-col").value = "";
      await saveMeta(); renderLibrary();
    });
    byId("nb-rename-col").addEventListener("click", async function () {
      var col = findById(state.collections, state.activeCol);
      if (!col) { return; }
      var next = prompt("Rename collection:", col.name);
      if (next && next.trim()) { col.name = next.trim().slice(0, 40); await saveMeta(); renderLibrary(); }
    });
    byId("nb-delete-col").addEventListener("click", async function () {
      if (state.collections.length <= 1) { return; }
      var col = findById(state.collections, state.activeCol);
      if (!col || !confirm("Delete folder \"" + col.name + "\"? Items move to Inbox.")) { return; }
      state.collections = state.collections.filter(function (c) { return c.id !== col.id; });
      var fallbackId = state.collections[0].id;
      for (var m = 0; m < state.items.length; m++) {
        if (state.items[m].collectionId === col.id) {
          state.items[m].collectionId = fallbackId;
          await dbPut(STORE_ITEMS, state.items[m]);
        }
      }
      state.activeCol = "all"; state.saveTargetCol = fallbackId;
      await saveMeta(); renderLibrary(); renderPackTree();
    });
    byId("nb-copy-col-cli").addEventListener("click", function () {
      var list = filteredItems();
      var cmds = list.map(function (it) { return buildCliCommand(it.type, it.subject, it.filename, DEFAULT_MODEL, FALLBACK_MODEL, it.mood, it.style, it.surface, it.negative); });
      copyText(cmds.join("\n"), list.length + " CLI command(s)", byId("nb-lib-status"));
    });
    byId("nb-export-lib").addEventListener("click", function () {
      downloadJson({ schema: 2, app: "burner-school-nano-banana-hd", exportedAt: new Date().toISOString(), collections: state.collections, items: state.items.map(sanitizeForStorage) }, "nano-banana-library.json");
      byId("nb-lib-status").textContent = "Exported nano-banana-library.json (zero API keys included).";
    });
    byId("nb-import-lib").addEventListener("change", function () {
      var file = this.files && this.files[0];
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = async function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (Array.isArray(parsed.collections)) {
            for (var c = 0; c < parsed.collections.length; c++) {
              var nc = parsed.collections[c];
              if (nc && nc.id && nc.name && !findById(state.collections, nc.id)) { state.collections.push({ id: String(nc.id), name: String(nc.name).slice(0, 40) }); }
            }
          }
          var incoming = Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed) ? parsed : []);
          var added = 0;
          for (var n = 0; n < incoming.length; n++) {
            var it = sanitizeForStorage(incoming[n]);
            it.id = uid("itm");
            state.items.push(it);
            await dbPut(STORE_ITEMS, it);
            added++;
          }
          await saveMeta(); renderLibrary(); renderPackTree();
          byId("nb-lib-status").textContent = "Imported " + added + " item(s) cleanly (keys stripped if present).";
        } catch (err) {
          byId("nb-lib-status").textContent = "Could not import JSON file.";
        }
      };
      reader.readAsText(file);
    });
    byId("nb-clear-lib").addEventListener("click", async function () {
      if (!confirm("Clear all local prompts and saved PNGs from this browser?")) { return; }
      state.items = []; state.history = []; state.collections = DEFAULT_COLS.slice(); state.activeCol = "all";
      await dbClear(STORE_ITEMS); await saveMeta(); renderLibrary(); renderPackTree(); renderHistory();
    });

    // Edit dialog
    byId("nb-edit-close").addEventListener("click", function () { byId("nb-edit-dialog").close(); });
    byId("nb-ed-save").addEventListener("click", async function () {
      var it = findById(state.items, state.editingId);
      if (!it) { return; }
      it.title = stripKeyLike(byId("nb-ed-title").value.trim() || it.title);
      it.filename = sanitizeFilename(byId("nb-ed-file").value, it.filename);
      it.collectionId = byId("nb-ed-col").value;
      it.tags = parseTags(byId("nb-ed-tags").value);
      it.notes = stripKeyLike(byId("nb-ed-notes").value.trim());
      await dbPut(STORE_ITEMS, it);
      byId("nb-edit-dialog").close();
      renderLibrary(); renderPackTree();
    });
    byId("nb-ed-remix").addEventListener("click", function () {
      var it = findById(state.items, state.editingId);
      byId("nb-edit-dialog").close();
      if (it) { loadItemIntoComposer(it); }
    });

    // Pack builder
    byId("nb-export-blueprint").addEventListener("click", function () {
      var list = (state.activeCol.indexOf("col_") === 0) ? state.items.filter(function (x) { return x.collectionId === state.activeCol; }) : state.items;
      downloadJson({
        schema: 1,
        requiredTier: "hd",
        model: DEFAULT_MODEL,
        apiKeyIncluded: false,
        items: list.map(function (it) {
          return {
            title: it.title,
            type: it.type,
            filename: it.filename,
            subject: it.subject,
            mood: it.mood,
            style: it.style,
            surface: it.surface,
            negative: it.negative,
            tags: it.tags,
            compiledPrompt: it.compiledPrompt
          };
        })
      }, "pack-blueprint.json");
    });
    byId("nb-copy-batch-cmd").addEventListener("click", function () {
      copyText(byId("nb-batch-cmd").textContent, "Batch CLI command", byId("nb-status"));
    });

    window.addEventListener("pagehide", function () {
      byId("nb-api-key").value = "";
      revokeDownloadUrl();
    });

    syncModChipGroups();
    renderLibrary();
    renderPackTree();
    renderHistory();
    selectType("template", true);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
    else { init(); }
  }
})();
