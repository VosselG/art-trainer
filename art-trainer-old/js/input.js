/**
 * input.js — Mouse Interaction Handler.
 * Captures mouse events, maps screen coords to logical pixels,
 * uses Bresenham interpolation, and records strokes.
 */

import { appState } from './state.js';

/** Bresenham's line algorithm — returns all pixels between two points. */
function bresenhamLine(x0, y0, x1, y1) {
  const points = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    points.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx)  { err += dx; y0 += sy; }
  }
  return points;
}

/** Convert screen coordinates to logical pixel coordinates. */
function screenToLogical(event, canvas, resolution) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = resolution / rect.width;
  const scaleY = resolution / rect.height;
  const x = Math.floor((event.clientX - rect.left) * scaleX);
  const y = Math.floor((event.clientY - rect.top) * scaleY);
  return {
    x: Math.max(0, Math.min(resolution - 1, x)),
    y: Math.max(0, Math.min(resolution - 1, y))
  };
}

class InputHandler {
  constructor(canvas, canvasEngine, historyManager) {
    this.canvas = canvas;
    this.engine = canvasEngine;
    this.history = historyManager;
    this.isDrawing = false;
    this.currentStroke = [];
    this.lastPixel = null;
    this.frameRequested = false;
    this.pendingPixels = [];

    this.controller = new AbortController();
    this._bindEvents();
  }

  _bindEvents() {
    const opts = { signal: this.controller.signal };
    this.canvas.addEventListener('mousedown', (e) => this._onMouseDown(e), opts);
    this.canvas.addEventListener('mousemove', (e) => this._onMouseMove(e), opts);
    this.canvas.addEventListener('mouseup', (e) => this._onMouseUp(e), opts);
    this.canvas.addEventListener('mouseleave', (e) => this._onMouseLeave(e), opts);
    // Handle re-entry while button is held
    this.canvas.addEventListener('mouseenter', (e) => {
      if (e.buttons === 1) {
        this._onMouseDown(e);
      }
    }, opts);
    // Prevent context menu on right-click
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts);
  }

  _onMouseDown(event) {
    if (event.button !== 0) return; // Left button only
    this.isDrawing = true;
    appState.set('isDrawing', true);

    // Save snapshot for undo BEFORE drawing
    this.history.pushUndo(this.engine.getPixelGridCopy());

    const pixel = screenToLogical(event, this.canvas, this.engine.resolution);
    const value = appState.get('eraserMode') ? 0 : 1;
    this.currentStroke = [pixel];
    this.lastPixel = pixel;
    this.engine.setPixel(pixel.x, pixel.y, value);
    this.engine.render();

    // Hide feedback when user starts drawing again
    appState.set('feedbackVisible', false);
    appState.set('lastValidationResult', null);
  }

  _onMouseMove(event) {
    if (!this.isDrawing) return;
    const pixel = screenToLogical(event, this.canvas, this.engine.resolution);
    const value = appState.get('eraserMode') ? 0 : 1;

    if (this.lastPixel) {
      const interpolated = bresenhamLine(
        this.lastPixel.x, this.lastPixel.y,
        pixel.x, pixel.y
      );
      for (const p of interpolated) {
        this.engine.setPixel(p.x, p.y, value);
        this.currentStroke.push(p);
      }
    } else {
      this.engine.setPixel(pixel.x, pixel.y, value);
      this.currentStroke.push(pixel);
    }

    this.lastPixel = pixel;

    // Batch render with requestAnimationFrame
    if (!this.frameRequested) {
      this.frameRequested = true;
      requestAnimationFrame(() => {
        this.engine.render();
        this.frameRequested = false;
      });
    }
  }

  _onMouseUp(event) {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    appState.set('isDrawing', false);
    if (this.currentStroke.length > 0) {
      const strokes = appState.get('strokes');
      strokes.push({
        pixels: [...this.currentStroke],
        isEraser: appState.get('eraserMode')
      });
      
      // Start fading out the completed stroke as a single unit
      this.engine.setStrokeTimestamps(this.currentStroke, Date.now());
    }
    this.currentStroke = [];
    this.lastPixel = null;
  }

  _onMouseLeave(event) {
    if (this.isDrawing) {
      this._onMouseUp(event);
    }
  }

  /** Destroy all event listeners. */
  destroy() {
    this.controller.abort();
  }
}

export { InputHandler };
