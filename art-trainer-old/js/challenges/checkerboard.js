/**
 * checkerboard.js — Challenge: Fill the canvas with a checkerboard pattern.
 */

import { validateCheckerboard } from '../validators/pattern-validator.js';

export const checkerboardChallenge = {
  id: 'checkerboard',
  name: 'Checkerboard',
  category: 'patterns',
  icon: '▦',
  description: 'Fill the canvas with a perfect checkerboard — the ultimate pixel precision test.',
  instructions: (settings, resolution) => {
    return `Fill the entire ${resolution}×${resolution} canvas with a checkerboard pattern. Alternate filled and empty pixels.`;
  },
  phases: [
    { phase: 1, resolution: 16 },
    { phase: 2, resolution: 32 },
    { phase: 3, resolution: 64 },
    { phase: 4, resolution: 128 },
    { phase: 5, resolution: 256 },
    { phase: 6, resolution: 512 }
  ],
  defaultSettings: {
    tolerance: 0,
    requiredCount: 1,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },
  settingsSchema: [
    { key: 'tolerance', label: 'Error Tolerance (%)', type: 'slider', min: 0, max: 10, step: 1, description: 'Allowed percentage of wrong pixels' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Highlight pattern starting point' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: '0% errors allowed' }
  ],
  unlockCondition: { challengeId: 'centered-cross', phase: 1 },
  validate: validateCheckerboard
};
