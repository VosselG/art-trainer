/**
 * diagonal-lines.js — Challenge: Draw N 45° diagonal lines.
 */

import { validateDiagonalLines } from '../validators/line-validator.js';

export const diagonalLinesChallenge = {
  id: 'diagonal-lines',
  name: 'Diagonal Lines',
  category: 'lines',
  icon: '╲',
  description: 'Draw perfect 45° diagonal lines — coordinate two axes of movement simultaneously.',
  instructions: (settings, resolution) => {
    const minLength = Math.max(2, Math.floor(resolution * 0.1));
    return `Draw ${settings.requiredCount} diagonal lines at 45° (top-left to bottom-right). They must be at least ${minLength}px long.`;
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
    tolerance: 1,
    requiredCount: 10,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },
  settingsSchema: [
    { key: 'tolerance', label: 'Tolerance', type: 'slider', min: 0, max: 5, step: 1, description: 'How much slope deviation is allowed' },
    { key: 'requiredCount', label: 'Required Lines', type: 'number', min: 1, max: 30, step: 1, description: 'How many diagonal lines to draw' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show faint diagonal guides' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'All lines must pass' }
  ],
  unlockCondition: { challengeId: 'parallel-lines', phase: 1 },
  validate: validateDiagonalLines
};
