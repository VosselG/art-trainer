/**
 * grid.js — Grid Overlay Renderer.
 * Draws pixel-grid lines on a separate canvas layer.
 */

import { appState } from './state.js';

class GridOverlay {
  constructor(gridCanvas) {
    this.canvas = gridCanvas;
    this.ctx = gridCanvas.getContext('2d');
  }

  /** Resize the grid canvas to match display size. */
  resize(displaySize) {
    // Use devicePixelRatio for crisp lines on HiDPI
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = displaySize * dpr;
    this.canvas.height = displaySize * dpr;
    this.canvas.style.width = displaySize + 'px';
    this.canvas.style.height = displaySize + 'px';
    this.ctx.scale(dpr, dpr);
    this.displaySize = displaySize;
  }

  /** Render grid lines. */
  render(resolution) {
    const visible = appState.get('gridVisible');
    const opacity = appState.get('gridOpacity');
    const size = this.displaySize;

    const dpr = window.devicePixelRatio || 1;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.clearRect(0, 0, size, size);

    if (!visible) return;

    const cellSize = size / resolution;

    // Don't render grid if cells are too small to see
    if (cellSize < 3) return;

    this.ctx.strokeStyle = `rgba(0, 0, 0, ${opacity})`;
    this.ctx.lineWidth = 1;

    for (let i = 0; i <= resolution; i++) {
      const pos = Math.floor(i * cellSize) + 0.5;
      this.ctx.beginPath();
      this.ctx.moveTo(pos, 0);
      this.ctx.lineTo(pos, size);
      this.ctx.stroke();
      this.ctx.beginPath();
      this.ctx.moveTo(0, pos);
      this.ctx.lineTo(size, pos);
      this.ctx.stroke();
    }
  }

  /** Show or hide the grid. */
  setVisible(visible) {
    appState.set('gridVisible', visible);
  }
}

export { GridOverlay };
