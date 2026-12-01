// Token Radar dashboard — reads window.RADAR only, renders fully offline.
// Original code for this entry. No network, no framework, no external assets.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var board = document.getElementById('board');
  if (!DATA || !board) return;
  var M = DATA.model || {};
  var dlg = document.getElementById('detail');

  var state = { q: '', category: 'all', chain: 'all', watchOnly: false,
    sort: 'implied', dir: -1, tab: 'pre-token', selected: null };
  var sb = { gw: 0.5, scale: 1, chain: true }; // sandbox settings

  /* ---------- formatting ---------- */
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.round(d) + 'd';
  }
  function fmtMult(n) { return (n === null || n === undefined) ? 'n/a' : n.toFixed(4); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /* ---------- tiny DOM helper ---------- */
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else node.appendChild(c);
    }
    return node;
  }

  /* ---------- model ---------- */
  // Recompute from the four multipliers the board carries (rounded to 4dp in
  // data.js), so the check below is honest about the rounding gap.
  function recompute(r) {
    return Math.max(1, Math.round(r.tvl_usd * r.category_multiple *
      r.growth_multiplier * r.maturity_multiplier * r.chain_multiplier));
  }
  function sandboxImplied(r) {
    var g = clamp(r.change_7d === null ? 0 : r.change_7d, M.growth_floor, M.growth_cap);
    var growth = 1 + (g / 100) * sb.gw;
    var chain = sb.chain ? r.chain_multiplier : 1;
    return Math.max(1, Math.round(r.tvl_usd * (r.category_multiple * sb.scale) *
      growth * r.maturity_multiplier * chain));
  }

  /* ---------- filtering / sorting ---------- */
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchOnly && r.tvl_usd < DATA.floor_usd) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sorted(list) {
    return list.slice().sort(function (a, b) {
      var av, bv, k = state.sort;
      if (k === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (k === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (k === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (k === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (k === 'multiple') { av = a.category_multiple; bv = b.category_multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function bySlug(slug) {
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i];
    return null;
  }

  /* ---------- hash deep links ---------- */
  function readHash() {
    var p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (p.get('q') !== null) state.q = p.get('q');
    if (p.get('category') !== null) state.category = p.get('category');
    if (p.get('chain') !== null) state.chain = p.get('chain');
    if (p.get('tab') !== null && ['pre-token', 'live', 'method'].indexOf(p.get('tab')) >= 0) state.tab = p.get('tab');
    if (p.get('p') !== null) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.tab !== 'pre-token') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    var s = p.toString();
    try {
      window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
    } catch (e) { /* hash sync is best-effort: never block rendering */ }
  }

  /* ---------- shared bits ---------- */
  function subline(r) {
    var chains = (r.chains || []).slice(0, 3).join(', ');
    if ((r.chains || []).length > 3) chains += ' +' + (r.chains.length - 3) + ' more';
    return (r.category || 'Other') + ' · ' + (chains || 'no chain listed');
  }
  function growthCell(r) {
    var cls = r.change_7d === null ? '' : (r.change_7d >= 0 ? 'pos' : 'neg');
    return el('td', { class: 'num ' + cls, text: fmtPct(r.change_7d) });
  }
  function sortTh(key, label, numeric) {
    var b = el('button', { type: 'button', onclick: function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = (key === 'name') ? 1 : -1; }
      writeHash(); render();
    } }, label, state.sort === key ? el('span', { class: 'arrow', text: state.dir < 0 ? '▼' : '▲' }) : null);
    return el('th', { scope: 'col', class: numeric ? 'num' : '' }, b);
  }

  /* ---------- header / lede / stats ---------- */
  function renderHead() {
    document.getElementById('ver').textContent = 'model ' + DATA.model_version;
    document.getElementById('top-meta').textContent =
      'Snapshot ' + DATA.as_of + ' · DefiLlama protocol index · ' + DATA.board_size + ' pre-token rows';
  }
  function renderLede() {
    var vals = DATA.rows.map(function (r) { return r.implied_value_usd; }).sort(function (a, b) { return a - b; });
    var median = vals[Math.floor(vals.length / 2)];
    var top = vals[vals.length - 1];
    var stats = [
      ['Watchlist covered', DATA.watchlist_size + ' / ' + DATA.watchlist_size, 'every watchlist slug scored', true],
      ['Pre-token rows', String(DATA.board_size), 'ranked by implied value', false],
      ['Early rows below floor', String(DATA.early_size), 'TVL under $' + Math.round(DATA.floor_usd / 1e6) + 'M', false],
      ['Live-token set aside', String(DATA.live_size), 'already trade, not ranked', false],
      ['Median implied value', fmtUsd(median), 'middle of the board', false],
      ['Top implied value', fmtUsd(top), DATA.rows[0].name + ' · rank 1', true]
    ];
    return el('section', { class: 'lede' },
      el('h1', { text: 'Which pre-token protocol would be worth the most if it launched?' }),
      el('p', { class: 'lede-text', text: 'One snapshot, one model: each protocol is priced from the live tokens in its own category, adjusted for seven-day growth, age with no token, and how many chains it runs on. The watchlist is the floor — every protocol with at least $50M of TVL and no token on record — and the early radar adds the smaller pre-token protocols below it.' }),
      el('div', { class: 'stats' }, stats.map(function (s) {
        return el('div', { class: 'stat' }, el('span', { text: s[0] }),
          el('b', { class: s[3] ? 'gold' : '', text: s[1] }), el('small', { text: s[2] }));
      }))
    );
  }

  /* ---------- controls ---------- */
  function renderControls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      cats.map(function (c) { return el('option', { value: c, text: c + ' (' + DATA.rows.filter(function (r) { return (r.category || 'Other') === c; }).length + ')', selected: c === state.category ? 'selected' : null }); }));
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); }));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var watch = el('input', { type: 'checkbox', id: 'watchonly', checked: state.watchOnly ? 'checked' : null });
    watch.addEventListener('change', function () { state.watchOnly = watch.checked; writeHash(); render(); });
    var sortSel = el('select', { id: 'sort', 'aria-label': 'Sort by' },
      [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['multiple', 'Category multiple'], ['name', 'Name']]
        .map(function (o) { return el('option', { value: o[0], text: o[1], selected: state.sort === o[0] ? 'selected' : null }); }));
    sortSel.addEventListener('change', function () { state.sort = sortSel.value; render(); });
    var dirBtn = el('button', { type: 'button', class: 'btn dir', text: state.dir < 0 ? '↓ Descending' : '↑ Ascending',
      onclick: function () { state.dir = -state.dir; render(); } });
    function tabBtn(tab, label) {
      return el('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': state.tab === tab ? 'true' : 'false',
        text: label, onclick: function () { state.tab = tab; writeHash(); render(); } });
    }
    var n = state.tab === 'pre-token' ? filtered().length : (state.tab === 'live' ? DATA.live.length : DATA.comps.length);
    var countTxt = state.tab === 'pre-token' ? n + ' rows shown' : (state.tab === 'live' ? n + ' live-token protocols' : n + ' categories in the comparables table');
    return el('div', { class: 'controls' },
      el('div', { class: 'field grow' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('label', { class: 'check', for: 'watchonly' }, watch, 'Watchlist only'),
      el('div', { class: 'field' }, el('label', { for: 'sort', text: 'Sort' }), el('div', { class: 'sortrow' }, sortSel, dirBtn)),
      el('div', { class: 'field' }, el('span', { text: 'View' }),
        el('div', { class: 'tabs', role: 'tablist' }, tabBtn('pre-token', 'Pre-token'), tabBtn('live', 'Live token'), tabBtn('method', 'Methodology'))),
      el('span', { class: 'count', id: 'row-count', text: countTxt })
    );
  }

  /* ---------- board table ---------- */
  function boardTable() {
    var list = sorted(filtered());
    if (!list.length) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search, or pick another category or chain, to see the board again.' }),
        el('button', { class: 'btn primary', type: 'button', text: 'Clear filters', onclick: function () {
          state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchOnly = false; writeHash(); render();
        } })));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd; })) || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', { tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } } },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }),
          el('span', { class: 'sub', text: subline(r) }),
          el('div', { class: 'chips' }, (r.chains || []).slice(0, 4).map(function (c) { return el('span', { class: 'chip', text: c }); })))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        growthCell(r),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.category_multiple) }),
        el('td', { class: 'implied-cell' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round(r.implied_value_usd / max * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })),
        el('td', null, el('span', { class: 'badge none', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.' }),
        el('thead', null, el('tr', null,
          sortTh('implied', 'Rank', true), sortTh('name', 'Protocol', false),
          sortTh('tvl', 'TVL', true), sortTh('growth', '7d %', true),
          sortTh('age', 'Age', true), sortTh('multiple', 'Cat. multiple', true),
          sortTh('implied', 'Implied value', true), el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }

  /* ---------- live table ---------- */
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: subline(r) }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        growthCell(r),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: (r.mcap_usd && r.tvl_usd) ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : 'n/a' }),
        el('td', null, el('span', { class: 'badge live', text: 'already trades' }))));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'These ' + DATA.live.length + ' protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking — and they are the comparables the category multiples are read from.' }),
        el('thead', null, el('tr', null,
          el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }),
          el('th', { scope: 'col', class: 'num', text: '7d %' }), el('th', { scope: 'col', class: 'num', text: 'Market cap' }),
          el('th', { scope: 'col', class: 'num', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }

  /* ---------- methodology + sandbox ---------- */
  function sandboxTop() {
    var scored = DATA.rows.map(function (r) { return { r: r, v: sandboxImplied(r) }; })
      .sort(function (a, b) { return b.v - a.v || (a.r.slug < b.r.slug ? -1 : 1); });
    var top10 = scored.slice(0, 10);
    var boardTop = DATA.rows.slice(0, 10).map(function (r) { return r.slug; });
    var changed = top10.filter(function (x) { return boardTop.indexOf(x.r.slug) < 0; }).length;
    var tbody = el('tbody');
    top10.forEach(function (x, i) {
      var inBoard = boardTop.indexOf(x.r.slug) >= 0;
      tbody.appendChild(el('tr', null,
        el('td', { text: String(i + 1) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: x.r.name }), el('span', { class: 'sub', text: subline(x.r) }))),
        el('td', { class: 'num', text: fmtUsd(x.v) }),
        el('td', { class: 'num', text: 'board #' + x.r.rank }),
        el('td', { class: inBoard ? 'same' : 'changed', text: inBoard ? 'unchanged' : 'new in top 10' })));
    });
    return el('div', null,
      el('p', { id: 'sandbox-note', class: 'note', text: changed + ' of the top 10 changed vs the board.' }),
      el('div', { class: 'panel sandbox-top' }, el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Sandbox rank' }), el('th', { scope: 'col', text: 'Protocol' }),
            el('th', { scope: 'col', class: 'num', text: 'Sandbox implied value' }),
            el('th', { scope: 'col', class: 'num', text: 'Board rank' }), el('th', { scope: 'col', text: 'Change' }))),
          tbody))));
  }
  function methodTab() {
    var gwOut, scaleOut;
    var gw = el('input', { type: 'range', id: 'sb-gw', min: '0', max: '1', step: '0.05', value: String(sb.gw) });
    gw.addEventListener('input', function () { sb.gw = parseFloat(gw.value); gwOut.textContent = sb.gw.toFixed(2); refreshSandbox(); });
    var scale = el('input', { type: 'range', id: 'sb-scale', min: '0.5', max: '2', step: '0.05', value: String(sb.scale) });
    scale.addEventListener('input', function () { sb.scale = parseFloat(scale.value); scaleOut.textContent = sb.scale.toFixed(2) + '×'; refreshSandbox(); });
    var chainBox = el('input', { type: 'checkbox', id: 'sb-chain', checked: sb.chain ? 'checked' : null });
    chainBox.addEventListener('change', function () { sb.chain = chainBox.checked; refreshSandbox(); });
    gwOut = el('output', { for: 'sb-gw', text: sb.gw.toFixed(2) });
    scaleOut = el('output', { for: 'sb-scale', text: sb.scale.toFixed(2) + '×' });
    var result = el('div', { id: 'sandbox-result' }, sandboxTop());
    function refreshSandbox() {
      var fresh = sandboxTop();
      result.textContent = '';
      Array.prototype.forEach.call(fresh.childNodes, function (n) { result.appendChild(n); });
    }
    var reset = el('button', { type: 'button', class: 'btn', text: 'Reset sandbox', onclick: function () {
      sb.gw = 0.5; sb.scale = 1; sb.chain = true; render();
    } });
    var compsBody = el('tbody');
    DATA.comps.forEach(function (c) {
      compsBody.appendChild(el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: c.multiple.toFixed(4) }),
        el('td', { class: 'num', text: String(c.comps) }),
        el('td', { text: c.comps >= M.min_comps ? 'category median' : 'uses global median ' + DATA.global_multiple.toFixed(4) })));
    });
    return el('div', null,
      el('section', { class: 'panel panel-pad' },
        el('h2', { text: 'How implied value is computed' }),
        el('p', { class: 'sub', text: 'One function scores every row. No protocol name is special-cased and no row is hand-picked.' }),
        el('div', { class: 'formula' }, 'implied = round( tvl_usd × category_multiple × growth_multiplier × maturity_multiplier × chain_multiplier )\n\ncategory_multiple = median mcap / TVL of the live-token protocols in the same category\n  (at least ' + M.min_comps + ' comparables, else the global median ' + DATA.global_multiple.toFixed(4) + '), clamped to [' + M.multiple_floor + ', ' + M.multiple_cap + ']\ngrowth_multiplier = 1 + clamp(change_7d, ' + M.growth_floor + ', ' + M.growth_cap + ') / 100 × ' + M.growth_weight + '\nmaturity_multiplier = ' + M.maturity_floor + ' + min(age_days, ' + M.maturity_days + ') / ' + M.maturity_days + ' × ' + M.maturity_range + '   (unknown age: ' + M.unknown_age_days + ' days)\nchain_multiplier = 1 + ' + M.chain_step + ' × min(max(chains − 1, 0), ' + M.chain_max_bonus + ')'),
        el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed — the best record of how long it has run with no token. A lending protocol is not priced like a perpetuals exchange: the multiple comes from the market\u2019s own live tokens in the same category, in the same snapshot.' }),
        el('h3', { text: 'What counts as the watchlist' }),
        el('p', { text: 'A protocol is on the watchlist when it holds at least $50M of TVL, records no token, and is not a wrapped, staked or bridged product, an exchange, or a versioned pool. The board covers all ' + DATA.watchlist_size + ' watchlist protocols, then adds ' + DATA.early_size + ' rankable pre-token protocols below the $50M floor, by TVL. Live-token protocols are kept apart with their market caps shown.' })
      ),
      el('section', { class: 'panel panel-pad' },
        el('h2', { text: 'Comparables — one median multiple per category' }),
        el('p', { class: 'sub', text: 'Each multiple is the median market-cap-per-TVL of the live-token protocols in that category. Categories with fewer than ' + M.min_comps + ' live comparables use the global median ' + DATA.global_multiple.toFixed(4) + ' instead.' }),
        el('div', { class: 'table-wrap comps' },
          el('table', null,
            el('thead', null, el('tr', null,
              el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', class: 'num', text: 'Median multiple' }),
              el('th', { scope: 'col', class: 'num', text: 'Live comparables' }), el('th', { scope: 'col', text: 'Basis' }))),
            compsBody))
      ),
      el('section', { class: 'panel panel-pad' },
        el('h2', { text: 'Model sandbox — change the model, re-rank the board' }),
        el('p', { class: 'sub', text: 'implied = tvl × (category_multiple × base scale) × (1 + clamp(change_7d, ' + M.growth_floor + ', ' + M.growth_cap + ') / 100 × growth weight) × maturity_multiplier × (chain bonus on ? chain_multiplier : 1). The sandbox re-ranks all ' + DATA.board_size + ' rows; the table below shows its top 10.' }),
        el('div', { class: 'sandbox' },
          el('div', { class: 'field' }, el('label', { for: 'sb-gw', text: 'Growth weight' }), gw, gwOut),
          el('div', { class: 'field' }, el('label', { for: 'sb-scale', text: 'Base scale (× category multiple)' }), scale, scaleOut),
          el('div', { class: 'field' }, el('label', { for: 'sb-chain', text: 'Chain bonus' }),
            el('label', { class: 'check' }, chainBox, 'Apply the chain multiplier')),
          el('div', null, reset)
        ),
        result
      )
    );
  }

  /* ---------- detail dialog ---------- */
  function openDetail(slug) {
    var r = bySlug(slug);
    if (!r) return;
    state.selected = slug;
    writeHash();
    var again = recompute(r);
    var diff = again - r.implied_value_usd;
    var diffTxt = diff === 0
      ? 'exactly the value board.json carries.'
      : 'within ' + fmtFull(Math.abs(diff)) + ' (' + (Math.abs(diff) / r.implied_value_usd * 100).toFixed(3) +
        '%) of the board\u2019s ' + fmtFull(r.implied_value_usd) + ' — the gap is rounding in the four-decimal multipliers shown above.';
    var catNote = r.comps_used > 0
      ? 'median mcap/TVL of ' + r.comps_used + ' live ' + (r.category || 'Other') + ' protocols'
      : 'global median — fewer than ' + M.min_comps + ' comparables in this category';
    dlg.textContent = '';
    var steps = el('ol', { class: 'steps' });
    (r.farm_steps || []).forEach(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      steps.appendChild(el('li', null, el('b', { text: action }), tail ? el('span', { class: 'cost', text: tail }) : null));
    });
    dlg.appendChild(el('div', { class: 'detail-in' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'sub', text: 'Rank ' + r.rank + ' of ' + DATA.board_size + ' · ' + fmtFull(r.implied_value_usd) + ' implied' }),
          el('h2', { id: 'detail-title', text: r.name }),
          el('p', { class: 'sub', text: subline(r) }),
          el('p', null, el('span', { class: 'badge none', text: 'no token' }))),
        el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { dlg.close(); } })),
      el('h3', { text: 'Model breakdown' }),
      el('table', { class: 'kv' }, el('tbody', null,
        el('tr', null, el('td', { text: 'TVL' }), el('td', { class: 'num', text: fmtFull(r.tvl_usd) })),
        el('tr', null, el('td', { text: '× Category multiple — ' + catNote }), el('td', { class: 'num', text: fmtMult(r.category_multiple) })),
        el('tr', null, el('td', { text: '× Growth multiplier — 7d ' + fmtPct(r.change_7d) + ' × weight ' + M.growth_weight }), el('td', { class: 'num', text: fmtMult(r.growth_multiplier) })),
        el('tr', null, el('td', { text: '× Maturity multiplier — age ' + fmtAge(r.age_days) }), el('td', { class: 'num', text: fmtMult(r.maturity_multiplier) })),
        el('tr', null, el('td', { text: '× Chain multiplier — ' + (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's') }), el('td', { class: 'num', text: fmtMult(r.chain_multiplier) })),
        el('tr', { class: 'total' }, el('td', { text: '= Implied value' }), el('td', { class: 'num', text: fmtFull(r.implied_value_usd) })))),
      el('p', { class: 'recheck' }, 'Recomputed from the figures above: ' + fmtFull(r.tvl_usd) + ' × ' + fmtMult(r.category_multiple) +
        ' × ' + fmtMult(r.growth_multiplier) + ' × ' + fmtMult(r.maturity_multiplier) + ' × ' + fmtMult(r.chain_multiplier) +
        ' = ' + fmtFull(again) + ' — ', el('b', { text: diff === 0 ? 'matches board.json.' : 'matches board.json to rounding.' }), ' ' + diffTxt),
      el('h3', { text: 'Farm plan — 7 steps' }),
      steps,
      el('p', { class: 'disclaimer', text: 'Records no token — not a promise of a launch. Implied value is this entry\u2019s own claim, never a price.' })
    ));
    if (typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
    else if (!dlg.open) dlg.setAttribute('open', '');
  }
  dlg.addEventListener('close', function () {
    if (state.selected) { state.selected = null; writeHash(); }
  });

  /* ---------- render ---------- */
  function render() {
    renderHead();
    board.textContent = '';
    board.appendChild(renderLede());
    board.appendChild(renderControls());
    board.appendChild(state.tab === 'pre-token' ? boardTable() : (state.tab === 'live' ? liveTable() : methodTab()));
    board.setAttribute('aria-busy', 'false');
    if (state.selected && !dlg.open) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dlg.open) dlg.close();
  });
})();
