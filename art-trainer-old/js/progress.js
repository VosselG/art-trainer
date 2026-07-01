/**
 * progress.js — LocalStorage persistence layer.
 */

const STORAGE_KEY = 'art-trainer-progress';

function createDefaultProgress() {
  return {
    version: 1,
    lastUpdated: new Date().toISOString(),
    isFirstVisit: true,
    challengeProgress: {},
    challengeSettings: {},
    globalSettings: {
      gridVisible: true,
      gridOpacity: 0.3
    }
  };
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const data = JSON.parse(raw);
    // Basic validation
    if (!data || typeof data !== 'object' || !data.version) {
      return createDefaultProgress();
    }
    return data;
  } catch (e) {
    console.error('Failed to load progress, resetting:', e);
    return createDefaultProgress();
  }
}

function saveProgress(data) {
  try {
    data.lastUpdated = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save progress:', e);
  }
}

function getCompletedPhase(progressData, challengeId) {
  return progressData.challengeProgress[challengeId]?.highestPhaseCompleted || 0;
}

function setCompletedPhase(progressData, challengeId, phase) {
  if (!progressData.challengeProgress[challengeId]) {
    progressData.challengeProgress[challengeId] = {
      highestPhaseCompleted: 0,
      attempts: 0,
      phaseHistory: {}
    };
  }
  const entry = progressData.challengeProgress[challengeId];
  if (phase > entry.highestPhaseCompleted) {
    entry.highestPhaseCompleted = phase;
  }
  entry.attempts = (entry.attempts || 0) + 1;
  entry.phaseHistory[phase] = {
    completedAt: new Date().toISOString(),
    attempts: (entry.phaseHistory[phase]?.attempts || 0) + 1
  };
  saveProgress(progressData);
}

function incrementAttempts(progressData, challengeId) {
  if (!progressData.challengeProgress[challengeId]) {
    progressData.challengeProgress[challengeId] = {
      highestPhaseCompleted: 0,
      attempts: 0,
      phaseHistory: {}
    };
  }
  progressData.challengeProgress[challengeId].attempts++;
  saveProgress(progressData);
}

function saveChallengeSettings(progressData, challengeId, settings) {
  progressData.challengeSettings[challengeId] = { ...settings };
  saveProgress(progressData);
}

function loadChallengeSettings(progressData, challengeId) {
  return progressData.challengeSettings[challengeId] || null;
}

function clearAllProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.warn('Failed to clear progress:', e);
  }
}

function buildProgressMap(progressData) {
  const map = {};
  for (const [id, entry] of Object.entries(progressData.challengeProgress)) {
    map[id] = entry.highestPhaseCompleted || 0;
  }
  return map;
}

export {
  loadProgress,
  saveProgress,
  getCompletedPhase,
  setCompletedPhase,
  incrementAttempts,
  saveChallengeSettings,
  loadChallengeSettings,
  clearAllProgress,
  buildProgressMap
};
