/**
 * rectangles.js — Challenge: Draw N rectangle outlines of a specific size.
 */

import { validateRectangles } from '../validators/shape-validator.js';

export const rectanglesChallenge = {
  id: 'rectangles',
  name: 'Rectangles',
  category: 'shapes',
  icon: '▢',
  description: 'Draw rectangle outlines — combine straight edges with precise 90° corners.',
  instructions: (settings, resolution) => {
    const size = Math.floor(resolution / 4);
    return `Draw ${settings.requiredCount} square rectangles, each ${size}×${size} pixels (outline only, no fill).`;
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
    requiredCount: 5,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },
  settingsSchema: [
    { key: 'tolerance', label: 'Tolerance (px)', type: 'slider', min: 0, max: 5, step: 1, description: 'How much edge wobble is allowed' },
    { key: 'requiredCount', label: 'Required Rectangles', type: 'number', min: 1, max: 20, step: 1, description: 'How many rectangles to draw' },
    { key: 'showGuides', label: 'Show Guides', type: 'toggle', description: 'Show guide outlines' },
    { key: 'strictMode', label: 'Strict Mode', type: 'toggle', description: 'All rectangles must pass' }
  ],
  unlockCondition: { challengeId: 'diagonal-lines', phase: 1 },
  validate: validateRectangles
};
