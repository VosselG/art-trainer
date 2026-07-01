/**
 * sidebar.js — Sidebar rendering & interaction.
 * Renders the challenge list grouped by category and handles selection.
 */

import { challengeRegistry, isChallengeUnlocked, getOverallProgress } from './challenges.js';
import { appState } from './state.js';

class Sidebar {
  constructor(containerEl, progressMap, onChallengeSelect) {
    this.container = containerEl;
    this.progressMap = progressMap;
    this.onSelect = onChallengeSelect;
    this.render();
  }

  /** Render the full sidebar challenge list. */
  render() {
    this.container.innerHTML = '';

    for (const category of challengeRegistry.categories) {
      const catEl = document.createElement('div');
      catEl.className = 'challenge-category';

      // Category header
      const headerEl = document.createElement('div');
      headerEl.className = 'category-header';
      headerEl.innerHTML = `
        <span class="category-icon">${category.icon}</span>
        <span>${category.name}</span>
        <span class="category-arrow">▾</span>
      `;
      headerEl.addEventListener('click', () => {
        headerEl.classList.toggle('collapsed');
        const list = catEl.querySelector('.category-challenges');
        list.classList.toggle('collapsed');
      });
      catEl.appendChild(headerEl);

      // Challenge list
      const listEl = document.createElement('div');
      listEl.className = 'category-challenges';

      for (const challenge of category.challenges) {
        const unlocked = isChallengeUnlocked(challenge, this.progressMap);
        const completedPhase = this.progressMap[challenge.id] || 0;
        const isActive = appState.get('activeChallengeId') === challenge.id;

        const itemEl = document.createElement('div');
        itemEl.className = 'challenge-item';
        if (isActive) itemEl.classList.add('active');
        if (!unlocked) itemEl.classList.add('locked');
        itemEl.dataset.challengeId = challenge.id;

        // Status icon
        let statusIcon = '🔒';
        if (unlocked && completedPhase === 0) statusIcon = '🔓';
        if (completedPhase > 0 && completedPhase < 6) statusIcon = '🔶';
        if (completedPhase >= 6) statusIcon = '✅';

        // Phase indicator
        const phaseText = completedPhase > 0 ? `${completedPhase}/6` : '';

        itemEl.innerHTML = `
          <span class="challenge-status-icon">${statusIcon}</span>
          <span class="challenge-item-name">${challenge.name}</span>
          <span class="challenge-phase-indicator">${phaseText}</span>
        `;

        if (unlocked) {
          itemEl.addEventListener('click', () => {
            this.onSelect(challenge.id);
          });
        }

        listEl.appendChild(itemEl);
      }

      catEl.appendChild(listEl);
      this.container.appendChild(catEl);
    }
  }

  /** Update active state and progress display. */
  update(progressMap) {
    this.progressMap = progressMap;
    this.render();
  }

  /** Update the overall progress bar. */
  updateOverallProgress(progressMap) {
    const percent = getOverallProgress(progressMap);
    const fill = document.getElementById('overall-progress-fill');
    const text = document.getElementById('overall-progress-text');
    if (fill) fill.style.width = percent + '%';
    if (text) text.textContent = percent + '%';
  }
}

export { Sidebar };
