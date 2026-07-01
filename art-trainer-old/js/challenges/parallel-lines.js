/**
 * parallel-lines.js — Challenge: Draw N evenly spaced horizontal lines.
 */

import { validateParallelLines } from '../validators/line-validator.js';

export const parallelLinesChallenge = {
  id: 'parallel-lines',
  name: 'Parallel Lines',
  category: 'lines',
  icon: '≡',
  description: 'Draw horizontal lines that are not only straight but also evenly spaced apart.',
  instructions: (settings, resolution) => {
    const minLength = Math.max(2, Math.floor(resolution * 0.1));
    return `Draw ${settings.requiredCount} horizontal lines that are evenly spaced. They must be at least ${minLength}px long.`;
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
    { key: 'tolerance', label: 'Tolerance (px)', type: 'slider', min: 0, max: 5, step: 1, description: 'Max deviation in spacing and length' },
    { key: 'requiredCount', label: 'Required Lines', type: 'number', min: 2, max: 30, step: 1, description: 'How many lines you must draw' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show guide lines on the canvas' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'All spacings must match (vs. 80%)' }
  ],
  unlockCondition: { challengeId: 'straight-lines', phase: 1 },
  validate: validateParallelLines
};
