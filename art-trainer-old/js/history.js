/**
 * history.js — Undo/Redo Stack Manager.
 * Stores pixel grid snapshots for undo/redo.
 */

import { appState } from './state.js';

const MAX_UNDO_DEPTH = 50;

class HistoryManager {
  constructor(canvasEngine) {
    this.engine = canvasEngine;
  }

  /** Push a snapshot onto the undo stack. Clears the redo stack. */
  pushUndo(gridSnapshot) {
    const stack = appState.get('undoStack');
    stack.push(gridSnapshot);
    if (stack.length > MAX_UNDO_DEPTH) {
      stack.shift();
    }
    appState.set('redoStack', []);
  }

  /** Undo: restore previous grid state. */
  undo() {
    const undoStack = appState.get('undoStack');
    if (undoStack.length === 0) return false;
    const currentGrid = this.engine.getPixelGridCopy();
    const redoStack = appState.get('redoStack');
    redoStack.push(currentGrid);
    const previousGrid = undoStack.pop();
    this.engine.loadGrid(previousGrid);
    return true;
  }

  /** Redo: restore next grid state. */
  redo() {
    const redoStack = appState.get('redoStack');
    if (redoStack.length === 0) return false;
    const currentGrid = this.engine.getPixelGridCopy();
    const undoStack = appState.get('undoStack');
    undoStack.push(currentGrid);
    const nextGrid = redoStack.pop();
    this.engine.loadGrid(nextGrid);
    return true;
  }

  /** Check if undo/redo are available. */
  canUndo() {
    return appState.get('undoStack').length > 0;
  }

  canRedo() {
    return appState.get('redoStack').length > 0;
  }
}

export { HistoryManager };
