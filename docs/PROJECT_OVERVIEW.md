# Art Trainer — Project Overview

Generated 2026-08-09 from a full file-by-file pass of the repository.

## 1. Project Summary

**Art Trainer** is an offline-first, browser-only drawing trainer for practicing art fundamentals (straight lines, hatching, 2D shapes, perspective boxes, and organic 3D forms — see `docs/fundamentals.txt` for the drill list). The user draws freehand on an infinite, pannable/zoomable Canvas 2D surface while a background recognizer watches the strokes and keeps a running HUD count of Triangle / Square / Circle primitives. Tab toggles a Three.js 3D view with parametric shape references (cube, sphere, torus, planes, lines…) that can be regenerated live via sliders, plus `.glb`/`.gltf` model uploads.

**Tech stack:** 100% vanilla JavaScript — no build step, no package manager, no runtime dependencies beyond four vendored libraries in `lib/`. Three.js (r1xx-era, minified) powers the 3D view; the `$P` point-cloud recognizer (`lib/pdollar.js`) provides the template recognizer consumed by a custom geometric classifier; persistence is `localStorage`; PNG export uses HTML5 download attributes.

**Entry points:**
- `index.html` — the app; double-clickable via `file://` (the whole app is designed around that constraint, see `.agents/AGENTS.md`). Worker-based recognition degrades to a main-thread fallback over `file://`.
- `server.js` — optional Node static server (`node server.js`, port 3000). Only needed for the off-main-thread recognition worker (and an unused-in-app `/save` PNG endpoint). The app must never *require* it.

**Run it:** open `index.html` directly, or `node server.js` → `http://localhost:3000`. Tests: `node tests/stress-accuracy.js`, `node tests/stress-cluster2.js`, etc. (Node only, no npm install).

## 2. Directory Map

```
art-trainer/
├── .agents/
│   └── AGENTS.md              # Hard architectural constraints (offline-first, file:// rules)
├── css/
│   └── style.css              # Dark-theme UI styling (panels, drawer, HUD, cursor)
├── js/
│   ├── cubeData.js            # Orphaned: base64-encoded GLB of a red cube (never loaded)
│   ├── main.js                # App glue: canvas input, strokes, UI, recognition engine bootstrap
│   ├── parametric.js          # Three.js scene + parametric shape definitions + thumbnails + GLTF loading
│   ├── recognizer.worker.js   # Web Worker entry: buffered stroke clustering + classification
│   └── shape-classifier.js    # Pure, shared geometry/DBSCAN classification engine (worker + fallback)
├── lib/                       # Vendored third-party (MIT) — do not edit
│   ├── three.min.js           # Three.js core (minified, 603 KB)
│   ├── OrbitControls.js       # Three.js orbit camera controls
│   ├── GLTFLoader.js          # Three.js glTF 2.0 loader
│   └── pdollar.js             # $P Point-Cloud Recognizer (Point, PDollarRecognizer classes)
├── tests/                     # Node stress-test suites against the real classifier (no DOM)
│   ├── harness.js             # vm sandbox bootstrapping + seeded stroke synthesis
│   ├── stress-accuracy.js     # Recall sweeps (rotation, size, tremor, closure, aspect…)
│   ├── stress-cluster.js      # Early DBSCAN scenario diagnostics (flat-EPS path)
│   ├── stress-cluster2.js     # End-to-end classifyClusters regression gate (PASS/FAIL, exit code)
│   ├── stress-session.js      # Realistic sketch sessions + precision corpus + perf timings
│   ├── stress-hud.js          # HUD-level truth: counts must be Triangle/Square/Circle
│   ├── diagnose.js            # Internal metric dump for false positives / edge cases
│   ├── probe-fixes.js         # Candidate discriminator feature tables (ink ratio, fill…)
│   ├── probe-gate.js          # Prototype v2 classifier (closure + ink gates)
│   └── probe-v3.js            # Prototype v3 classifier (final design that shipped)
├── docs/
│   ├── fundamentals.txt       # The art drill curriculum the app is built to support
│   ├── shape_detection_overhaul.txt  # Design doc: DBSCAN + geometric ensemble architecture
│   └── shape_recognition_stress_test.md  # Findings + implementation results (54%→100% precision)
├── single_file_repo/
│   └── art-trainer_20260807_174335.txt  # Flattened repo snapshot archive (stale, informational)
├── .gitignore                # node_modules/, .DS_Store, drawings/
├── index.html                # Single-page app shell + script load order
└── server.js                 # Optional static server (+ /save endpoint)
```

## 3. File-by-File Reference

### Root

#### `index.html`
- **Purpose:** The only HTML page. Defines the UI skeleton (2D canvas, 3D container, toolbar, reference drawer, parameter panel, HUD, storage warning) and — critically — the **global-script load order** that wires the whole app.
- **Key exports:** DOM ids consumed by `main.js` (`#infinite-canvas`, `#brush-size`, `#reference-drawer`, `#gallery-1d/2d/3d`, `#shape-hud`, `#count-triangle/square/circle`, `#download-btn`, `#clear-btn`, `#drawer-toggle-btn`, `#add-ref-btn`, `#reference-upload`, `#parameters-content`, `#storage-warning`, `#size-display`).
- **Dependencies:** `css/style.css`, Google Fonts Inter; loads in order: `lib/three.min.js` → `lib/OrbitControls.js` → `lib/GLTFLoader.js` → `lib/pdollar.js` → `js/shape-classifier.js` → `js/parametric.js` → `js/main.js`. Also loads Google-hosted `model-viewer` 3.3.0 in `<head>` — a **legacy leftover** (nothing uses `<model-viewer>` elements anymore).
- **Notable patterns:** All classic scripts, deliberately *not* ES modules — required for `file://` execution (AGENTS.md constraint). Mode switching is class-driven: `body.mode-3d` toggles `.hide-in-3d` / `.show-in-3d` visibility.
- **Used by:** `js/main.js` (DOM lookups), `js/parametric.js` (`#three-container`, `#parameters-content`, `#parameters-panel`).

#### `server.js`
- **Purpose:** Optional Node static file server for localhost dev/worker support. Serves any file from the repo root with a MIME map, and exposes `POST /save` that writes a base64 PNG to `drawings/<sessionId>.png`.
- **Key exports:** HTTP server on port 3000 (no module exports).
- **Dependencies:** Node built-ins only (`http`, `fs`, `path`).
- **Notable patterns:** Naive directory-traversal guard (strips `..`); creates `drawings/` on boot. The `/save` endpoint exists but **no front-end code calls it** — the app saves via localStorage.
- **Used by:** Nothing in-app; developer tool only. Referenced in `main.js`/worker console warnings as the way to enable the Worker.

#### `.gitignore`
- **Purpose:** Excludes `node_modules/`, `.DS_Store`, and server-generated `drawings/`.
- **Used by:** git only.

#### `.agents/AGENTS.md`
- **Purpose:** Project instruction file encoding the user's hard requirements: the app must run flawlessly by double-clicking `index.html` over `file://`. Therefore: **no ES modules**, **no fetch/XHR-based saving**, **no reliance on `window.showDirectoryPicker`**; persist via `localStorage`/`IndexedDB`; export via invisible-`<a>` download attribute.
- **Notable patterns:** Every architectural decision in `js/` traces back to this file (classic scripts, worker-with-fallback, localStorage autosave, download-based PNG export). `main.js:539` still offers `showDirectoryPicker` as a best-effort *enhancement* when served over HTTP, guarded so `file://` falls back to standard downloads.

### `css/`

#### `css/style.css`
- **Purpose:** All styling: CSS variables for the dark theme (`--bg-color`, `--text-color`, `--accent`), glass-panel buttons, the right-side reference drawer (slide transform), left parameter panel, vertical brush-size slider, custom crosshair cursor, HUD counters, and the `hud-flash` green animation for recognized shapes.
- **Key exports:** CSS custom properties consumed by `main.js` (`--text-color` for stroke color, `--bg-color` for PNG export background).
- **Notable patterns:** `.ui-element` transition + `body.mode-3d` rules implement the 2D↔3D UI crossfade entirely in CSS. `.primitive-grid` gives the drawer galleries a 2-column grid.
- **Used by:** `index.html`.

### `js/`

#### `js/main.js`
- **Purpose:** App glue and the largest file. Owns canvas input (mouse + spacebar drawing, middle-button pan, wheel zoom, brush-size wheel control), the dirty-flag render loop, localStorage session autosave (`art-trainer-strokes`), PNG export, clear-canvas, the reference drawer/gallery, and the recognition engine bootstrap with HUD counting (`art-trainer-shape-counts`).
- **Key exports:** Globals `window.saveSession`; `createRecognitionEngine(onResults)` (worker-backed with in-process fallback); `toWorld()` (screen→world transform for recognition strokes); helpers `startRecognitionStroke`/`appendRecognitionPoint`/`endRecognitionStroke`; `updateShapeHUD`/`flashHUDItem`; `addModelToDrawer`; `loadBase64AsBlobUrl` (defined but **never called** — dead code).
- **Dependencies:** `ShapeClassifier` (from `shape-classifier.js`), `Point`/`PDollarRecognizer` (from `pdollar.js`), `shapeDefinitions`/`loadParametricShape`/`generateThumbnail`/`loadCustomModel` (globals from `parametric.js`), DOM from `index.html`. Worker: `js/recognizer.worker.js`.
- **Notable patterns:** Recognition engine wraps two interchangeable implementations behind one API — Web Worker (preferred) or `requestIdleCallback`-scheduled fallback when `file://` blocks Workers; worker `onerror` swaps in the fallback at runtime. Recognition strokes are stored in **world coordinates** (`(client - camera)/scale`) so clustering is zoom-independent. Fast path: each finished stroke is tried alone first; slow path buffers and debounces 700 ms.
- **Used by:** Nothing imports it; it is the application entry script.

#### `js/parametric.js`
- **Purpose:** The Three.js layer: scene, studio lighting (ambient + key/fill/rim), `OrbitControls`, the `shapeDefinitions` registry of 16 parametric shapes (Box/Sphere/Cylinder/Cone/Torus/Pyramid/Capsule/Icosahedron/Hexagonal Prism/Triangular Prism, Square/Circle/Triangle/Hexagon Planes, Straight/Circle Line), live parameter sliders that regenerate geometry, `generateThumbnail()` for drawer tiles, and custom `.glb/.gltf` loading with size normalization.
- **Key exports (globals consumed by `main.js`):** `shapeDefinitions`, `loadParametricShape(name)`, `generateThumbnail(name)`, `loadCustomModel(url)`, `window.pauseThreeRender`, `window.resumeThreeRender`.
- **Dependencies:** `THREE` + `THREE.OrbitControls` + `THREE.GLTFLoader` (from `lib/`), `#three-container`, `#parameters-content`, `#parameters-panel`.
- **Notable patterns:** Render loop is manually start/stopped via `pauseThreeRender`/`resumeThreeRender` so 2D mode costs zero GPU frames. Thumbnails are rendered with a throwaway 128×128 WebGL renderer (`preserveDrawingBuffer`). Parameter sliders snap to 0.1 unless Ctrl is held (fine 0.01 steps).
- **Used by:** `js/main.js` (drawer init iterates `shapeDefinitions`; "Use" buttons call `loadParametricShape`/`loadCustomModel`; Tab key calls pause/resume).

#### `js/shape-classifier.js`
- **Purpose:** The recognition brain — a dependency-free, pure-geometry ensemble classifier that runs identically in a Web Worker and on the main thread. Ships as an IIFE attaching `global.ShapeClassifier`.
- **Key exports:** `ShapeClassifier` with: geometry primitives (`convexHull`, `polygonArea`, `polygonPerimeter`, `minAreaRect`, `resampleClosed`, `smoothClosed`, `simplifyRDP`, `simplifyHullByAngle`, `computeInteriorAngles`, `mergeCollinear`, `ellipseResidual`, `countCorners`, `inkPathLength`, `splitByStrokeId`), `createPrimitiveRecognizer()` ($P recognizer seeded with only Triangle/Square/Circle), `classifyShape(points, recognizer, debug)`, spatio-temporal DBSCAN (`clusterStrokes`, `bboxDistance`, `withinReach`, `adaptiveEps`), per-cluster ensemble (`classifyClusterEnsemble`, `classifyClusters`), and the `TUNING` thresholds table.
- **Dependencies:** `lib/pdollar.js` must load first (`Point`, `PDollarRecognizer` classes).
- **Notable patterns:** **Gated pipeline** in `classifyShape`: closure gate (single-stroke only) → ink-coverage gate (`inkLength/perimeter` in `[0.78, 1.45]` — rejects X, L, crescent) → size floor → rotation-invariant **min-area-rect fill ratio** as the primary discriminator (rect ≈ 1.0, ellipse ≈ π/4 ≈ 0.785, triangle ≈ 0.5), confirmed by outline structure (RDP + collinear-merged side count), ellipse-fit RMS (rejects lumpy blobs), and turn-window corner counting (5+ corners → explicit reject). `debug=true` returns full metrics + rejection `reason`. `classifyClusters` uses adaptive eps (`0.35 × mean stroke diagonal`) + a 4 s temporal gate, then an ensemble that tries the whole cluster *and* each solo stroke (recovers circle-in-square nesting).
- **Used by:** `js/recognizer.worker.js`, `js/main.js` (fallback engine), every suite in `tests/`.

#### `js/recognizer.worker.js`
- **Purpose:** Dedicated Web Worker keeping classification off the render thread. Buffers strokes, debounces 700 ms, and reports results via `postMessage`.
- **Key exports:** Worker message protocol: `{type:'add-stroke', stroke}`, `{type:'flush-now'}`, `{type:'reset'}`; replies `{type:'recognition-result', results:[{name,score}…]}`. Constants: `DEBOUNCE_MS=700`, `MAX_EPS=130`, `DBSCAN_MIN_PTS=1`, `MAX_TIME_GAP_MS=4000`, `MAX_BUFFER_SIZE=50`.
- **Dependencies:** `importScripts('../lib/pdollar.js', './shape-classifier.js')`.
- **Notable patterns:** Fast-path/slow-path split: a single stroke that classifies on its own is reported immediately and marked consumed (tracked in a `consumedIds` set); otherwise it enters the debounced cluster buffer — identical logic to the main-thread fallback in `main.js`, kept in sync by sharing `shape-classifier.js`.
- **Used by:** `js/main.js` (`new Worker('js/recognizer.worker.js')`).

#### `js/cubeData.js`
- **Purpose:** Holds `defaultCubeData`, a single hardcoded base64 `data:model/gltf-binary` string of a small red cube (glTF 2.0).
- **Notable patterns:** **Orphaned.** Not referenced by `index.html`, `main.js`, or `parametric.js` — a leftover from an earlier model-viewer-based iteration. Safe to delete.
- **Used by:** Nothing.

### `lib/` (vendored, MIT-licensed — acknowledged, not analyzed in depth)

- **`lib/three.min.js`** — Three.js core r1xx era, minified (603 KB, single license header). Provides global `THREE`. Used by `parametric.js` (scene/renderer/geometries/materials) and the two addons below. Loaded first in `index.html`.
- **`lib/OrbitControls.js`** — Three.js orbit camera controls addon; `THREE.OrbitControls`. Used by `parametric.js` (damped orbit around the reference shape).
- **`lib/GLTFLoader.js`** — Three.js glTF 2.0 loader (`THREE.GLTFLoader`). Used by `parametric.js` for custom `.glb/.gltf` uploads.
- **`lib/pdollar.js`** — The `$P` Point-Cloud Recognizer (Vatavu & Anthony, JavaScript port). Exports global `Point(x,y,id)`, `PointCloud`, `PDollarRecognizer` (with the 16 built-in template gestures). Used by `shape-classifier.js` (`createPrimitiveRecognizer` **clears** `PointClouds` outright — `DeleteUserGestures()` only truncates back to the 16 built-ins, which were beating the three primitives) and by `tests/harness.js` via a vm sandbox.

### `docs/`

#### `docs/fundamentals.txt`
- **Purpose:** The actual curriculum — a 70-item "ultimate grind list" of drawing fundamentals exercises (golden rules, straight lines, hatching, curves/spirals, 2D shapes, perspective boxes, organic forms, intersections/topography). This is the domain content the trainer exists to support.
- **Used by:** The human user; no code dependency.

#### `docs/shape_detection_overhaul.txt`
- **Purpose:** Design document for the recognition rewrite: why the old sequential cluster heuristic + raw $P matching failed, the target architecture (DBSCAN over strokes + convex-hull geometry before $P + worker offload), full code sketches, and a tuning-knob table.
- **Notable patterns:** The shipped `shape-classifier.js` is a *later, evolved* version of the code in this doc (added rejection gates, fill-ratio discrimination, ensemble clustering); treat the doc as historical design intent, not a mirror of current code.
- **Used by:** Developers onboarding into the recognizer.

#### `docs/shape_recognition_stress_test.md`
- **Purpose:** Findings report + implementation results for the recognizer. Documents the measured defect (precision 54.3%, recall 100% on a 1,400-sample corpus — the HUD counted 505 false shapes) and the shipped fixes (closure gate, ink gate, fill-ratio discriminator, ellipse RMS, outline structure, $P template fix, size floor, world-space capture, adaptive eps, per-stroke ensemble): post-fix precision 100%, recall 100%, 0 false counts.
- **Key content:** Root causes, "IMPLEMENTATION RESULTS" section, regression status, and honest known limits (open circles >20% gap, wobbly circles, sub-40px rejection, ellipses counted as Circle by design).
- **Used by:** Developers; directly cited by `tests/` suites (identical corpus generator).

### `tests/` (Node stress suites — pure, no DOM)

#### `tests/harness.js`
- **Purpose:** Shared bootstrap + synthesis toolkit for every suite. Loads the **real** `lib/pdollar.js` and `js/shape-classifier.js` into a `vm` sandbox (so tests exercise the shipped code verbatim), and exports deterministic stroke generation.
- **Key exports:** `SC` (sandboxed `ShapeClassifier`), `Point`, seeded RNG `setSeed`/`rnd`/`g` (mulberry32 + summed-uniform gaussian), `samplePath(verts,{step,jitter,tremor})` (human-ish stroke synthesis), shape vertex builders `circleVerts`/`rectVerts`/`triVerts` (with gap/overshoot/rotation options), `rotate`, `toCloud`, `classify`, `mkStroke` (points + timestamps + bbox).
- **Used by:** Every other file in `tests/`.

#### `tests/stress-accuracy.js`
- **Purpose:** Recall/accuracy sweeps against `classifyShape`: baseline clean shapes, tremor 0.5–5 px, wobble 2–8 px, size 20–640 px, aspect 1:1–8:1 (rects and ellipses), rotation 0–45°, imperfect closure (gaps, overshoots), multi-stroke construction, vertex noise, plus the false-positive battery (line, squiggle, L, S, arc, pentagon, hexagon, star, blob, X).
- **Output:** Per-scenario percentage tables. Run with `node tests/stress-accuracy.js`.

#### `tests/stress-cluster.js`
- **Purpose:** Early diagnostic scenarios for the raw `clusterStrokes` + `classifyShape` path with the old flat `EPS=130` — separation distances, transitive chaining (row of 5 squares), multi-stroke squares, temporal gate, nested shapes, shading noise, and the debounce race (slow drawer flushing single sides). Demonstrates the bugs the later fixes addressed.
- **Output:** Human-readable "expect / got" lines. Historical; superseded by `stress-cluster2.js`.

#### `tests/stress-cluster2.js`
- **Purpose:** The **regression gate**: exercises the shipped end-to-end `classifyClusters` (adaptive eps + per-stroke ensemble). 13 scenarios (separation, nested/mixed ensembles, multi-stroke integrity, noise rejection) with real PASS/FAIL assertions; `process.exit(0|1)` — intended as a CI/commit check (`node tests/stress-cluster2.js`).
- **Output:** PASS/FAIL lines + `N/M passed` + exit code.

#### `tests/stress-session.js`
- **Purpose:** Session-level truth: a realistic "sketch a house + person" stroke sequence containing **zero** intended primitives (must count 0), 3 deliberate primitives (must count 3), the 1,400-sample mixed precision corpus with a confusion table, and perf microbenchmarks (`classifyShape` ~2 ms on a 2,049-point stroke; `clusterStrokes` with 60 strokes).
- **Output:** Counts, confusion matrix, precision %, perf timings.

#### `tests/stress-hud.js`
- **Purpose:** HUD-level correctness: replays 1,400 samples through the real classifier and counts true/false/missed **as the HUD would** (only `Triangle`/`Square`/`Circle` names count), reporting precision/recall/HUD-inflation; also measures the "$P hijack" rate on elongated ellipses (2:1–3.5:1).
- **Output:** Precision/recall/inflation lines. (The hijack block documents the *pre-fix* behavior — current `createPrimitiveRecognizer` clears templates, so it should read 0.)

#### `tests/diagnose.js`
- **Purpose:** Metric dump tool: prints hull/corner/major-side/circularity/area/perimeter/ink-ratio internals + final classification for specific inputs — false positives, ellipse aspect sweep, rect aspect sweep, small shapes, and concavity-blindness cases (L-block, crescent, arrow).
- **Output:** JSON feature rows. Useful for threshold tuning.

#### `tests/probe-fixes.js`
- **Purpose:** Research probe: computes candidate discriminator features (ink-ratio, closure, fill ratio, radial CV) on real shapes vs junk to verify they separate — the evidence base for the shipped gates.
- **Output:** Feature table.

#### `tests/probe-gate.js`
- **Purpose:** Prototype v2 classifier (`classifyV2`): adds closure + ink-ratio gates and n-gon rejection on top of circularity; validates against the identical 1,400-sample corpus (baseline: precision 54.3%).
- **Output:** Corpus comparison + spot checks + hard-case percentages.

#### `tests/probe-v3.js`
- **Purpose:** Prototype v3 classifier (`classifyV3`) — the design that shipped: closure vs diagonal, ink gate, min-area-rect fill ratio, ellipse-fit RMS, RDP side extraction with collinear merge, windowed sharp-corner counting. Includes the full corpus comparison, hard-case sweeps (ellipses 2:1/3:1, sloppy circles, open circles), junk rejection, and a debug-internals table.
- **Output:** Corpus + hard-case percentages + internal metrics.

### `single_file_repo/`

#### `single_file_repo/art-trainer_20260807_174335.txt`
- **Purpose:** A flattened, timestamped archive of the repository (concatenated source with a structure listing) — informational snapshot, not executed or referenced by the app.
- **Notable patterns:** May lag the working tree; don't treat as authoritative.

## 4. Relationships & Data Flow

**Script load order is the dependency graph** (`index.html` lines 92–98): `THREE` → addons → `$P` → `ShapeClassifier` → `parametric.js` globals → `main.js`. Everything shares one global namespace; nothing uses modules.

**Drawing → recognition data flow:**
1. `main.js` mouse/spacebar handlers append world-space points to both the render stroke (`strokes[]`) and a parallel timestamped recognition stroke (id, `startTime`/`endTime`, growing `bbox`).
2. On stroke end, `recognitionEngine.addStroke()` posts to `js/recognizer.worker.js` (or the fallback engine). Fast path: single-stroke `classifyShape` immediately → result posted back.
3. Slow path: buffered strokes, debounced 700 ms, run through `classifyClusters` — adaptive-eps spatio-temporal DBSCAN groups strokes, then the per-cluster ensemble (whole cluster + each solo stroke) runs the gated `classifyShape` pipeline.
4. Results (`name`, `score`) return to `main.js`'s callback: names outside `Triangle/Square/Circle` are ignored, counts increment in `shapeCounts`, persisted to `localStorage` (`art-trainer-shape-counts`), and the HUD DOM updates with a green flash.

**3D view flow:** `parametric.js` owns the Three.js scene and exposes globals; `main.js` populates the drawer galleries by iterating `shapeDefinitions`, and "Use" buttons call `loadParametricShape`/`loadCustomModel`. Tab toggles `body.mode-3d` + pauses/resumes the render loop. Brush color and PNG export background read CSS variables from `style.css`.

**Persistence:** strokes → `localStorage['art-trainer-strokes']` (every 2 min + on unload + after clear); shape counts → `localStorage['art-trainer-shape-counts']`. PNG export renders an offscreen canvas and triggers an `<a download>`.

**Test flow:** `tests/harness.js` boots the *real* `pdollar.js` + `shape-classifier.js` in a `vm` sandbox, so every suite tests shipped code with deterministic seeded strokes — no DOM, no Worker. `stress-cluster2.js` is the pass/fail regression gate; the others are reporting tools.

**Architecture pattern:** Offline-first single-page app with (a) a parametric 3D reference engine, and (b) a pure, testable recognition pipeline shared between two runtimes (Worker + main thread). The recognizer is deliberately "geometry before $P": convex-hull fill-ratio discrimination with rejection gates, $P demoted to a seeded template recognizer used only inside the geometric pipeline.

## 5. Onboarding Notes

**Where to start reading:**
1. `.agents/AGENTS.md` — the 3 hard constraints everything obeys (no ES modules, no fetch-saving, no showDirectoryPicker dependence).
2. `docs/shape_recognition_stress_test.md` → "IMPLEMENTATION RESULTS" — why the recognizer looks the way it does.
3. `js/shape-classifier.js` — the core; all thresholds are in one `TUNING` object; `classifyShape(points, recognizer, true)` returns debug metrics + rejection reason.
4. `docs/fundamentals.txt` — the user's actual training goals.

**Conventions & gotchas:**
- **Script order in `index.html` is sacred** — classic scripts, global namespace, implicit cross-file dependencies (`shapeDefinitions`, `ShapeClassifier`, `THREE`). Reordering breaks everything.
- **Never add ES modules / imports** to the app scripts (file:// CORS). Keep `lib/` vendored files untouched.
- Worker behavior differs by serving mode: `file://` silently uses the `requestIdleCallback` fallback; `node server.js` enables the Worker. Test both.
- **Dead code to know about:** `js/cubeData.js` (orphan), `main.js` `loadBase64AsBlobUrl` (unused), `index.html` model-viewer CDN tag (legacy), `server.js` `/save` endpoint (no front-end caller). The Google Fonts link also requires network (graceful fallback).
- **Intentional classifier limits:** shapes < ~40 px are rejected; ellipses count as `Circle` (by design); >20%-open circles ~67% recall; the `MAX_CLOSURE` knob trades circle tolerance vs false positives.
- **localStorage keys:** `art-trainer-strokes`, `art-trainer-shape-counts` (a `storage-warning` banner appears on quota exhaustion).
- **Testing:** plain Node, no framework. Regression gate: `node tests/stress-cluster2.js` (exit code). Recall sweeps: `node tests/stress-accuracy.js`. Feature debugging: `node tests/diagnose.js`.
- **Docs drift:** `docs/shape_detection_overhaul.txt` and `single_file_repo/` predate the final recognizer — historical reference only.
