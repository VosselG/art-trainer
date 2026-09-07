(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SpatialIndex = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function validBounds(bounds) {
    return Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite) &&
      bounds[0] <= bounds[2] && bounds[1] <= bounds[3];
  }

  function intersects(a, b) {
    return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  }

  function contains(outer, inner) {
    return outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
  }

  class SpatialGrid {
    constructor(options = {}) {
      this.cellSize = Number.isFinite(options.cellSize) && options.cellSize > 0 ? options.cellSize : 1024;
      this.maxCellsPerStroke = Number.isFinite(options.maxCellsPerStroke) && options.maxCellsPerStroke > 0
        ? Math.floor(options.maxCellsPerStroke) : 256;
      this.maxQueryCells = Number.isFinite(options.maxQueryCells) && options.maxQueryCells > 0
        ? Math.floor(options.maxQueryCells) : 4096;
      this.denseCandidateRatio = Number.isFinite(options.denseCandidateRatio)
        ? Math.min(1, Math.max(0, options.denseCandidateRatio)) : 0.65;
      this.grid = new Map();
      this.oversized = [];
      this.initialMarkCapacity = Number.isFinite(options.initialMarkCapacity) && options.initialMarkCapacity > 0
        ? Math.max(32, Math.floor(options.initialMarkCapacity)) : 1024;
      this.queryMarks = new Uint32Array(this.initialMarkCapacity);
      this.queryEpoch = 0;
      this.candidates = [];
      this.visible = [];
      this.globalBounds = null;
      this.indexedCount = 0;
    }

    clear() {
      this.grid.clear();
      this.oversized.length = 0;
      this.queryMarks = new Uint32Array(this.initialMarkCapacity);
      this.queryEpoch = 0;
      this.candidates.length = 0;
      this.visible.length = 0;
      this.globalBounds = null;
      this.indexedCount = 0;
    }

    _cellRange(bounds) {
      const s = this.cellSize;
      return [
        Math.floor(bounds[0] / s),
        Math.floor(bounds[1] / s),
        Math.floor(bounds[2] / s),
        Math.floor(bounds[3] / s)
      ];
    }

    _mergeGlobal(bounds) {
      if (!this.globalBounds) {
        this.globalBounds = bounds.slice();
        return;
      }
      if (bounds[0] < this.globalBounds[0]) this.globalBounds[0] = bounds[0];
      if (bounds[1] < this.globalBounds[1]) this.globalBounds[1] = bounds[1];
      if (bounds[2] > this.globalBounds[2]) this.globalBounds[2] = bounds[2];
      if (bounds[3] > this.globalBounds[3]) this.globalBounds[3] = bounds[3];
    }

    insert(strokeId, bounds) {
      if (!Number.isInteger(strokeId) || strokeId < 0 || !validBounds(bounds)) return false;
      this._mergeGlobal(bounds);
      this.indexedCount++;

      const cellRange = this._cellRange(bounds);
      if (!cellRange.every(Number.isSafeInteger)) {
        this.oversized.push(strokeId);
        return true;
      }
      const [minCellX, minCellY, maxCellX, maxCellY] = cellRange;
      const spanX = maxCellX - minCellX + 1;
      const spanY = maxCellY - minCellY + 1;
      const cellCount = spanX * spanY;

      if (!Number.isSafeInteger(cellCount) || cellCount > this.maxCellsPerStroke) {
        this.oversized.push(strokeId);
        return true;
      }

      for (let cx = minCellX; cx <= maxCellX; cx++) {
        let column = this.grid.get(cx);
        if (!column) {
          column = new Map();
          this.grid.set(cx, column);
        }
        for (let cy = minCellY; cy <= maxCellY; cy++) {
          let bucket = column.get(cy);
          if (!bucket) {
            bucket = [];
            column.set(cy, bucket);
          }
          bucket.push(strokeId);
        }
      }
      return true;
    }

    rebuild(strokes) {
      this.clear();
      if (!Array.isArray(strokes)) return;
      for (let i = 0; i < strokes.length; i++) {
        const s = strokes[i];
        if (!s || !Array.isArray(s.coords) || s.coords.length < 4) continue;
        this.insert(i, [s.minX, s.minY, s.maxX, s.maxY]);
      }
    }

    getGlobalBounds() {
      return this.globalBounds ? this.globalBounds.slice() : null;
    }

    _ensureMarkCapacity(id) {
      if (id < this.queryMarks.length) return;
      let next = this.queryMarks.length || this.initialMarkCapacity;
      while (next <= id) next *= 2;
      const grown = new Uint32Array(next);
      grown.set(this.queryMarks);
      this.queryMarks = grown;
    }

    _nextEpoch() {
      this.queryEpoch = (this.queryEpoch + 1) >>> 0;
      if (this.queryEpoch === 0) {
        this.queryMarks.fill(0);
        this.queryEpoch = 1;
      }
      return this.queryEpoch;
    }

    _markCandidate(id, epoch) {
      this._ensureMarkCapacity(id);
      if (this.queryMarks[id] === epoch) return;
      this.queryMarks[id] = epoch;
      this.candidates.push(id);
    }

    query(bounds, strokes) {
      this.candidates.length = 0;
      this.visible.length = 0;

      if (!validBounds(bounds) || !Array.isArray(strokes) || strokes.length === 0 || !this.globalBounds) {
        return { mode: 'indexed', ids: this.visible, queriedCells: 0, candidateCount: 0 };
      }

      if (!intersects(bounds, this.globalBounds)) {
        return { mode: 'indexed', ids: this.visible, queriedCells: 0, candidateCount: 0 };
      }

      // If the viewport contains the entire indexed drawing, preserving array
      // order directly is cheaper than grid lookup/dedup/sort.
      if (contains(bounds, this.globalBounds)) {
        return { mode: 'all', ids: null, queriedCells: 0, candidateCount: this.indexedCount };
      }

      const cellRange = this._cellRange(bounds);
      if (!cellRange.every(Number.isSafeInteger)) {
        return { mode: 'linear', ids: null, queriedCells: Infinity, candidateCount: strokes.length };
      }
      const [minCellX, minCellY, maxCellX, maxCellY] = cellRange;
      const spanX = maxCellX - minCellX + 1;
      const spanY = maxCellY - minCellY + 1;
      const queriedCells = spanX * spanY;

      if (!Number.isSafeInteger(queriedCells) || queriedCells > this.maxQueryCells) {
        return { mode: 'linear', ids: null, queriedCells, candidateCount: strokes.length };
      }

      const epoch = this._nextEpoch();
      for (let cx = minCellX; cx <= maxCellX; cx++) {
        const column = this.grid.get(cx);
        if (!column) continue;
        for (let cy = minCellY; cy <= maxCellY; cy++) {
          const bucket = column.get(cy);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) this._markCandidate(bucket[i], epoch);
        }
      }
      for (let i = 0; i < this.oversized.length; i++) this._markCandidate(this.oversized[i], epoch);

      const candidateCount = this.candidates.length;
      if (candidateCount >= Math.max(32, strokes.length * this.denseCandidateRatio)) {
        return { mode: 'linear', ids: null, queriedCells, candidateCount };
      }

      for (let i = 0; i < candidateCount; i++) {
        const id = this.candidates[i];
        const stroke = strokes[id];
        if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) continue;
        if (stroke.minX <= bounds[2] && stroke.maxX >= bounds[0] && stroke.minY <= bounds[3] && stroke.maxY >= bounds[1]) {
          this.visible.push(id);
        }
      }
      this.visible.sort((a, b) => a - b);
      return { mode: 'indexed', ids: this.visible, queriedCells, candidateCount };
    }
  }

  return { SpatialGrid, validBounds, intersects, contains };
});
