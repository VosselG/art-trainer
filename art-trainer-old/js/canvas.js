/**
 * canvas.js — Canvas Rendering Engine.
 * Manages the pixel grid, renders to <canvas>, and provides
 * pixel-level read/write access.
 */

import { appState, createEmptyGrid } from './state.js';

class CanvasEngine {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d', { willReadFrequently: true });
    this.resolution = 16;
    this.displaySize = 512;
    this.timestamps = {};
    this.isAnimating = false;
  }

  /** Set the logical resolution, resize the canvas, and clear the grid. */
  setResolution(res) {
    this.resolution = res;
    this.canvas.width = res;
    this.canvas.height = res;
    this.timestamps = {};
    appState.set('pixelGrid', createEmptyGrid(res));
    appState.set('strokes', []);
    appState.set('undoStack', []);
    appState.set('redoStack', []);
    this.render();
  }

  /** Update the CSS display size of the canvas. */
  setDisplaySize(size) {
    this.displaySize = size;
    this.canvas.style.width = size + 'px';
    this.canvas.style.height = size + 'px';
  }

  /** Set a single pixel on the grid. */
  setPixel(x, y, value = 1) {
    if (x < 0 || x >= this.resolution || y < 0 || y >= this.resolution) return;
    const grid = appState.get('pixelGrid');
    grid[y][x] = value;
    
    // Delete timestamp so it is rendered fully solid while being drawn
    delete this.timestamps[`${x},${y}`];
  }

  /** Assign a timestamp to an entire stroke to start fading it together. */
  setStrokeTimestamps(pixels, time) {
    for (const p of pixels) {
      this.timestamps[`${p.x},${p.y}`] = time;
    }
    this.render(); // Ensure animation loop starts
  }

  /** Get a single pixel value. */
  getPixel(x, y) {
    if (x < 0 || x >= this.resolution || y < 0 || y >= this.resolution) return 0;
    return appState.get('pixelGrid')[y][x];
  }

  /** Start the animation loop if not running. */
  render() {
    if (!this.isAnimating) {
      this.startAnimation();
    }
  }

  /** Fade animation loop */
  startAnimation() {
    if (this.isAnimating) return;
    this.isAnimating = true;
    const fadeDuration = 3000; // 3 seconds to fully fade

    const loop = () => {
      let hasActive = false;
      const now = Date.now();
      const res = this.resolution;
      const grid = appState.get('pixelGrid');

      // Clear visual canvas
      this.ctx.fillStyle = '#FFFFFF';
      this.ctx.fillRect(0, 0, res, res);

      for (let y = 0; y < res; y++) {
        for (let x = 0; x < res; x++) {
          if (grid[y][x] === 1) {
            const ts = this.timestamps[`${x},${y}`];
            if (ts) {
              const age = now - ts;
              if (age < fadeDuration) {
                const opacity = Math.max(0, 1 - Math.pow(age / fadeDuration, 1.5)); // slight ease out
                this.ctx.fillStyle = `rgba(0, 0, 0, ${opacity})`;
                this.ctx.fillRect(x, y, 1, 1);
                hasActive = true;
              }
            } else {
              // No timestamp (currently being drawn or persistent) -> solid black
              this.ctx.fillStyle = `rgba(0, 0, 0, 1)`;
              this.ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }

      if (hasActive) {
        requestAnimationFrame(loop);
      } else {
        this.isAnimating = false;
      }
    };
    
    requestAnimationFrame(loop);
  }

  /** Return a deep copy of the pixel grid for validation or undo. */
  getPixelGridCopy() {
    return appState.get('pixelGrid').map(row => [...row]);
  }

  /** Load a pixel grid snapshot (for undo/redo). */
  loadGrid(grid) {
    appState.set('pixelGrid', grid.map(row => [...row]));
    
    // Reset timestamps so undone/redone pixels flash and fade again
    this.timestamps = {};
    const now = Date.now();
    for (let y = 0; y < this.resolution; y++) {
      for (let x = 0; x < this.resolution; x++) {
        if (grid[y][x] === 1) {
          this.timestamps[`${x},${y}`] = now;
        }
      }
    }
    
    this.render();
  }

  /** Clear the canvas. */
  clear() {
    appState.set('pixelGrid', createEmptyGrid(this.resolution));
    appState.set('strokes', []);
    this.timestamps = {};
    // Trigger render once to paint white and stop loop
    if (!this.isAnimating) {
      this.isAnimating = true;
      requestAnimationFrame(() => {
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.fillRect(0, 0, this.resolution, this.resolution);
        this.isAnimating = false;
      });
    }
  }
}

export { CanvasEngine };
