/**
 * centered-cross.js — Challenge: Draw a centered cross (+) on the canvas.
 */

import { validateCenteredCross } from '../validators/shape-validator.js';

export const centeredCrossChallenge = {
  id: 'centered-cross',
  name: 'Centered Cross',
  category: 'shapes',
  icon: '✚',
  description: 'Draw a plus-sign (+) perfectly centered on the canvas — learn spatial awareness.',
  instructions: (settings, resolution) => {
    const armLength = Math.floor(resolution / 2);
    return `Draw a cross (+) centered on the canvas. Both arms should be ~${armLength}px long and 1px thick.`;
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
    { key: 'tolerance', label: 'Tolerance (px)', type: 'slider', min: 0, max: 5, step: 1, description: 'How far off-center is acceptable' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show faint center guides' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'Must be pixel-perfect' }
  ],
  unlockCondition: { challengeId: 'rectangles', phase: 1 },
  validate: validateCenteredCross
};
