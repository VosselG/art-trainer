/**
 * vertical-lines.js — Challenge: Draw N straight vertical lines.
 */

import { validateVerticalLines } from '../validators/line-validator.js';

export const verticalLinesChallenge = {
  id: 'vertical-lines',
  name: 'Straight Lines (VR)',
  category: 'lines',
  icon: '┃',
  description: 'Master drawing straight vertical lines without wavering.',
  instructions: (settings, resolution) => {
    const minLength = Math.max(2, Math.floor(resolution * 0.1));
    return `Draw ${settings.requiredCount} vertical lines. They can be any length, as long as they are at least ${minLength} pixels long.`;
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
    tolerance: 2,
    requiredCount: 20,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },
  settingsSchema: [
    { key: 'tolerance', label: 'Tolerance (px)', type: 'slider', min: 0, max: 5, step: 1, description: 'Max pixel deviation horizontally' },
    { key: 'requiredCount', label: 'Required Lines', type: 'number', min: 1, max: 50, step: 1, description: 'How many lines you must draw' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show faint guide lines on the canvas' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'All lines must pass (vs. 80% threshold)' }
  ],
  unlockCondition: { challengeId: 'straight-lines', phase: 1 },
  validate: validateVerticalLines
};
