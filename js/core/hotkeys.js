(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Hotkeys = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // The actions that have keys, with their defaults. A binding is "[Ctrl+][Alt+][Shift+]Code", where Code is a KeyboardEvent.code
  // (KeyN, BracketLeft, F12, ...). Two boxes per action; null is an empty box.
  const ACTIONS = Object.freeze([
    Object.freeze({ id: 'pan', label: 'Pan (hold, then drag)', defaults: Object.freeze(['Space', 'KeyE']) }),
    Object.freeze({ id: 'zoomIn', label: 'Zoom in', defaults: Object.freeze(['BracketRight', 'Equal']), looseCtrl: true }),
    Object.freeze({ id: 'zoomOut', label: 'Zoom out', defaults: Object.freeze(['BracketLeft', 'Minus']), looseCtrl: true }),
    Object.freeze({ id: 'clearCanvas', label: 'Clear canvas', defaults: Object.freeze(['Ctrl+KeyZ', null]) }),
    Object.freeze({ id: 'nextPrompt', label: 'Next prompt', defaults: Object.freeze(['KeyN', null]) }),
    Object.freeze({ id: 'stopPrompt', label: 'Stop prompt', defaults: Object.freeze(['KeyB', null]) }),
    Object.freeze({ id: 'traceToggle', label: 'Toggle trace', defaults: Object.freeze(['KeyT', null]) }),
    Object.freeze({ id: 'hideInterface', label: 'Hide or show interface', defaults: Object.freeze(['F12', null]) }),
    Object.freeze({ id: 'shortcuts', label: 'Shortcuts list', defaults: Object.freeze(['KeyM', null]) }),
    Object.freeze({ id: 'editPerspective', label: 'Edit guide points', defaults: Object.freeze(['KeyG', null]) })
  ]);
  const BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Za-z][A-Za-z0-9]{0,23})$/;
  // Keys that can never be a hotkey.
  const RESERVED = new Set(['Escape', 'Tab', 'Backspace', 'Delete', 'CapsLock', 'ContextMenu', 'Unidentified',
    'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight']);
  // Keys that count as the same key when matching.
  const ALIAS = { NumpadAdd: 'Equal', NumpadSubtract: 'Minus' };
  // The typed character as a second way to match (tablet express keys, other layouts). Letters are added in candidates().
  const KEY_TO_CODE = { ' ': 'Space', '[': 'BracketLeft', ']': 'BracketRight', '-': 'Minus', '_': 'Minus', '=': 'Equal', '+': 'Equal',
    '/': 'Slash', '?': 'Slash', ',': 'Comma', '.': 'Period', ';': 'Semicolon', "'": 'Quote', '\\': 'Backslash', '`': 'Backquote' };
  // Characters that are only typed with Shift held, so a binding with Shift matches them even when the event does not say so.
  const IMPLIED_SHIFT = new Set(['?', '+', '_']);
  const CODE_LABELS = { Space: 'Space', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '+', Slash: '/', Comma: ',', Period: '.',
    Semicolon: ';', Quote: "'", Backslash: '\\', IntlBackslash: '\\', Backquote: '`', Enter: 'Enter', NumpadEnter: 'Num Enter',
    NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page Up', PageDown: 'Page Down' };

  const canon = code => ALIAS[code] || code;

  // "Ctrl+KeyZ" -> { ctrl, alt, shift, code }, or null when the text is not a usable binding.
  function parse(binding) {
    if (typeof binding !== 'string') return null;
    const m = BINDING_RE.exec(binding);
    if (!m || RESERVED.has(m[4])) return null;
    return { ctrl: !!m[1], alt: !!m[2], shift: !!m[3], code: m[4] };
  }
  function format(p) { return (p.ctrl ? 'Ctrl+' : '') + (p.alt ? 'Alt+' : '') + (p.shift ? 'Shift+' : '') + p.code; }

  function isModifierEvent(e) {
    return /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/.test(e.code || '') || ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS'].includes(e.key);
  }

  // The ways a key event can name a key: its code first, then the character it types.
  function candidates(e) {
    const list = [];
    const code = typeof e.code === 'string' && e.code && e.code !== 'Unidentified' ? e.code : '';
    if (code) list.push({ code, implied: false });
    const key = typeof e.key === 'string' ? e.key : '';
    let fromKey = '';
    if (/^[a-zA-Z]$/.test(key)) fromKey = 'Key' + key.toUpperCase();
    else if (Object.prototype.hasOwnProperty.call(KEY_TO_CODE, key)) fromKey = KEY_TO_CODE[key];
    if (fromKey && fromKey !== code) list.push({ code: fromKey, implied: IMPLIED_SHIFT.has(key) });
    return list;
  }
  // The codes a key event can stand for (used to match a key release to the press).
  function eventCodes(e) { return candidates(e).map(c => c.code); }

  function modifiersMatch(p, e, action, cand) {
    const ctrl = !!(e.ctrlKey || e.metaKey), alt = !!e.altKey, shift = !!e.shiftKey || cand.implied;
    if (alt !== p.alt) return false;
    if (!(action.looseCtrl && !p.ctrl) && ctrl !== p.ctrl) return false;
    if (p.shift) return shift;
    if (p.ctrl || p.alt) return !shift;
    return true;
  }

  // map is { actionId: [slot1, slot2] } (see effective). Returns { action, code } for the action this event triggers, or null.
  function match(e, map) {
    for (const cand of candidates(e)) {
      let best = null, bestScore = -1;
      for (const action of ACTIONS) {
        const slots = map && map[action.id];
        if (!Array.isArray(slots)) continue;
        for (const binding of slots) {
          const p = parse(binding);
          if (!p || canon(p.code) !== canon(cand.code) || !modifiersMatch(p, e, action, cand)) continue;
          const score = (p.shift ? 1 : 0) + (p.ctrl ? 1 : 0) + (p.alt ? 1 : 0);
          if (score > bestScore) { best = action.id; bestScore = score; }
        }
      }
      if (best) return { action: best, code: cand.code };
    }
    return null;
  }

  // The binding text for a key event, or null when the key cannot be a hotkey (a modifier on its own, Escape, Tab, ...).
  function fromEvent(e) {
    if (isModifierEvent(e)) return null;
    let code = typeof e.code === 'string' && e.code && e.code !== 'Unidentified' ? e.code : '';
    if (!code) { const list = candidates(e); code = list.length ? list[0].code : ''; }
    if (!code) return null;
    const text = format({ ctrl: !!(e.ctrlKey || e.metaKey), alt: !!e.altKey, shift: !!e.shiftKey, code });
    return parse(text) ? text : null;
  }

  // The keys in force: each action's own boxes when the owner changed them, otherwise its defaults. Unusable text becomes null.
  function effective(overrides) {
    const out = {};
    for (const action of ACTIONS) {
      const own = overrides && Array.isArray(overrides[action.id]) && overrides[action.id].length === 2 ? overrides[action.id] : action.defaults;
      out[action.id] = [parse(own[0]) ? own[0] : null, parse(own[1]) ? own[1] : null];
    }
    return out;
  }
  // The reverse of effective: only the actions that differ from their defaults.
  function diffFromDefaults(map) {
    const out = {};
    for (const action of ACTIONS) {
      const slots = map && Array.isArray(map[action.id]) ? map[action.id] : action.defaults;
      const pair = [slots[0] || null, slots[1] || null];
      if (pair[0] !== (action.defaults[0] || null) || pair[1] !== (action.defaults[1] || null)) out[action.id] = pair;
    }
    return out;
  }
  function sameKey(a, b) {
    const pa = parse(a), pb = parse(b);
    return !!pa && !!pb && canon(pa.code) === canon(pb.code) && pa.ctrl === pb.ctrl && pa.alt === pb.alt && pa.shift === pb.shift;
  }

  function codeLabel(code) {
    if (CODE_LABELS[code]) return CODE_LABELS[code];
    let m = /^Key([A-Z])$/.exec(code);
    if (m) return m[1];
    m = /^Digit(\d)$/.exec(code);
    if (m) return m[1];
    m = /^Numpad(\d)$/.exec(code);
    if (m) return 'Num ' + m[1];
    return code;
  }
  // The text shown for a binding: "N", "Ctrl + Z", "F12", "?".
  function label(binding) {
    const p = parse(binding);
    if (!p) return '';
    if (p.shift && !p.ctrl && !p.alt && p.code === 'Slash') return '?';
    if (p.shift && !p.ctrl && !p.alt && p.code === 'Equal') return '+';
    const parts = [];
    if (p.ctrl) parts.push('Ctrl');
    if (p.alt) parts.push('Alt');
    if (p.shift) parts.push('Shift');
    parts.push(codeLabel(p.code));
    return parts.join(' + ');
  }

  return { ACTIONS, parse, format, match, fromEvent, isModifierEvent, eventCodes, effective, diffFromDefaults, sameKey, label };
});