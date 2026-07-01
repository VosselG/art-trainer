/**
 * settings-panel.js — Per-challenge settings modal (slide-in drawer).
 */

import { appState } from './state.js';
import { getChallengeById } from './challenges.js';

class SettingsPanel {
  constructor(onSettingsChange) {
    this.panelEl = document.getElementById('settings-panel');
    this.backdropEl = document.getElementById('settings-backdrop');
    this.bodyEl = document.getElementById('settings-body');
    this.onSettingsChange = onSettingsChange;

    // Close handlers
    document.getElementById('btn-close-settings').addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen()) this.close();
    });

    // Reset button
    document.getElementById('btn-reset-settings').addEventListener('click', () => this.resetDefaults());
  }

  isOpen() {
    return this.panelEl.classList.contains('visible');
  }

  open() {
    this._render();
    this.panelEl.classList.add('visible');
    this.backdropEl.classList.add('visible');
  }

  close() {
    this.panelEl.classList.remove('visible');
    this.backdropEl.classList.remove('visible');
  }

  _render() {
    const challengeId = appState.get('activeChallengeId');
    const challenge = getChallengeById(challengeId);
    if (!challenge) return;

    const currentSettings = appState.get(`challengeSettings.${challengeId}`) || { ...challenge.defaultSettings };
    this.bodyEl.innerHTML = '';

    for (const schema of challenge.settingsSchema) {
      const value = currentSettings[schema.key] ?? challenge.defaultSettings[schema.key];
      const group = document.createElement('div');
      group.className = 'setting-group';

      if (schema.type === 'slider') {
        group.innerHTML = `
          <div class="setting-label">
            <span>${schema.label}</span>
            <span class="setting-value" id="val-${schema.key}">${value}</span>
          </div>
          <input type="range" id="input-${schema.key}" min="${schema.min}" max="${schema.max}" step="${schema.step}" value="${value}">
          <div class="setting-description">${schema.description}</div>
        `;
        group.querySelector('input').addEventListener('input', (e) => {
          const newVal = parseInt(e.target.value);
          group.querySelector('.setting-value').textContent = newVal;
          this._updateSetting(challengeId, schema.key, newVal, challenge.defaultSettings);
        });

      } else if (schema.type === 'number') {
        group.innerHTML = `
          <div class="setting-label">
            <span>${schema.label}</span>
          </div>
          <input type="number" id="input-${schema.key}" min="${schema.min}" max="${schema.max}" step="${schema.step}" value="${value}">
          <div class="setting-description">${schema.description}</div>
        `;
        group.querySelector('input').addEventListener('change', (e) => {
          let newVal = parseInt(e.target.value);
          newVal = Math.max(schema.min, Math.min(schema.max, newVal));
          e.target.value = newVal;
          this._updateSetting(challengeId, schema.key, newVal, challenge.defaultSettings);
        });

      } else if (schema.type === 'toggle') {
        group.innerHTML = `
          <div class="setting-label">
            <span>${schema.label}</span>
            <label class="toggle-switch">
              <input type="checkbox" id="input-${schema.key}" ${value ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-description">${schema.description}</div>
        `;
        group.querySelector('input').addEventListener('change', (e) => {
          this._updateSetting(challengeId, schema.key, e.target.checked, challenge.defaultSettings);
        });
      }

      this.bodyEl.appendChild(group);
    }
  }

  _updateSetting(challengeId, key, value, defaults) {
    let settings = appState.get(`challengeSettings.${challengeId}`);
    if (!settings) {
      settings = { ...defaults };
    }
    settings[key] = value;
    appState.set(`challengeSettings.${challengeId}`, settings);
    if (this.onSettingsChange) {
      this.onSettingsChange(challengeId, settings);
    }
  }

  resetDefaults() {
    const challengeId = appState.get('activeChallengeId');
    const challenge = getChallengeById(challengeId);
    if (!challenge) return;
    appState.set(`challengeSettings.${challengeId}`, { ...challenge.defaultSettings });
    this._render();
    if (this.onSettingsChange) {
      this.onSettingsChange(challengeId, { ...challenge.defaultSettings });
    }
  }
}

export { SettingsPanel };
