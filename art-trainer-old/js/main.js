/**
 * main.js — App Initialization & Wiring.
 * The single entry point that creates all modules and connects them.
 */

import { appState, RESOLUTIONS, createEmptyGrid } from './state.js';
import { CanvasEngine } from './canvas.js';
import { GridOverlay } from './grid.js';
import { InputHandler } from './input.js';
import { HistoryManager } from './history.js';
import { getChallengeById, isChallengeUnlocked, getOverallProgress } from './challenges.js';
import { Sidebar } from './sidebar.js';
import { Toolbar } from './toolbar.js';
import { SettingsPanel } from './settings-panel.js';
import { FeedbackRenderer, launchConfetti } from './feedback.js';
import {
  loadProgress, saveProgress, getCompletedPhase, setCompletedPhase,
  incrementAttempts, saveChallengeSettings, loadChallengeSettings, buildProgressMap
} from './progress.js';

// ── Globals ──
let canvasEngine, gridOverlay, inputHandler, historyManager;
let sidebar, toolbar, settingsPanel, feedbackRenderer;
let progressData;

// ── DOM References ──
const drawingCanvas = document.getElementById('drawing-canvas');
const gridCanvas = document.getElementById('grid-canvas');
const feedbackCanvas = document.getElementById('feedback-canvas');
const canvasContainer = document.getElementById('canvas-container');
const canvasViewport = document.getElementById('canvas-viewport');
const resolutionSelect = document.getElementById('resolution-select');
const challengeNameEl = document.getElementById('challenge-name');
const challengeInstructionsEl = document.getElementById('challenge-instructions');
const phaseBadgeEl = document.getElementById('phase-badge');
const welcomeOverlay = document.getElementById('welcome-overlay');
const feedbackArea = document.getElementById('feedback-area');

// ── Calculate optimal canvas display size ──
function calculateDisplaySize() {
  const vw = canvasViewport.clientWidth;
  const vh = canvasViewport.clientHeight;
  const available = Math.min(vw, vh) - 48; // 48px padding
  const maxSize = 640;
  const resolution = appState.get('currentResolution');
  let size = Math.min(available, maxSize);
  // Snap to multiple of resolution for pixel-perfect rendering
  size = Math.floor(size / resolution) * resolution;
  return Math.max(size, resolution); // At minimum, 1:1
}

// ── Resize all canvases ──
function resizeCanvases() {
  const displaySize = calculateDisplaySize();
  canvasEngine.setDisplaySize(displaySize);
  gridOverlay.resize(displaySize);
  feedbackRenderer.resize(displaySize);
  canvasContainer.style.width = displaySize + 'px';
  canvasContainer.style.height = displaySize + 'px';
  gridOverlay.render(canvasEngine.resolution);
}

// ── Load a challenge ──
function loadChallenge(challengeId, forcePhase = null) {
  const challenge = getChallengeById(challengeId);
  if (!challenge) return;

  const progressMap = buildProgressMap(progressData);
  if (!isChallengeUnlocked(challenge, progressMap)) return;

  appState.set('activeChallengeId', challengeId);

  // Determine phase
  const completedPhase = getCompletedPhase(progressData, challengeId);
  const phase = forcePhase || Math.min(completedPhase + 1, 6);
  appState.set('activePhase', phase);

  // Set resolution from phase
  const phaseData = challenge.phases.find(p => p.phase === phase);
  const resolution = phaseData ? phaseData.resolution : 16;
  appState.set('currentResolution', resolution);
  resolutionSelect.value = resolution;

  // Load settings
  const savedSettings = loadChallengeSettings(progressData, challengeId);
  const settings = savedSettings || { ...challenge.defaultSettings };
  appState.set(`challengeSettings.${challengeId}`, settings);

  // Reset canvas
  canvasEngine.setResolution(resolution);
  resizeCanvases();

  // Update UI
  challengeNameEl.textContent = challenge.name;
  const instructions = challenge.instructions(settings, resolution);
  challengeInstructionsEl.textContent = instructions;
  phaseBadgeEl.textContent = `Phase ${phase} / 6 — ${resolution}×${resolution}`;

  // Hide feedback
  feedbackRenderer.hide();
  appState.set('feedbackVisible', false);
  appState.set('lastValidationResult', null);
  appState.set('eraserMode', false);
  document.getElementById('btn-eraser').classList.remove('active');
  drawingCanvas.classList.remove('eraser-mode');

  // Update sidebar
  sidebar.update(progressMap);
  sidebar.updateOverallProgress(progressMap);

  // Set grid on by default for low-res phases
  if (resolution <= 64) {
    appState.set('gridVisible', true);
    document.getElementById('btn-grid').classList.add('active');
  }
  gridOverlay.render(resolution);
}

// ── Submit / Validate ──
function handleSubmit() {
  const challengeId = appState.get('activeChallengeId');
  const challenge = getChallengeById(challengeId);
  if (!challenge) return;

  const pixelGrid = canvasEngine.getPixelGridCopy();
  const strokes = appState.get('strokes');
  const settings = appState.get(`challengeSettings.${challengeId}`) || { ...challenge.defaultSettings };
  const resolution = appState.get('currentResolution');

  const result = challenge.validate(pixelGrid, strokes, settings, resolution);
  appState.set('lastValidationResult', result);
  appState.set('feedbackVisible', true);

  feedbackRenderer.show(result, resolution);
  incrementAttempts(progressData, challengeId);

  if (result.passed) {
    const currentPhase = appState.get('activePhase');
    setCompletedPhase(progressData, challengeId, currentPhase);
    launchConfetti();

    // Show phase complete overlay after a short delay
    setTimeout(() => {
      showPhaseComplete(challengeId, currentPhase);
    }, 800);
  }

  toolbar.refresh();
}

// ── Phase Complete Overlay ──
function showPhaseComplete(challengeId, completedPhase) {
  const challenge = getChallengeById(challengeId);
  const isFullyComplete = completedPhase >= 6;

  // Create overlay
  let overlay = document.querySelector('.phase-complete-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'phase-complete-overlay';
    document.body.appendChild(overlay);
  }

  const nextPhase = completedPhase + 1;
  const nextRes = challenge.phases.find(p => p.phase === nextPhase)?.resolution;

  overlay.innerHTML = `
    <div class="phase-complete-card">
      <div class="celebration-icon">${isFullyComplete ? '🏆' : '🎉'}</div>
      <h2>${isFullyComplete ? 'Challenge Complete!' : 'Phase Complete!'}</h2>
      <p>${isFullyComplete
        ? `You've mastered "${challenge.name}" at all resolutions!`
        : `Phase ${completedPhase} done! Next: ${nextRes}×${nextRes}`
      }</p>
      <button class="btn btn-primary btn-glow" id="btn-next-phase">
        ${isFullyComplete ? 'Back to Challenges' : `Start Phase ${nextPhase} →`}
      </button>
    </div>
  `;

  overlay.classList.add('visible');

  document.getElementById('btn-next-phase').addEventListener('click', () => {
    overlay.classList.remove('visible');
    if (isFullyComplete) {
      // Refresh sidebar to show completion
      const progressMap = buildProgressMap(progressData);
      sidebar.update(progressMap);
      sidebar.updateOverallProgress(progressMap);
    } else {
      loadChallenge(challengeId, nextPhase);
    }
  });
}

// ── Settings Change Handler ──
function handleSettingsChange(challengeId, settings) {
  saveChallengeSettings(progressData, challengeId, settings);
  const challenge = getChallengeById(challengeId);
  if (challenge) {
    const resolution = appState.get('currentResolution');
    challengeInstructionsEl.textContent = challenge.instructions(settings, resolution);
  }
}

// ── Resolution Override ──
function handleResolutionChange(newRes) {
  const resolution = parseInt(newRes);
  if (!RESOLUTIONS.includes(resolution)) return;
  if (resolution === appState.get('currentResolution')) return;

  // Show confirmation if there are drawn pixels
  const grid = appState.get('pixelGrid');
  const hasDrawing = grid.some(row => row.some(v => v === 1));

  if (hasDrawing) {
    showModal(
      'Change Resolution?',
      'Changing resolution will clear your current drawing. Continue?',
      () => {
        applyResolutionChange(resolution);
      }
    );
  } else {
    applyResolutionChange(resolution);
  }
}

function applyResolutionChange(resolution) {
  appState.set('currentResolution', resolution);
  canvasEngine.setResolution(resolution);
  resizeCanvases();

  // Update phase badge
  const challengeId = appState.get('activeChallengeId');
  const challenge = getChallengeById(challengeId);
  if (challenge) {
    const phaseData = challenge.phases.find(p => p.resolution === resolution);
    if (phaseData) {
      appState.set('activePhase', phaseData.phase);
      phaseBadgeEl.textContent = `Phase ${phaseData.phase} / 6 — ${resolution}×${resolution}`;
    } else {
      phaseBadgeEl.textContent = `Custom — ${resolution}×${resolution}`;
    }
    const settings = appState.get(`challengeSettings.${challengeId}`) || { ...challenge.defaultSettings };
    challengeInstructionsEl.textContent = challenge.instructions(settings, resolution);
  }

  feedbackRenderer.hide();
  gridOverlay.render(resolution);
  toolbar.refresh();
}

// ── Confirmation Modal ──
function showModal(title, message, onConfirm) {
  const backdrop = document.getElementById('modal-backdrop');
  const modal = document.getElementById('confirm-modal');
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-message').textContent = message;

  backdrop.classList.add('visible');
  modal.classList.add('visible');

  const confirmBtn = document.getElementById('modal-confirm');
  const cancelBtn = document.getElementById('modal-cancel');

  function cleanup() {
    backdrop.classList.remove('visible');
    modal.classList.remove('visible');
    confirmBtn.removeEventListener('click', onOk);
    cancelBtn.removeEventListener('click', onCancel);
  }

  function onOk() {
    cleanup();
    onConfirm();
  }

  function onCancel() {
    cleanup();
    // Restore the select to current value
    resolutionSelect.value = appState.get('currentResolution');
  }

  confirmBtn.addEventListener('click', onOk);
  cancelBtn.addEventListener('click', onCancel);
}

// ── Welcome Overlay ──
function initWelcome() {
  if (!progressData.isFirstVisit) {
    welcomeOverlay.classList.add('hidden');
    return;
  }

  document.getElementById('btn-get-started').addEventListener('click', () => {
    welcomeOverlay.classList.add('hidden');
    progressData.isFirstVisit = false;
    saveProgress(progressData);
  });
}

// ── Window Resize ──
function handleResize() {
  resizeCanvases();
}

// ── Initialize Everything ──
function init() {
  // Load persisted data
  progressData = loadProgress();

  // Create modules
  canvasEngine = new CanvasEngine(drawingCanvas);
  gridOverlay = new GridOverlay(gridCanvas);
  historyManager = new HistoryManager(canvasEngine);
  feedbackRenderer = new FeedbackRenderer(feedbackCanvas, feedbackArea);

  inputHandler = new InputHandler(drawingCanvas, canvasEngine, historyManager);

  // Create UI modules
  const progressMap = buildProgressMap(progressData);

  sidebar = new Sidebar(
    document.getElementById('challenge-list'),
    progressMap,
    (challengeId) => loadChallenge(challengeId)
  );

  toolbar = new Toolbar({
    historyManager,
    canvasEngine,
    gridOverlay,
    onSubmit: handleSubmit,
    onOpenSettings: () => settingsPanel.open()
  });

  settingsPanel = new SettingsPanel(handleSettingsChange);

  // Resolution dropdown
  resolutionSelect.addEventListener('change', (e) => {
    handleResolutionChange(e.target.value);
  });

  // Window resize
  window.addEventListener('resize', handleResize);

  // Context loss recovery
  drawingCanvas.addEventListener('contextlost', (e) => {
    e.preventDefault();
    console.warn('Canvas context lost');
  });
  drawingCanvas.addEventListener('contextrestored', () => {
    canvasEngine.render();
  });

  // Welcome
  initWelcome();

  // Load first challenge
  loadChallenge('straight-lines');

  // Set grid button active by default
  document.getElementById('btn-grid').classList.add('active');

  // Update overall progress
  sidebar.updateOverallProgress(progressMap);

  // Listen for drawing to validate and refresh toolbar
  drawingCanvas.addEventListener('mouseup', () => {
    setTimeout(() => {
      handleSubmit();
      toolbar.refresh();
    }, 0);
  });

  console.log('🎨 Art Trainer initialized!');
}

// Boot
document.addEventListener('DOMContentLoaded', init);
