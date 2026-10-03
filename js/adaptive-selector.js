(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AdaptiveSelector = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hashSeed = seed => { let x = Number(seed) >>> 0; return () => { x += 0x6D2B79F5; let t=x; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }; };
  const leafKey = c => String(c.leafKey || c.descriptor?.leafKey || (c.descriptor?.featureKeys || []).slice().sort().join('|') || c.id || 'unknown');
  function rowPriority(row, ordinal, qualityObservationCount) {
    const r = row || { observations:0, exposureCount:0, alpha:2, beta:2, lastPresentedOrdinal:null };
    const mean = r.alpha / (r.alpha + r.beta);
    const uncertainty = Math.sqrt(r.alpha * r.beta / ((r.alpha + r.beta) ** 2 * (r.alpha + r.beta + 1)));
    const coverageNeed = 1 / Math.sqrt(1 + Math.max(0, qualityObservationCount || 0));
    const recencyNeed = r.lastPresentedOrdinal == null ? 1 : clamp((ordinal - r.lastPresentedOrdinal) / 50, 0, 1);
    return { mean, uncertainty, priority: 0.50 * (1 - mean) + 0.25 * coverageNeed + 0.15 * clamp(uncertainty / 0.2237, 0, 1) + 0.10 * recencyNeed, observations:r.observations || 0, recencyNeed };
  }
  function scoreCandidate(candidate, model, assistance, ordinal) {
    const rows = model?.namespaces?.[assistance]?.rows || {};
    const keys = Array.from(new Set([...(candidate.descriptor?.featureKeys || []), candidate.descriptor?.jointKey].filter(Boolean)));
    const candidateCategory=candidate.target?.category||candidate.descriptor?.category||'shape';
    const qualityObservationCount=Number(model?.totals?.qualityObservationsByCategoryAssistance?.[assistance]?.[candidateCategory])||0;
    const marginal = keys.filter(k => !k.startsWith('joint|')).map(k => rowPriority(rows[k], ordinal, qualityObservationCount));
    const jointKey = keys.find(k => k.startsWith('joint|'));
    const joint = jointKey ? rowPriority(rows[jointKey], ordinal, qualityObservationCount) : null;
    const mean = marginal.length ? marginal.reduce((s, r) => s + r.priority, 0) / marginal.length : 0;
    const priority = joint && marginal.length ? 0.65 * mean + 0.35 * joint.priority : (joint ? joint.priority : mean);
    const weakestEvidence = marginal.length ? Math.min(...marginal.map(r => r.observations)) : (joint?.observations || 0);
    const hasWeakEvidence = marginal.some(r => r.observations >= 5 && r.mean < 0.70) || !!(joint && joint.observations >= 5 && joint.mean < 0.70);
    return { priority, weakestEvidence, hasWeakEvidence, recencyNeed:Math.max(0, ...marginal.map(r => r.recencyNeed), joint?.recencyNeed || 0), keys };
  }
  function chooseWeighted(items, weights, random) {
    const sum = weights.reduce((a, b) => a + b, 0); if (!(sum > 0)) return items[Math.floor(random() * items.length)];
    let n = random() * sum; for (let i=0;i<items.length;i++) { n -= weights[i]; if (n <= 0) return items[i]; } return items[items.length - 1];
  }
  function select({ candidates, model, assistance = 'freehand', seed = 1, category = 'mixed', recent = model?.recentDescriptors || [], explorationProbability, forceExploit = false } = {}) {
    if (!Array.isArray(candidates) || candidates.length === 0) return null;
    const eligible = candidates.filter(c => c && c.target && (!['line','shape','angle'].includes(category) || c.target.category === category || c.target.family === ({line:'direction',angle:'corner'}[category])));
    if (!eligible.length) return null;
    const random = hashSeed(seed), ordinal = Math.max(0, Number(model?.promptOrdinal) || 0);
    const recentKeys = new Set((recent || []).slice(-4).map(x => typeof x === 'string' ? x : x?.leafKey).filter(Boolean));
    let alternatives = eligible.filter(c => !recentKeys.has(leafKey(c))); if (!alternatives.length) alternatives = eligible;
    const cells = new Map(); for (const c of alternatives) { const k = leafKey(c); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); }
    const cellCandidates = Array.from(cells.values()).map(group => group[Math.floor(random() * group.length)]);
    const scored = cellCandidates.map(c => ({ candidate:c, score:scoreCandidate(c, model, assistance, ordinal), category:c.target.category || c.descriptor?.category || 'shape' }));
    const categories=Array.from(new Set(scored.map(s=>s.category)));
    const observations=category==='mixed'?Math.min(...categories.map(c=>Number(model?.totals?.qualityObservationsByCategoryAssistance?.[assistance]?.[c])||0)):Number(model?.totals?.qualityObservationsByCategoryAssistance?.[assistance]?.[category])||0;
    const exploreP = Number.isFinite(explorationProbability) ? clamp(explorationProbability, 0, 1) : (observations < 30 ? 0.30 : 0.20);
    const explore = !forceExploit && random() < exploreP;
    let chosen;
    if (category === 'mixed' && new Set(scored.map(s => s.category)).size > 1) {
      const byCategory = new Map();
      for (const entry of scored) { if (!byCategory.has(entry.category)) byCategory.set(entry.category, []); byCategory.get(entry.category).push(entry); }
      let categoryEntries = Array.from(byCategory.entries()).map(([name, rows]) => {
        const priorities = rows.map(x => x.score.priority).sort((a,b) => b-a).slice(0,3);
        return { name, rows, priority:priorities.reduce((a,b)=>a+b,0)/priorities.length };
      });
      const selectedCategory = explore
        ? categoryEntries[Math.floor(random() * categoryEntries.length)]
        : chooseWeighted(categoryEntries, categoryEntries.map(x => Math.exp(3*x.priority)), random);
      chosen = explore
        ? selectedCategory.rows[Math.floor(random()*selectedCategory.rows.length)].candidate
        : chooseWeighted(selectedCategory.rows.map(x=>x.candidate), selectedCategory.rows.map(x=>Math.exp(3*x.score.priority)*(0.80+0.40*clamp(Number.isFinite(x.candidate.novelty)?x.candidate.novelty:0.5,0,1))), random);
    } else if (explore) chosen = cellCandidates[Math.floor(random() * cellCandidates.length)];
    else chosen = chooseWeighted(scored.map(s => s.candidate), scored.map(s => Math.exp(3 * s.score.priority) * (0.80 + 0.40 * clamp(Number.isFinite(s.candidate.novelty)?s.candidate.novelty:0.5, 0, 1))), random);
    const selected = scored.find(s => s.candidate === chosen), s = selected.score;
    let reasonCode = 'varied-practice';
    if (s.weakestEvidence < 5) reasonCode = 'collecting-sample';
    else if (s.hasWeakEvidence && !explore) reasonCode = 'correspondence-gap';
    else if (s.recencyNeed > 0.8 && !explore) reasonCode = 'spaced-review';
    else if (explore) reasonCode = 'exploring-cell';
    return { target:chosen.target, reasonCode, reasonDetails:{ category, assistance, leafKey:leafKey(chosen), exploration:explore, priority:s.priority, evidenceCount:s.weakestEvidence, featureKeys:s.keys }, selectionMetadata:{ seed:Number(seed) >>> 0, eligibleCells:cellCandidates.length, explore, priority:s.priority } };
  }
  function reasonText(result) {
    const category = result?.reasonDetails?.category;
    const noun = category === 'line' ? 'line direction' : category === 'angle' ? 'angle' : 'shape feature';
    switch (result?.reasonCode) {
      case 'collecting-sample': return 'Collecting an initial sample for this feature.';
      case 'correspondence-gap': return `Recent attempts were less accurate for this ${noun}.`;
      case 'spaced-review': return `Revisiting this ${noun} after other exercises.`;
      case 'exploring-cell': return `Exploring a ${noun} with little recorded practice.`;
      default: return 'Adding variety to your practice.';
    }
  }
  return { select, scoreCandidate, rowPriority, reasonText, hashSeed };
});
