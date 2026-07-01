/**
 * challenges.js — Challenge Registry.
 * Central registry of all challenges, organized by category.
 */

import { straightLinesChallenge } from './challenges/straight-lines.js';
import { verticalLinesChallenge } from './challenges/vertical-lines.js';
import { parallelLinesChallenge } from './challenges/parallel-lines.js';
import { diagonalLinesChallenge } from './challenges/diagonal-lines.js';
import { rectanglesChallenge } from './challenges/rectangles.js';
import { centeredCrossChallenge } from './challenges/centered-cross.js';
import { circlesChallenge } from './challenges/circles.js';
import { checkerboardChallenge } from './challenges/checkerboard.js';

const challengeRegistry = {
  categories: [
    {
      id: 'lines',
      name: 'Lines',
      icon: '─',
      challenges: [straightLinesChallenge, verticalLinesChallenge, parallelLinesChallenge, diagonalLinesChallenge]
    },
    {
      id: 'shapes',
      name: 'Shapes',
      icon: '□',
      challenges: [rectanglesChallenge, circlesChallenge, centeredCrossChallenge]
    },
    {
      id: 'patterns',
      name: 'Patterns',
      icon: '▦',
      challenges: [checkerboardChallenge]
    }
  ]
};

/** Get a flat list of all challenges. */
function getAllChallenges() {
  const all = [];
  for (const cat of challengeRegistry.categories) {
    for (const ch of cat.challenges) {
      all.push(ch);
    }
  }
  return all;
}

/** Find a challenge by its ID. */
function getChallengeById(id) {
  return getAllChallenges().find(c => c.id === id) || null;
}

/** Check if a challenge is unlocked based on progress. */
function isChallengeUnlocked(challenge, progress) {
  if (!challenge.unlockCondition) return true;
  const { challengeId, phase } = challenge.unlockCondition;
  const completedPhase = progress[challengeId] || 0;
  return completedPhase >= phase;
}

/** Calculate overall completion percentage. */
function getOverallProgress(progress) {
  const all = getAllChallenges();
  const totalPhases = all.length * 6; // 6 phases per challenge
  let completedPhases = 0;
  for (const ch of all) {
    completedPhases += Math.min(progress[ch.id] || 0, 6);
  }
  return Math.round((completedPhases / totalPhases) * 100);
}

export {
  challengeRegistry,
  getAllChallenges,
  getChallengeById,
  isChallengeUnlocked,
  getOverallProgress
};
