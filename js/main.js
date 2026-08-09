const canvas = document.getElementById('infinite-canvas');
const ctx = canvas.getContext('2d'); // Ensure alpha is true (default) for transparency in 3D mode!
const brushSizeInput = document.getElementById('brush-size');
const sizeDisplay = document.getElementById('size-display');

let cameraX = 0;
let cameraY = 0;
let scale = 1;
let isPanning = false;
let isDrawing = false;
let is3DMode = false;
let lastMouseX = window.innerWidth / 2;
let lastMouseY = window.innerHeight / 2;

let strokes = [];
let currentStroke = null;

const savedStrokes = localStorage.getItem('art-trainer-strokes');
if (savedStrokes) {
  try {
    strokes = JSON.parse(savedStrokes);
  } catch (e) {
    console.error('Failed to parse saved strokes', e);
  }
}

let isDirty = true;
function markDirty() { isDirty = true; }

// --- Recognition Engine (Worker-backed, with main-thread fallback) ---

function createRecognitionEngine(onResults) {
  const state = { impl: null };

  function buildFallbackEngine() {
    const recognizer = ShapeClassifier.createPrimitiveRecognizer();
    let buffer = [];
    let timer = null;
    const DEBOUNCE_MS = 700;
    const MAX_EPS = 130;
    const MAX_TIME_GAP_MS = 4000;
    // Ids of strokes already counted by the FAST PATH. Kept as a set so a
    // fast-pathed stroke is skipped by the batch flush WITHOUT evicting
    // unrelated in-progress strokes that happen to have lower ids.
    const consumedIds = new Set();

    function process() {
      if (buffer.length === 0) return;
      
      const pending = buffer.filter(s => !consumedIds.has(s.id));
      buffer = [];
      
      if (pending.length === 0) return;

      // Match the worker: use the most zoomed-in stroke so the world-space
      // size floor tracks on-screen size at any zoom level.
      const scale = pending.reduce((m, s) => Math.max(m, s.scale || 1), 1);

      const run = () => {
        const results = ShapeClassifier.classifyClusters(pending, {
          recognizer,
          maxEps: MAX_EPS,
          minPts: 1,
          maxTimeGapMs: MAX_TIME_GAP_MS,
          scale
        });
        if (results.length > 0) onResults(results);
      };
      // Never compete with the render loop: run during browser idle time.
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 500 });
      else setTimeout(run, 0);
    }

    return {
      addStroke(stroke) {
        // --- FAST PATH ---
        const cloud = stroke.points.map(p => new Point(p.x, p.y, stroke.id));
        const singleResult = ShapeClassifier.classifyShape(cloud, recognizer, false, { scale: stroke.scale || 1 });
        
        if (singleResult && singleResult.name) {
            consumedIds.add(stroke.id);
            onResults([{ name: singleResult.name, score: singleResult.score }]);
            return; // Skip buffer and debounce
        }

        // --- SLOW PATH ---
        buffer.push(stroke);
        clearTimeout(timer);
        timer = setTimeout(process, DEBOUNCE_MS);
      },
      flushNow() { clearTimeout(timer); process(); },
      reset() { clearTimeout(timer); buffer = []; consumedIds.clear(); }
    };
  }

  try {
    const worker = new Worker('js/recognizer.worker.js');
    worker.onmessage = (e) => {
      if (e.data.type === 'recognition-result') onResults(e.data.results);
    };
    worker.onerror = (err) => {
      console.warn('Recognition worker crashed \u2014 switching to main-thread fallback.', err);
      state.impl = buildFallbackEngine();
    };
    state.impl = {
      addStroke: (s) => worker.postMessage({ type: 'add-stroke', stroke: s }),
      flushNow: () => worker.postMessage({ type: 'flush-now' }),
      reset: () => worker.postMessage({ type: 'reset' })
    };
  } catch (err) {
    console.warn(
      'Web Workers unavailable (running via file://?). Using main-thread fallback. ' +
      'Run "node server.js" to enable full off-thread recognition.', err
    );
    state.impl = buildFallbackEngine();
  }

  return {
    addStroke: (s) => state.impl.addStroke(s),
    flushNow: () => state.impl.flushNow(),
    reset: () => state.impl.reset()
  };
}

const recognitionEngine = createRecognitionEngine((results) => {
  for (const result of results) {
    if (shapeCounts[result.name] === undefined) continue;
    shapeCounts[result.name]++;
    try {
      localStorage.setItem('art-trainer-shape-counts', JSON.stringify(shapeCounts));
    } catch (e) {
      console.warn("LocalStorage quota exceeded for shape counts.", e);
    }
    updateShapeHUD();
    flashHUDItem(result.name);
  }
});

// --- Shape HUD Logic ---
let shapeCounts = JSON.parse(localStorage.getItem('art-trainer-shape-counts')) || {
  Triangle: 0,
  Square: 0,
  Circle: 0
};

function updateShapeHUD() {
  const tEl = document.getElementById('count-triangle');
  const sEl = document.getElementById('count-square');
  const cEl = document.getElementById('count-circle');
  if (tEl) tEl.innerText = shapeCounts.Triangle;
  if (sEl) sEl.innerText = shapeCounts.Square;
  if (cEl) cEl.innerText = shapeCounts.Circle;
}

function flashHUDItem(shapeName) {
  const el = document.getElementById(`count-${shapeName.toLowerCase()}`);
  if (el && el.parentElement) {
    el.parentElement.classList.remove('hud-flash');
    void el.parentElement.offsetWidth; // force reflow
    el.parentElement.classList.add('hud-flash');
  }
}

window.addEventListener('DOMContentLoaded', updateShapeHUD);
updateShapeHUD();

// --- Per-stroke capture helpers (WORLD-space, timestamped) ---
// Points are stored in world coordinates (the same space as `strokes`), NOT
// screen pixels. Screen space made the clustering radius depend on the zoom
// level: zoomed out, separate shapes merged; zoomed in, one shape split.
function toWorld(clientX, clientY) {
  return { x: (clientX - cameraX) / scale, y: (clientY - cameraY) / scale };
}

let activeRecognitionStroke = null;
let recognitionStrokeId = 0;

function startRecognitionStroke(clientX, clientY) {
  if (is3DMode) return;
  recognitionStrokeId++;
  const { x, y } = toWorld(clientX, clientY);
  activeRecognitionStroke = {
    id: recognitionStrokeId,
    startTime: performance.now(),
    endTime: performance.now(),
    scale: scale,
    points: [{ x, y }],
    bbox: { minX: x, minY: y, maxX: x, maxY: y }
  };
}

function appendRecognitionPoint(clientX, clientY) {
  if (!activeRecognitionStroke) return;
  const { x, y } = toWorld(clientX, clientY);
  activeRecognitionStroke.points.push({ x, y });
  const b = activeRecognitionStroke.bbox;
  b.minX = Math.min(b.minX, x);
  b.minY = Math.min(b.minY, y);
  b.maxX = Math.max(b.maxX, x);
  b.maxY = Math.max(b.maxY, y);
}

function endRecognitionStroke() {
  if (!activeRecognitionStroke) return;
  activeRecognitionStroke.endTime = performance.now();
  if (activeRecognitionStroke.points.length >= 2) {
    recognitionEngine.addStroke(activeRecognitionStroke);
  }
  activeRecognitionStroke = null;
}

// Session auto-save
const sessionId = 'session_' + Date.now();
let hasUnsavedChanges = false;
const SAVE_INTERVAL_MS = 2 * 60 * 1000;

// Reference Drawer elements
const drawer = document.getElementById('reference-drawer');
const drawerToggleBtn = document.getElementById('drawer-toggle-btn');
const addRefBtn = document.getElementById('add-ref-btn');
const refUpload = document.getElementById('reference-upload');
const refGallery = document.getElementById('reference-gallery');
const gallery1D = document.getElementById('gallery-1d');
const gallery2D = document.getElementById('gallery-2d');
const gallery3D = document.getElementById('gallery-3d');

function resize() {
  canvas.width = window.innerWidth * window.devicePixelRatio;
  canvas.height = window.innerHeight * window.devicePixelRatio;
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  markDirty();
}

window.addEventListener('resize', resize);
resize();

function updateCursorSize() {
  const cursor = document.getElementById('custom-cursor');
  if (cursor) {
    const brushSize = parseInt(brushSizeInput.value, 10);
    const radius = (brushSize / 2) * scale;
    const outerSize = Math.max(12, radius + 6) * 2;
    cursor.style.width = `${outerSize}px`;
    cursor.style.height = `${outerSize}px`;
  }
}

brushSizeInput.addEventListener('input', (e) => {
  sizeDisplay.textContent = `${e.target.value}px`;
  updateCursorSize();
  markDirty();
});

const toolGroup = document.querySelector('.tool-group');
toolGroup.addEventListener('wheel', (e) => {
  e.preventDefault();
  const step = e.deltaY < 0 ? 1 : -1;
  const currentValue = parseInt(brushSizeInput.value, 10);
  const min = parseInt(brushSizeInput.min, 10);
  const max = parseInt(brushSizeInput.max, 10);
  
  let newValue = currentValue + step;
  if (newValue < min) newValue = min;
  if (newValue > max) newValue = max;
  
  if (newValue !== currentValue) {
    brushSizeInput.value = newValue;
    brushSizeInput.dispatchEvent(new Event('input'));
  }
});

canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const zoomFactor = 1.1;
  const newScale = e.deltaY > 0 ? scale / zoomFactor : scale * zoomFactor;
  
  cameraX = e.clientX - (e.clientX - cameraX) * (newScale / scale);
  cameraY = e.clientY - (e.clientY - cameraY) * (newScale / scale);
  scale = newScale;
  
  updateCursorSize();
  markDirty();
}, { passive: false });


canvas.addEventListener('mousedown', (e) => {
  if (e.button === 1) { 
    isPanning = true;
    e.preventDefault();
  } else if (e.button === 0 && !isDrawing) { 
    isDrawing = true;
    hasUnsavedChanges = true;
    
    const brushSize = parseInt(brushSizeInput.value, 10);
    const color = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
    
    currentStroke = {
      width: brushSize,
      color: color,
      points: [{
        x: (e.clientX - cameraX) / scale,
        y: (e.clientY - cameraY) / scale
      }]
    };
    strokes.push(currentStroke);
    
    startRecognitionStroke(e.clientX, e.clientY);
  }
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  markDirty();
});

window.addEventListener('mousemove', (e) => {
  if (isPanning) {
    cameraX += e.clientX - lastMouseX;
    cameraY += e.clientY - lastMouseY;
    markDirty();
  } else if (isDrawing && currentStroke) {
    currentStroke.points.push({
      x: (e.clientX - cameraX) / scale,
      y: (e.clientY - cameraY) / scale
    });
    appendRecognitionPoint(e.clientX, e.clientY);
    markDirty();
  }
  
  if (!is3DMode) {
    const cursor = document.getElementById('custom-cursor');
    if (cursor) {
      cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate3d(-50%, -50%, 0)`;
    }
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 1) {
    isPanning = false;
  } else if (e.button === 0) {
    if (isDrawing && !is3DMode) {
      endRecognitionStroke();
    }
    isDrawing = false;
    currentStroke = null;
  }
  markDirty();
});

let isSpacePressed = false;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    is3DMode = !is3DMode;
    
    if (is3DMode) {
      recognitionEngine.flushNow();
    }
    
    if (is3DMode) {
      document.body.classList.add('mode-3d');
      canvas.classList.add('pointer-events-none');
      if (window.resumeThreeRender) window.resumeThreeRender();
    } else {
      document.body.classList.remove('mode-3d');
      canvas.classList.remove('pointer-events-none');
      drawer.classList.remove('drawer-open');
      drawerToggleBtn?.classList.remove('shifted');
      if (window.pauseThreeRender) window.pauseThreeRender();
    }
    markDirty();
  } else if (e.code === 'Space' && !isSpacePressed) {
    if (is3DMode) return; // don't paint invisible strokes onto the 2D layer while in 3D
    e.preventDefault(); // prevent scrolling
    isSpacePressed = true;
    if (!isPanning && !isDrawing) {
      isDrawing = true;
      hasUnsavedChanges = true;
      const brushSize = parseInt(brushSizeInput.value, 10);
      const color = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
      
      currentStroke = {
        width: brushSize,
        color: color,
        points: [{
          x: (lastMouseX - cameraX) / scale,
          y: (lastMouseY - cameraY) / scale
        }]
      };
      strokes.push(currentStroke);
      startRecognitionStroke(lastMouseX, lastMouseY);
      markDirty();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    isSpacePressed = false;
    if (isDrawing) {
      endRecognitionStroke();
      isDrawing = false;
      currentStroke = null;
      markDirty();
    }
  }
});

function render() {
  if (isDirty) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    
    if (!is3DMode) {
      // Dim the 3D background in 2D mode
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    }
    
    ctx.save();
    ctx.translate(cameraX, cameraY);
    ctx.scale(scale, scale);
    
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    for (const stroke of strokes) {
      if (stroke.points.length === 0) continue;
      
      ctx.beginPath();
      ctx.lineWidth = stroke.width;
      ctx.strokeStyle = stroke.color;
      
      const pts = stroke.points;
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
    
    // Custom cursor rendering has been moved to DOM/CSS in mousemove handler.
    isDirty = isDrawing;
  }
  requestAnimationFrame(render);
}

requestAnimationFrame(render);

// --- Auto-Save Logic (Local Storage) ---
let isStorageFull = false;

window.saveSession = function() {
  if (!hasUnsavedChanges || isStorageFull) return;
  try {
    localStorage.setItem('art-trainer-strokes', JSON.stringify(strokes));
    console.log('Session auto-saved locally.');
    hasUnsavedChanges = false;
  } catch (err) {
    if (err.name === 'QuotaExceededError') {
      isStorageFull = true;
      const warning = document.getElementById('storage-warning');
      if (warning) warning.style.display = 'block';
    }
    console.error('Failed to auto-save session locally:', err);
  }
};

setInterval(window.saveSession, SAVE_INTERVAL_MS);
window.addEventListener('beforeunload', () => window.saveSession());

// --- Download PNG Logic ---
document.getElementById('download-btn')?.addEventListener('click', (e) => {
  if (strokes.length === 0) {
    alert("Nothing to download yet!");
    return;
  }

  // Calculate Bounding Box (in logical unscaled coordinates)
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  for (const stroke of strokes) {
    const r = stroke.width / 2;
    for (const p of stroke.points) {
      if (p.x - r < minX) minX = p.x - r;
      if (p.y - r < minY) minY = p.y - r;
      if (p.x + r > maxX) maxX = p.x + r;
      if (p.y + r > maxY) maxY = p.y + r;
    }
  }

  const padding = 50;
  const width = Math.ceil(maxX - minX + padding * 2);
  const height = Math.ceil(maxY - minY + padding * 2);

  if (width <= 0 || height <= 0 || width > 10000 || height > 10000) {
     alert("Drawing is too large to safely generate a PNG.");
     return;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const octx = offscreen.getContext('2d');

  // Fill white/bg color
  octx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-color').trim();
  octx.fillRect(0, 0, width, height);

  octx.translate(-minX + padding, -minY + padding);
  octx.lineCap = 'round';
  octx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    octx.beginPath();
    octx.lineWidth = stroke.width;
    octx.strokeStyle = stroke.color;
    
    const pts = stroke.points;
    octx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      octx.lineTo(pts[i].x, pts[i].y);
    }
    octx.stroke();
  }

  const dataUrl = offscreen.toDataURL('image/png');
  
  if (!e.ctrlKey) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `art-trainer-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } else {
    offscreen.toBlob(async (blob) => {
      try {
        if (typeof window.showDirectoryPicker !== 'function') {
          alert("Direct folder access is blocked by your browser when running offline (file://).\n\nTo save files:\n- Hold CTRL + Click to use standard downloads.\n- OR run 'node server.js' to unlock direct saving!");
          return;
        }
        if (!window.dirHandle) {
          window.dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        }
        const filename = `art-trainer-${Date.now()}.png`;
        const fileHandle = await window.dirHandle.getFileHandle(filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        
        const btn = document.getElementById('download-btn');
        const originalColor = btn.style.color;
        btn.style.color = '#4ade80'; // Success green
        setTimeout(() => btn.style.color = originalColor, 1000);
      } catch (err) {
        console.error("Save failed or cancelled:", err);
      }
    });
  }
});

// --- Clear Canvas Logic ---
document.getElementById('clear-btn')?.addEventListener('click', () => {
  recognitionEngine.reset();
  if (strokes.length > 0) {
    strokes = [];
    hasUnsavedChanges = true;
    markDirty();
    window.saveSession();
  }
});

// --- Reference Drawer Logic ---

drawerToggleBtn?.addEventListener('click', () => {
  drawer.classList.toggle('drawer-open');
  drawerToggleBtn.classList.toggle('shifted');
});

addRefBtn?.addEventListener('click', () => {
  refUpload.click();
});

function addModelToDrawer(modelUrl, isLocalUrl = false, targetGallery = refGallery, labelName = null) {
  const container = document.createElement('div');
  container.className = 'reference-model-container';
  
  if (labelName) {
    const label = document.createElement('div');
    label.style.position = 'absolute';
    label.style.top = '4px';
    label.style.left = '8px';
    label.style.fontSize = '10px';
    label.style.fontWeight = 'bold';
    label.style.pointerEvents = 'none';
    label.style.zIndex = '10';
    label.innerText = labelName;
    container.appendChild(label);
  }
  
  // Create thumbnail image instead of a full model-viewer instance
  const thumb = document.createElement('img');
  thumb.style.width = '100%';
  thumb.style.height = '100%';
  thumb.style.objectFit = 'contain';
  
  if (labelName) {
    // It's a primitive shape, generate a thumbnail
    thumb.src = generateThumbnail(labelName);
  } else {
    // Custom uploaded model placeholder
    thumb.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>';
    thumb.style.padding = '32px';
    thumb.style.opacity = '0.5';
  }
  
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'reference-delete-btn';
  deleteBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  `;
  
  const useBtn = document.createElement('button');
  useBtn.className = 'reference-use-btn';
  useBtn.innerText = 'Use';
  useBtn.addEventListener('click', () => {
    if (labelName) {
      loadParametricShape(labelName);
    } else {
      loadCustomModel(modelUrl);
    }
  });
  
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    container.remove();
    if (!isLocalUrl) {
      URL.revokeObjectURL(modelUrl);
    }
  });
  
  container.appendChild(thumb);
  container.appendChild(useBtn);
  if (!labelName) {
    // Only custom models get a delete button
    container.appendChild(deleteBtn);
  }
  targetGallery.appendChild(container);
}

refUpload?.addEventListener('change', (e) => {
  const files = Array.from(e.target.files);
  files.forEach(file => {
    if (!file.name.endsWith('.glb') && !file.name.endsWith('.gltf')) {
      alert("Only .glb or .gltf files are supported.");
      return;
    }
    
    // Create an object URL from the local file
    const modelUrl = URL.createObjectURL(file);
    addModelToDrawer(modelUrl, true);
  });
  
  // Clear input so same file can be selected again if needed
  refUpload.value = '';
});

// Helper to safely load base64 as a native Blob URL to bypass any strict data URI policies
function loadBase64AsBlobUrl(dataUrl) {
  const parts = dataUrl.split(',');
  const contentType = parts[0].split(':')[1].split(';')[0];
  const b64 = parts[1];
  const raw = window.atob(b64);
  const rawLength = raw.length;
  const uInt8Array = new Uint8Array(rawLength);
  for (let i = 0; i < rawLength; ++i) {
    uInt8Array[i] = raw.charCodeAt(i);
  }
  const blob = new Blob([uInt8Array], { type: contentType });
  return URL.createObjectURL(blob);
}

// Pre-load default primitive shapes into the primitive grids
for (const name of Object.keys(shapeDefinitions)) {
  let targetGallery = gallery3D;
  if (name.includes('Plane')) {
    targetGallery = gallery2D;
  } else if (name.includes('Line')) {
    targetGallery = gallery1D;
  }
  
  addModelToDrawer(null, true, targetGallery, name);
}

// Pause Three.js render loop initially since we start in 2D mode
if (!is3DMode && window.pauseThreeRender) {
  window.pauseThreeRender();
}
