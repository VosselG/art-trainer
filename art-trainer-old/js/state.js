/**
 * state.js — Central state management with pub/sub.
 * Single source of truth for the entire application.
 */

const RESOLUTIONS = [16, 32, 64, 128, 256, 512];

function createInitialState() {
  return {
    // Global
    currentResolution: 16,
    gridVisible: true,
    gridOpacity: 0.3,
    isFirstVisit: true,
    eraserMode: false,

    // Challenge
    activeChallengeId: 'straight-lines',
    activePhase: 1,
    challengeSettings: {},

    // Drawing
    pixelGrid: createEmptyGrid(16),
    strokes: [],
    isDrawing: false,

    // History
    undoStack: [],
    redoStack: [],

    // Validation
    lastValidationResult: null,
    feedbackVisible: false,

    // Progress
    progress: {}
  };
}

function createEmptyGrid(resolution) {
  return Array.from({ length: resolution }, () => Array(resolution).fill(0));
}

class StateManager {
  constructor() {
    this.state = createInitialState();
    this.listeners = new Map();
  }

  get(path) {
    const keys = path.split('.');
    let current = this.state;
    for (const key of keys) {
      if (current == null) return undefined;
      current = current[key];
    }
    return current;
  }

  set(path, value) {
    const keys = path.split('.');
    let current = this.state;
    for (let i = 0; i < keys.length - 1; i++) {
      if (current[keys[i]] == null) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;
    this.notify(path);
  }

  subscribe(path, callback) {
    if (!this.listeners.has(path)) {
      this.listeners.set(path, new Set());
    }
    this.listeners.get(path).add(callback);
    return () => this.listeners.get(path)?.delete(callback);
  }

  notify(path) {
    for (const [subscribedPath, callbacks] of this.listeners) {
      if (path.startsWith(subscribedPath) || subscribedPath.startsWith(path)) {
        for (const cb of callbacks) {
          cb(this.state);
        }
      }
    }
  }

  /** Bulk update without firing per-key notifications. Fires a single '*' notification. */
  batch(updates) {
    for (const [path, value] of Object.entries(updates)) {
      const keys = path.split('.');
      let current = this.state;
      for (let i = 0; i < keys.length - 1; i++) {
        if (current[keys[i]] == null) current[keys[i]] = {};
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = value;
    }
    this.notify('*');
  }
}

const appState = new StateManager();

export { appState, RESOLUTIONS, createEmptyGrid };
