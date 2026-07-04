const canvas = document.getElementById('infinite-canvas');
const ctx = canvas.getContext('2d'); // Ensure alpha is true (default) for transparency in 3D mode!
const brushSizeInput = document.getElementById('brush-size');
const sizeDisplay = document.getElementById('size-display');

let cameraX = 0;
let cameraY = 0;
let scale = 1;
let isPanning = false;
let isDrawing = false;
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

// Session auto-save
const sessionId = 'session_' + Date.now();
let hasUnsavedChanges = false;
const SAVE_INTERVAL_MS = 2 * 60 * 1000;

let is3DMode = false;
const mainSceneViewer = document.getElementById('main-scene-viewer');

// Reference Drawer elements
const drawer = document.getElementById('reference-drawer');
const drawerToggleBtn = document.getElementById('drawer-toggle-btn');
const addRefBtn = document.getElementById('add-ref-btn');
const refUpload = document.getElementById('reference-upload');
const refGallery = document.getElementById('reference-gallery');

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

brushSizeInput.addEventListener('input', (e) => {
  sizeDisplay.textContent = `${e.target.value}px`;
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
  }
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  markDirty();
});

window.addEventListener('mousemove', (e) => {
  if (isPanning) {
    cameraX += e.clientX - lastMouseX;
    cameraY += e.clientY - lastMouseY;
  } else if (isDrawing && currentStroke) {
    currentStroke.points.push({
      x: (e.clientX - cameraX) / scale,
      y: (e.clientY - cameraY) / scale
    });
  }
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  markDirty();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 1) {
    isPanning = false;
  } else if (e.button === 0) {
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
      document.body.classList.add('mode-3d');
      canvas.classList.add('pointer-events-none');
    } else {
      document.body.classList.remove('mode-3d');
      canvas.classList.remove('pointer-events-none');
      drawer.classList.remove('drawer-open');
      drawerToggleBtn?.classList.remove('shifted');
    }
    markDirty();
  } else if (e.code === 'Space' && !isSpacePressed) {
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
      markDirty();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    isSpacePressed = false;
    if (isDrawing) {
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
    
    // Draw dynamic cursor footprint (drawn outside of scale so we use screen coords)
    if (!isPanning && !isDrawing) {
      const brushSize = parseInt(brushSizeInput.value, 10);
      const radius = (brushSize / 2) * scale;
      
      const crosshairOuter = Math.max(12, radius + 6);
      const crosshairInner = radius + 2;
      
      ctx.beginPath();
      
      // Draw reticle crosshairs
      ctx.moveTo(lastMouseX - crosshairOuter, lastMouseY);
      ctx.lineTo(lastMouseX - crosshairInner, lastMouseY);
      
      ctx.moveTo(lastMouseX + crosshairInner, lastMouseY);
      ctx.lineTo(lastMouseX + crosshairOuter, lastMouseY);
      
      ctx.moveTo(lastMouseX, lastMouseY - crosshairOuter);
      ctx.lineTo(lastMouseX, lastMouseY - crosshairInner);
      
      ctx.moveTo(lastMouseX, lastMouseY + crosshairInner);
      ctx.lineTo(lastMouseX, lastMouseY + crosshairOuter);
      
      // Draw actual brush circle
      if (radius >= 0.5) {
        ctx.moveTo(lastMouseX + radius, lastMouseY);
        ctx.arc(lastMouseX, lastMouseY, radius, 0, Math.PI * 2);
      }
      
      // Draw a highly visible white stroke with a black shadow/outline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1;
      
      // Add a subtle drop shadow to make it visible against light 3D models
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 4;
      
      ctx.stroke();
      
      // Reset shadow for the rest of the drawing
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }
    
    isDirty = isDrawing;
  }
  requestAnimationFrame(render);
}

requestAnimationFrame(render);

// --- Auto-Save Logic (Local Storage) ---
window.saveSession = function() {
  if (!hasUnsavedChanges) return;
  try {
    localStorage.setItem('art-trainer-strokes', JSON.stringify(strokes));
    console.log('Session auto-saved locally.');
    hasUnsavedChanges = false;
  } catch (err) {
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

function addModelToDrawer(modelUrl, isLocalUrl = false) {
  const container = document.createElement('div');
  container.className = 'reference-model-container';
  
  const viewer = document.createElement('model-viewer');
  viewer.src = modelUrl;
  viewer.setAttribute('camera-controls', 'true');
  viewer.setAttribute('auto-rotate', 'true');
  viewer.setAttribute('shadow-intensity', '1');
  viewer.setAttribute('environment-image', 'legacy');
  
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
    mainSceneViewer.src = modelUrl;
  });
  
  deleteBtn.addEventListener('click', () => {
    if (isLocalUrl) URL.revokeObjectURL(modelUrl); // Free up memory if it was an object URL
    container.remove();
  });
  
  container.appendChild(viewer);
  container.appendChild(useBtn);
  container.appendChild(deleteBtn);
  refGallery.appendChild(container);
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

// Pre-load default testing cube from the local base64 data to perfectly bypass file:// CORS
if (typeof defaultCubeData !== 'undefined') {
  const blobUrl = loadBase64AsBlobUrl(defaultCubeData);
  addModelToDrawer(blobUrl, true);
}
