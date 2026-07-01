/**
 * feedback.js — Validation feedback rendering.
 * Renders visual overlays on the feedback canvas and textual
 * feedback in the feedback area.
 */

class FeedbackRenderer {
  constructor(feedbackCanvas, feedbackAreaEl) {
    this.canvas = feedbackCanvas;
    this.ctx = feedbackCanvas.getContext('2d');
    this.areaEl = feedbackAreaEl;
    this.contentEl = document.getElementById('feedback-content');
  }

  /** Resize the feedback canvas to match display size. */
  resize(displaySize) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = displaySize * dpr;
    this.canvas.height = displaySize * dpr;
    this.canvas.style.width = displaySize + 'px';
    this.canvas.style.height = displaySize + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.displaySize = displaySize;
  }

  /** Render validation result. */
  show(result, resolution) {
    this._renderOverlay(result, resolution);
    this._renderText(result);
    this.canvas.classList.add('visible');
    this.areaEl.classList.add('visible');

    // Animate the canvas container
    const container = document.getElementById('canvas-container');
    container.classList.remove('success', 'error');
    // Force reflow
    void container.offsetWidth;

    if (result.passed) {
      container.classList.add('success');
    } else {
      container.classList.add('error');
    }
  }

  /** Hide feedback. */
  hide() {
    this.canvas.classList.remove('visible');
    this.areaEl.classList.remove('visible');
    this.ctx.clearRect(0, 0, this.displaySize, this.displaySize);
    const container = document.getElementById('canvas-container');
    container.classList.remove('success', 'error', 'shake');
  }

  /** Render highlight pixels on the feedback overlay canvas. */
  _renderOverlay(result, resolution) {
    const size = this.displaySize;
    const cellSize = size / resolution;

    const dpr = window.devicePixelRatio || 1;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.clearRect(0, 0, size, size);

    if (!result.highlights || result.highlights.length === 0) return;

    for (const h of result.highlights) {
      const px = h.x * cellSize;
      const py = h.y * cellSize;

      if (h.type === 'error') {
        this.ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      } else if (h.type === 'missing') {
        this.ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
      } else {
        this.ctx.fillStyle = 'rgba(59, 130, 246, 0.3)';
      }

      this.ctx.fillRect(px, py, cellSize, cellSize);
    }
  }

  /** Render textual feedback below the canvas. */
  _renderText(result) {
    let html = '';

    // Summary
    const summaryClass = result.passed ? 'success' : (result.score >= 80 ? 'partial' : 'failure');
    html += `<div class="feedback-summary ${summaryClass}">${result.summary}</div>`;

    // Details
    if (result.details && result.details.length > 0) {
      html += '<div class="feedback-details">';
      for (const d of result.details.slice(0, 20)) {
        const cls = d.status === 'valid' ? 'valid' : 'invalid';
        const icon = d.status === 'valid' ? '✓' : '✗';
        const text = d.reason || (d.status === 'valid' ? 'OK' : 'Failed');
        const label = d.row !== undefined ? `Row ${d.row}` : `Item ${d.index + 1}`;
        html += `<div class="feedback-detail-item ${cls}">${icon} ${label}: ${text}</div>`;
      }
      if (result.details.length > 20) {
        html += `<div class="feedback-detail-item">...and ${result.details.length - 20} more</div>`;
      }
      html += '</div>';
    }

    // Tip
    if (!result.passed && result.details.length > 0) {
      const firstFail = result.details.find(d => d.status === 'invalid');
      if (firstFail && firstFail.reason) {
        html += `<div class="feedback-tip">💡 Tip: ${firstFail.reason}</div>`;
      }
    }

    this.contentEl.innerHTML = html;
  }
}

/**
 * Simple confetti burst effect.
 */
function launchConfetti() {
  let canvas = document.getElementById('confetti-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'confetti-canvas';
    document.body.appendChild(canvas);
  }
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');

  const colors = ['#a855f7', '#6366f1', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4'];
  const particles = [];
  for (let i = 0; i < 120; i++) {
    particles.push({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 200,
      y: window.innerHeight / 2,
      vx: (Math.random() - 0.5) * 12,
      vy: -Math.random() * 14 - 4,
      size: Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.3,
      gravity: 0.15 + Math.random() * 0.1,
      opacity: 1
    });
  }

  let frame = 0;
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.x += p.vx;
      p.vy += p.gravity;
      p.y += p.vy;
      p.rotation += p.rotationSpeed;
      p.opacity -= 0.008;
      if (p.opacity <= 0) continue;
      alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
    frame++;
    if (alive && frame < 180) {
      requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  requestAnimationFrame(animate);
}

export { FeedbackRenderer, launchConfetti };
