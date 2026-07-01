/**
 * toolbar.js — Toolbar button handlers.
 */

import { appState } from './state.js';

class Toolbar {
  constructor({ historyManager, canvasEngine, gridOverlay, onSubmit, onOpenSettings }) {
    this.history = historyManager;
    this.engine = canvasEngine;
    this.grid = gridOverlay;
    this.onSubmit = onSubmit;
    this.onOpenSettings = onOpenSettings;

    this._bindButtons();
    this._bindKeyboard();
    this._updateButtonStates();
  }

  _bindButtons() {
    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.redo());
    document.getElementById('btn-clear').addEventListener('click', () => this.clear());
    document.getElementById('btn-grid').addEventListener('click', () => this.toggleGrid());
    document.getElementById('btn-eraser').addEventListener('click', () => this.toggleEraser());
    document.getElementById('btn-settings').addEventListener('click', () => this.onOpenSettings());
  }

  _bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        this.undo();
      } else if (e.ctrlKey && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
        e.preventDefault();
        this.redo();
      } else if (e.key === 'g') {
        this.toggleGrid();
      } else if (e.key === 'e') {
        this.toggleEraser();
      }
    });
  }

  undo() {
    if (this.history.undo()) {
      this._updateButtonStates();
    }
  }

  redo() {
    if (this.history.redo()) {
      this._updateButtonStates();
    }
  }

  clear() {
    // Save undo snapshot before clearing
    this.history.pushUndo(this.engine.getPixelGridCopy());
    this.engine.clear();
    appState.set('feedbackVisible', false);
    appState.set('lastValidationResult', null);
    this._updateButtonStates();
  }

  toggleGrid() {
    const current = appState.get('gridVisible');
    appState.set('gridVisible', !current);
    const btn = document.getElementById('btn-grid');
    btn.classList.toggle('active', !current);
    this.grid.render(this.engine.resolution);
  }

  toggleEraser() {
    const current = appState.get('eraserMode');
    appState.set('eraserMode', !current);
    const btn = document.getElementById('btn-eraser');
    btn.classList.toggle('active', !current);
    const canvas = document.getElementById('drawing-canvas');
    canvas.classList.toggle('eraser-mode', !current);
  }

  _updateButtonStates() {
    document.getElementById('btn-undo').disabled = !this.history.canUndo();
    document.getElementById('btn-redo').disabled = !this.history.canRedo();
  }

  /** Called after any drawing action to refresh button states. */
  refresh() {
    this._updateButtonStates();
  }
}

export { Toolbar };
