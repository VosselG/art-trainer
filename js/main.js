const canvas = document.getElementById('infinite-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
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
  if (e.code === 'Space' && !isSpacePressed) {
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
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-color').trim();
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    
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
      
      ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
      ctx.lineWidth = 1;
      ctx.globalCompositeOperation = 'difference'; 
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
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
