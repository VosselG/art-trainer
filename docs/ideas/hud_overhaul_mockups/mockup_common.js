/* Shared script for the HUD overhaul mockups. Dummy data. It touches nothing in the app. */
(function () {
  var LAYOUT = document.body.getAttribute('data-layout');
  var S = { prompt: 'running', trace: false, mouse: 'away', pop: 'none' };
  var stage = document.getElementById('stage');
  // Optional start state from the address, e.g. mockup_a_command_bar_top.html#prompt=running&trace=on&mouse=bar&pop=prompts
  location.hash.replace(/^#/, '').split('&').forEach(function (pair) {
    var kv = pair.split('=');
    if (kv[0] === 'trace') S.trace = kv[1] === 'on';
    else if (kv[0] in S) S[kv[0]] = kv[1];
  });

  var sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<symbol id="i-prompts" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></symbol>' +
    '<symbol id="i-guides" viewBox="0 0 24 24"><path d="M12 5 4 19M12 5l8 14M12 5v14M3 19h18"/></symbol>' +
    '<symbol id="i-trace" viewBox="0 0 24 24"><path d="M5 18C5 8 19 8 19 18" stroke-dasharray="2.5 2.5"/></symbol>' +
    '<symbol id="i-rule" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/></symbol>' +
    '<symbol id="i-stats" viewBox="0 0 24 24"><path d="M6 20v-8M12 20V5M18 20V9"/></symbol>' +
    '<symbol id="i-settings" viewBox="0 0 24 24"><path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2"/><circle cx="15" cy="16" r="2"/></symbol>' +
    '<symbol id="i-notes" viewBox="0 0 24 24"><path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h6"/></symbol>' +
    '<symbol id="i-save" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></symbol>' +
    '<symbol id="i-clear" viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></symbol>' +
    '<symbol id="i-stop" viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="1.5"/></symbol>' +
    '<symbol id="i-skip" viewBox="0 0 24 24"><path d="M6 6l8 6-8 6zM18 6v12"/></symbol>' +
    '</defs></svg>';
  document.body.insertAdjacentHTML('afterbegin', sprite);

  function ic(name) { return '<svg class="ic"><use href="#i-' + name + '"/></svg>'; }

  var shared =
    '<svg class="canvas" viewBox="0 0 1440 900" aria-hidden="true">' +
      '<path class="stroke" d="M250 700 L470 600"/><path class="stroke" d="M470 600 L700 690"/><path class="stroke" d="M700 690 L930 610"/>' +
      '<path class="stroke" d="M930 610 C1010 560 1080 600 1060 690"/><path class="stroke" d="M300 250 C380 170 520 180 560 270"/>' +
      '<path class="stroke" d="M180 420 L330 350 L330 500 Z"/><path class="stroke" d="M1000 280 L1140 240"/><path class="stroke" d="M1000 300 L1140 260"/>' +
      '<path class="stroke" d="M620 790 C720 740 840 750 920 810"/>' +
      '<path class="guide" d="M560 560 C560 340 880 340 880 560"/><circle class="guide-dot" cx="560" cy="560" r="8"/>' +
    '</svg>' +
    '<div class="panel lp" id="save"><div class="panel-in">' + ic('save') + '</div></div>' +
    '<div class="panel lp" id="clear"><div class="panel-in">' + ic('clear') + '</div></div>' +
    '<div class="panel lp" id="brush"><div class="fill"></div><div class="panel-in"><div class="num">37<small>px</small></div></div></div>' +
    '<div class="zoom">100%</div>' +
    '<div class="panel dock" id="dock"><div class="dock-in">' +
      '<div class="pd-title">Arch</div>' +
      '<div class="pd-preview"><svg viewBox="0 0 218 218"><path d="M52 160C52 62 166 62 166 160" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.85"/><circle cx="52" cy="160" r="5" fill="#fff"/></svg></div>' +
      '<div class="pd-row"><span>Approximation</span><b>62%</b></div>' +
      '<div class="pd-btns"><button type="button" data-btn="trace">' + ic('trace') + 'Trace</button><button type="button">' + ic('stop') + 'Stop</button><button type="button">' + ic('skip') + 'Skip</button></div>' +
    '</div></div>' +
    '<div class="pop" id="pop-prompts"><div class="pop-head">Prompts</div><div class="chips">' +
      '<span class="chip">Line<i>412</i></span><span class="chip">Corner<i>268</i></span><span class="chip sel">Arch<i>97</i></span><span class="chip">Spiral<i>12</i></span>' +
      '<span class="chip">Figure-8<i>9</i></span><span class="chip">Parallel lines<i>31</i></span><span class="chip">2D Shape<i>140</i></span><span class="chip">3D Form<i>22</i></span>' +
      '<span class="chip wide">Mixed<i>991</i></span></div><button class="wide-btn" type="button">Start practice</button></div>' +
    '<div class="pop" id="pop-guides"><div class="pop-head">Guides</div>' +
      '<div class="strip"><button type="button">Off</button><button type="button">1</button><button type="button" class="sel">2</button><button type="button">3</button></div>' +
      '<div class="counts"><span>1840</span><span>212</span><span>607</span><span>34</span></div>' +
      '<button class="list-btn" type="button">Edit points</button><button class="list-btn" type="button">Randomize</button></div>' +
    '<div class="pop" id="pop-rule"><div class="pop-head">Rule</div>' +
      '<div class="row"><span>Strokes</span><b>128</b></div>' +
      '<div class="textbox">Only start a line from the end of another line. Never branch more than three times.</div>' +
      '<button class="list-btn" type="button">Save wording</button><button class="list-btn" type="button">Start new rule</button><button class="list-btn" type="button">Stop rule</button></div>';
  stage.insertAdjacentHTML('afterbegin', shared);

  function strip(key, label, options) {
    var h = '<div class="ctl"><span class="ctl-label">' + label + '</span><div class="strip" data-key="' + key + '">';
    options.forEach(function (o) { h += '<button type="button" data-val="' + o[0] + '">' + o[1] + '</button>'; });
    return h + '</div></div>';
  }
  document.getElementById('controls').innerHTML =
    strip('prompt', 'Prompt', [['idle', 'Idle'], ['running', 'Running']]) +
    strip('trace', 'Trace', [['off', 'Off'], ['on', 'On']]) +
    strip('mouse', 'Mouse', [['away', 'Away'], ['bar', LAYOUT === 'a' ? 'Near command bar' : 'Near strip'], ['left', 'Near left dock'], ['dock', 'Near practice dock']]) +
    strip('pop', 'Popover', [['none', 'None'], ['prompts', 'Prompts'], ['guides', 'Guides'], ['rule', 'Rule']]);

  var captions = {
    stats: 'Stats opens the existing Stats modal (shape counts, Strokes, Distance and Corners become rows in it).',
    settings: 'Settings opens the existing Settings modal.',
    notes: 'Notes button: open item G. The notes box also still opens by holding the right button.'
  };
  var caption = document.getElementById('caption');

  function place() {
    if (S.pop === 'none') return;
    var cmd = document.getElementById('cmd');
    var btn = document.querySelector('[data-btn="' + S.pop + '"]');
    var pop = document.getElementById('pop-' + S.pop);
    if (LAYOUT === 'a') {
      var left = cmd.offsetLeft + btn.offsetLeft;
      pop.style.left = Math.max(24, Math.min(1440 - 24 - 272, left)) + 'px';
      pop.style.top = '80px';
    } else {
      var top = cmd.offsetTop + btn.offsetTop - 4;
      pop.style.top = Math.max(24, Math.min(900 - 24 - pop.offsetHeight, top)) + 'px';
      pop.style.right = '80px';
    }
  }

  function render() {
    var running = S.prompt === 'running';
    stage.dataset.pop = S.pop;
    stage.dataset.cmdOpen = (S.mouse === 'bar' || S.pop !== 'none') ? '1' : '0';
    stage.dataset.leftOpen = S.mouse === 'left' ? '1' : '0';
    stage.dataset.dock = !running ? 'hidden' : !S.trace ? 'open' : (S.mouse === 'dock' ? 'open' : 'rest');
    stage.dataset.guide = running && S.trace ? '1' : '0';
    stage.dataset.traceOn = S.trace ? '1' : '0';
    document.querySelectorAll('.strip[data-key]').forEach(function (el) {
      var key = el.getAttribute('data-key');
      var current = key === 'trace' ? (S.trace ? 'on' : 'off') : S[key];
      el.querySelectorAll('button').forEach(function (b) { b.classList.toggle('sel', b.getAttribute('data-val') === current); });
    });
    place();
  }

  document.getElementById('controls').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-val]');
    if (!b) return;
    var key = b.parentNode.getAttribute('data-key');
    var val = b.getAttribute('data-val');
    if (key === 'trace') S.trace = val === 'on'; else S[key] = val;
    caption.textContent = '';
    render();
  });

  document.querySelectorAll('[data-btn]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var name = btn.getAttribute('data-btn');
      if (name === 'trace') { S.trace = !S.trace; S.mouse = 'dock'; caption.textContent = 'Trace stays on the running prompt card, as today (open item E: it can also have a key). With Trace on, the card rests as a bar until the mouse comes near.'; }
      else if (name === 'prompts' || name === 'guides' || name === 'rule') { S.pop = S.pop === name ? 'none' : name; caption.textContent = ''; }
      else { S.pop = 'none'; caption.textContent = captions[name] || ''; }
      render();
    });
  });

  function fit() {
    var s = Math.min(1, (document.documentElement.clientWidth - 48) / 1440);
    document.documentElement.style.setProperty('--s', s);
  }
  window.addEventListener('resize', fit);
  fit();
  render();
})();
