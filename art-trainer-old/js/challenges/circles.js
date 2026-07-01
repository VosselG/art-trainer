/**
 * circles.js — Challenge: Draw perfect circles.
 */

import { validateCircles } from '../validators/shape-validator.js';

export const circlesChallenge = {
  id: 'circles',
  name: 'Perfect Circles',
  category: 'shapes',
  icon: '◯',
  description: 'Draw perfectly round circles. Precision and fluid movement are key.',
  instructions: (settings, resolution) => {
    const minRadius = Math.max(2, Math.floor(resolution * 0.15));
    return `Draw ${settings.requiredCount} circle(s). They must be closed loops with a radius of at least ${minRadius}px.`;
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
    tolerance: 20,
    requiredCount: 5,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },
  settingsSchema: [
    { key: 'tolerance', label: 'Tolerance (%)', type: 'slider', min: 5, max: 35, step: 1, description: 'Allowed % deviation from a perfect radius' },
    { key: 'requiredCount', label: 'Required Circles', type: 'number', min: 1, max: 20, step: 1, description: 'How many circles you must draw' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show faint guide circles' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'All circles must pass' }
  ],
  unlockCondition: { challengeId: 'rectangles', phase: 1 },
  validate: validateCircles
};
