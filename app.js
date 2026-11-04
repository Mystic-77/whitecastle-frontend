// White Castle client. Renders whatever state the server sends; all rules live in the backend.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const attr = (o) => esc(JSON.stringify(o));
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  const S = { ws: null, on: false, room: null, game: null, legal: [], sel: null, ui: {}, toast: '' };
  const LOC = ['Gate', 'Floor 1', 'Floor 2', 'Daimyo'];
  const MEMBER = { coral: 'courtier', black: 'gardener', white: 'warrior' };
  const LINE_ROW = { coral: 0, black: 1, white: 2 };
  const COLORS = ['coral', 'black', 'white'];

  // ------------------------------------------------------------ connection
  function connect() {
    const ws = new WebSocket(window.WC_CONFIG.wsUrl);
    S.ws = ws;
    ws.onopen = () => {
      S.on = true; badge();
      const saved = JSON.parse(store.get('wc-session') || 'null');
      if (saved && !S.room) send({ t: 'join', room: saved.room, name: saved.name });
    };
    ws.onclose = () => { S.on = false; badge(); setTimeout(connect, 2000); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === 'room') {
        S.room = m;
        store.set('wc-session', JSON.stringify({ room: m.code, name: m.seats[m.you].name }));
      } else if (m.t === 'state') {
        S.game = m.game; S.legal = m.legal; S.sel = null; S.ui = {};
      } else if (m.t === 'error') {
        S.toast = m.msg;
        if (/no such room|full or already/.test(m.msg)) store.set('wc-session', 'null');
        setTimeout(() => { S.toast = ''; render(); }, 3500);
      }
      render();
    };
  }
  const send = (o) => S.ws && S.ws.readyState === 1 && S.ws.send(JSON.stringify(o));
  const act = (action) => send({ t: 'act', action });
  function badge() { const c = $('#conn'); c.textContent = S.on ? 'online' : 'offline'; c.className = 'conn ' + (S.on ? 'on' : 'off'); }

  // ------------------------------------------------------------ ops -> html
  const g1 = (k, n, neg) => `<span class="g ${neg ? 'neg' : ''}">${icon(k)}${n > 1 || neg ? n : ''}</span>`;
  const costHTML = (c) => Object.entries(c).map(([k, n]) => g1(k === 'coin' ? 'coin' : k, n, true)).join('');
  function opsHTML(ops) {
    return `<span class="ops">${(ops || []).map((op) => {
      if (op.gain) return Object.entries(op.gain).map(([k, n]) => g1(k, n)).join('');
      if (op.any) return g1('any', op.any);
      if (op.do) return `<span class="g" title="${op.do}">${icon(op.do)}</span>`;
      if (op.favor) return icon('favor');
      if (op.option) return `<span class="opt">${costHTML(op.option.cost)}&#8594;${opsHTML(op.option.then)}</span>`;
      if (op.choose) return op.choose.map(opsHTML).join('<span class="muted"> or </span>');
      if (op.anyOrder) return op.anyOrder.map(opsHTML).join('<span class="muted"> + </span>');
      return '';
    }).join('')}</span>`;
  }
  const members = (list) => `<span class="members">${list.map((pi) => meeple(G().players[pi].color)).join('')}</span>`;

  // ------------------------------------------------------------ helpers
  const G = () => S.game;
  const me = () => S.room.you;
  const nameOf = (i) => S.room.seats[i] ? S.room.seats[i].name + (S.room.seats[i].bot ? ' (bot)' : '') : `P${i + 1}`;
  const myTurn = () => S.legal.length > 0;
  const isLegal = (space) => !!S.sel && S.legal.some((a) =>
    a.bridge === S.sel.bridge && a.end === S.sel.end && a.space.kind === space.kind && a.space.id === space.id);
  const diceHTML = (dice, cls = 'die sm') => `<span class="stack">${dice.map((d) => die(d.color, d.value, cls)).join('')}</span>`;
  const placeAttrs = (space) => (isLegal(space) ? `data-a="place" data-d="${attr(space)}"` : '');
  const legalCls = (space) => (isLegal(space) ? ' legal' : '');

  // ------------------------------------------------------------ screens
  function lobbyHTML() {
    const saved = store.get('wc-name') || '';
    return `<div class="lobby">
      <div class="card"><h2 style="margin-top:0">Play</h2>
        <div class="row"><label>Your name <input id="name" maxlength="16" value="${esc(saved)}" placeholder="name"></label></div>
        <p class="muted">Create a room and share the code with friends, or try a game against bots on your own.</p>
        <div class="row"><button class="primary" data-a="create">Create room</button>
          <button data-a="demo">Solo vs <select id="bots"><option>1</option><option selected>2</option><option>3</option></select> bots</button></div>
      </div>
      <div class="card"><h2 style="margin-top:0">Join</h2>
        <div class="row"><input id="code" maxlength="4" placeholder="CODE" style="width:90px;text-transform:uppercase">
          <button data-a="join">Join room</button></div></div>
      <p class="warn">Work in progress: card effects are placeholder data until the real card list is entered.</p>
      ${S.toast ? `<p class="neg">${esc(S.toast)}</p>` : ''}
    </div>`;
  }

  function waitingHTML() {
    const r = S.room;
    return `<div class="lobby"><div class="card"><h2 style="margin-top:0">Room <b>${r.code}</b></h2>
      <p class="muted">Share this code. ${r.seats.length}/4 seated.</p>
      <ul>${r.seats.map((s, i) => `<li>${esc(s.name)}${s.bot ? ' (bot)' : ''}${i === r.you ? ' &mdash; you' : ''}${i === 0 ? ' &mdash; host' : ''}${!s.online ? ' <span class="neg">offline</span>' : ''}</li>`).join('')}</ul>
      ${r.host ? `<div class="row"><button data-a="addBot" ${r.seats.length >= 4 ? 'disabled' : ''}>Add bot</button>
        <button class="primary" data-a="start" ${r.seats.length < 2 ? 'disabled' : ''}>Start game</button></div>` : '<p class="muted">Waiting for the host to start&hellip;</p>'}
      ${S.toast ? `<p class="neg">${esc(S.toast)}</p>` : ''}</div></div>`;
  }

  function gameHTML() {
    const g = G();
    return `<div class="game">
      ${statusHTML(g)}
      <div class="board">${bridgesHTML(g)}${castleHTML(g)}${groundsHTML(g)}${yardsHTML(g)}${passageHTML(g)}</div>
      <div class="players">${g.turnOrder.map((pi) => playerHTML(g, pi)).join('')}</div>
    </div>${modalHTML(g)}`;
  }

  function statusHTML(g) {
    const who = g.phase === 'setup' ? g.setupOrder[g.setupIdx] : g.prompt ? g.prompt.player : g.turnOrder[g.cur];
    const mine = g.phase !== 'over' && who === me();
    const dice = COLORS.reduce((s, c) => s + g.bridges[c].length, 0);
    let hint = '';
    if (g.phase === 'play' && mine && !g.prompt) hint = S.sel ? 'Now choose a highlighted space.' : 'Pick a die from either end of a bridge.';
    return `<div class="card statusbar">
      <span>Round <b>${g.round}</b>/3</span><span>Dice on bridges: <b>${dice}</b></span>
      ${g.phase === 'over' ? '<span class="turn">Game over</span>'
        : `<span class="turn ${mine ? 'me' : ''}">${mine ? 'Your turn' : esc(nameOf(who)) + "'s turn"}</span>`}
      <span class="muted">${hint}</span>
      ${g.meta.placeholder ? '<span class="warn">placeholder card data</span>' : ''}
      ${S.toast ? `<span class="neg">${esc(S.toast)}</span>` : ''}
      <button style="margin-left:auto" data-a="leave">Leave</button>
    </div>`;
  }

  function bridgesHTML(g) {
    return `<section class="sect"><h3>Bridges &amp; gardens</h3><div class="bridges">${COLORS.map((c) => {
      const dice = g.bridges[c];
      const btns = dice.map((v, i) => {
        const end = i === 0 ? 'left' : i === dice.length - 1 ? 'right' : null;
        const sel = S.sel && S.sel.bridge === c && S.sel.end === end;
        const ok = end && myTurn();
        return `<button class="dieBtn ${end ? 'end' : ''} ${sel ? 'sel' : ''}" ${ok ? `data-a="selDie" data-d="${attr({ bridge: c, end })}"` : 'disabled'}
          title="${end === 'left' ? 'Left end: also gives your lantern reward' : end ? 'Right end' : 'Not available'}">${die(c, v)}</button>`;
      }).join('');
      return `<div class="bridge"><div class="lbl"><span>${c} bridge</span><span>${icon('lantern')} &#8592; left</span></div>
        <div class="track">${btns || '<span class="muted">empty</span>'}</div>
        <div class="gardens">${g.gardens[c].map((card) => `<div class="gcard"><div class="hd"><span>${icon('food')}${card.foodCost}</span><span>${icon('cp')}${card.cp}</span></div>
          ${opsHTML(card.ops)}${members(card.gardeners)}</div>`).join('')}</div></div>`;
    }).join('')}</div></section>`;
  }

  function roomHTML(g, room) {
    const sp = { kind: 'castle', id: room.id };
    const rowTiles = room.slots.map((c, i) => `<div class="crow">${dieTile(c)}${opsHTML(room.card.rows[i])}</div>`).join('');
    return `<div class="room${legalCls(sp)}" ${placeAttrs(sp)}>
      <div class="spaceval"><span class="printed">${room.printed}</span>${diceHTML(room.dice)}<span class="muted">${esc(room.id)}</span></div>
      <div class="cardrows">${rowTiles}<div class="crow light">${icon('lantern')}${opsHTML(room.card.light)}</div></div></div>`;
  }

  function castleHTML(g) {
    const floor = (n) => Object.values(g.rooms).filter((r) => r.floor === n);
    return `<section class="sect"><h3>The castle</h3><div class="castle">
      <div><div class="floorlbl">Floor 3 &mdash; Daimyo</div><div class="room"><div class="cardrows">${g.daimyo.slots.map((s) =>
        `<div class="crow">${icon('favor')}${opsHTML(s.ops)}${s.occupant !== null ? members([s.occupant]) : ''}</div>`).join('')}</div></div></div>
      <div><div class="floorlbl">Floor 2 &mdash; Diplomats (${g.decks.diplomat} in deck)</div><div class="floor">${floor(2).map((r) => roomHTML(g, r)).join('')}</div></div>
      <div><div class="floorlbl">Floor 1 &mdash; Stewards (${g.decks.steward} in deck)</div><div class="floor">${floor(1).map((r) => roomHTML(g, r)).join('')}</div></div>
    </div></section>`;
  }

  function groundsHTML(g) {
    const out = g.outside.map((o, i) => {
      const sp = { kind: 'outside', id: i };
      return `<div class="space${legalCls(sp)}" ${placeAttrs(sp)}><div class="spaceval"><span class="printed">${o.printed}</span>${diceHTML(o.dice)}</div>
        <div class="cardrows">${o.choices.map((c) => `<div class="crow">${opsHTML(c)}</div>`).join('')}</div></div>`;
    }).join('');
    const well = { kind: 'well' };
    return `<section class="sect"><h3>Outside the walls &amp; the well</h3><div class="two">${out}
      <div class="space${legalCls(well)}" ${placeAttrs(well)}><div class="spaceval">${icon('well', 'ic big')}<span class="printed">1</span>${diceHTML(g.well.dice)}</div>
        <div class="cardrows"><div class="crow">${icon('seal')}${g.well.tiles.map((t) => opsHTML(t.ops)).join('')}</div></div></div></div></section>`;
  }

  function yardsHTML(g) {
    return `<section class="sect"><h3>Training yards</h3><div class="yards">${g.yards.map((y) => `<div class="yard">
      <div class="row">${icon('iron')}<b class="neg">${y.ironCost}</b><span class="muted">worth</span><b>${y.value}</b></div>${opsHTML(y.ops)}${members(y.warriors)}</div>`).join('')}</div></section>`;
  }

  function passageHTML(g) {
    const P = g.meta.passage;
    const cells = Array.from({ length: P.length + 1 }, (_, pos) => {
      const chk = P.checkpoints.find((c) => c.pos === pos);
      const toks = (g.track[pos] || []).map((pi) => `<div class="tok" style="background:${PLAYER_HEX[g.players[pi].color]}"></div>`).join('');
      return `<div class="pcell ${chk ? 'chk' : ''}">${chk ? `<span class="cost">${chk.cost}&#9679;</span>` : ''}${toks}<span>${pos}</span></div>`;
    }).join('');
    return `<section class="sect"><h3>Passage of time</h3><div class="track-wrap"><div class="passage">${cells}</div></div></section>`;
  }

  function playerHTML(g, pi) {
    const p = g.players[pi];
    const isMe = pi === me();
    const cur = g.phase === 'play' && (g.prompt ? g.prompt.player : g.turnOrder[g.cur]) === pi;
    const bar = (k) => `<div class="resbar"><span>${icon(k)} ${p.res[k]}</span><div class="pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < p.res[k] ? 'f' : ''}"></i>`).join('')}</div></div>`;
    const locs = [0, 1, 2, 3].map((l) => ({ l, n: p.courtiers.filter((x) => x === l).length })).filter((x) => x.n)
      .map((x) => `${LOC[x.l]} &times;${x.n}`).join(', ') || 'none out';
    const lines = COLORS.map((c) => {
      const line = g.meta.lines[c], vis = 5 - p.left[MEMBER[c]], sp = { kind: 'domain' };
      const mineLegal = isMe && S.sel && S.sel.bridge === c && isLegal(sp);
      return `<div class="dline${mineLegal ? ' legal' : ''}" ${mineLegal ? `data-a="place" data-d="${attr(sp)}"` : ''}>
        <div>${p.domainDice[c] ? die(c, p.domainDice[c].value, 'die sm') : `<span class="printed">${line.printed}</span>`} ${icon(MEMBER[c])}</div>
        <div class="dcells">${line.cells.map((ops, i) => `<span class="dcell ${i < vis ? 'vis' : ''}">${opsHTML(ops)}</span>`).join('')}
          <span class="dcell vis" title="action card row">&#9654; ${p.actionCard ? opsHTML(p.actionCard.rows[LINE_ROW[c]]) : ''}</span></div></div>`;
    }).join('');
    return `<div class="card pl ${cur ? 'cur' : ''}" style="border-left-color:${PLAYER_HEX[p.color]}">
      <div class="name">${meeple(p.color, 'ic big')} ${esc(nameOf(pi))}${isMe ? ' (you)' : ''}</div>
      <div class="stats"><span class="stat">${icon('coin')}${p.coins}</span><span class="stat">${icon('seal')}${p.seals}/5</span>
        <span class="stat">${icon('cp')}${p.cp}</span><span class="stat">${icon('influence')}${p.pos}</span></div>
      <div class="resbars">${bar('food')}${bar('iron')}${bar('mop')}</div>
      <div class="muted">Left at home: ${icon('courtier')}${p.left.courtier} ${icon('gardener')}${p.left.gardener} ${icon('warrior')}${p.left.warrior}<br>Courtiers: ${locs}</div>
      <div class="domain">${lines}</div>
      <div class="lantern">${icon('lantern')}${p.lantern.map((c) => `<span class="lc">${opsHTML(c.ops)}</span>`).join('')}</div>
      ${isMe ? `<div class="row" style="margin-top:6px"><button data-a="exchange" data-d='{"kind":"coin"}' ${p.seals < 1 ? 'disabled' : ''}>1 ${icon('seal')} &rarr; 1 ${icon('coin')}</button>
        ${['food', 'iron', 'mop'].map((r) => `<button data-a="exchange" data-d='{"kind":"resource","res":"${r}"}' ${p.seals < 2 ? 'disabled' : ''}>2 ${icon('seal')} &rarr; ${icon(r)}</button>`).join('')}</div>` : ''}
    </div>`;
  }

  // ------------------------------------------------------------ prompts
  function modalHTML(g) {
    if (g.phase === 'over') return resultsHTML(g);
    if (g.phase === 'setup') {
      const who = g.setupOrder[g.setupIdx];
      if (who !== me()) return '';
      return modal('Choose your starting cards', `<div class="choices">${g.startPairs.map((pr, i) => pr.taken ? '' :
        `<button data-a="pickStart" data-d='{"pair":${i}}'><span class="pair">Resources: ${opsHTML(pr.res.ops)} lantern ${opsHTML(pr.res.lantern)}
          ${pr.res.decree ? `decree ${opsHTML(pr.res.decree.lantern)}` : ''}<br>Action rows: ${pr.action.rows.map(opsHTML).join(' | ')}</span></button>`).join('')}</div>`);
    }
    const pr = g.prompt;
    if (!pr || pr.player !== me()) return '';
    const ans = (o) => `data-a="answer" data-d="${attr(o)}"`;
    switch (pr.type) {
      case 'any': {
        const a = S.ui.any || (S.ui.any = { food: 0, iron: 0, mop: 0 });
        const total = a.food + a.iron + a.mop;
        return modal(`Gain ${pr.n} resource${pr.n > 1 ? 's' : ''} of your choice`,
          ['food', 'iron', 'mop'].map((r) => `<div class="counter">${icon(r, 'ic big')}<button data-a="anyAdj" data-d='{"r":"${r}","n":-1}'>&minus;</button><b>${a[r]}</b><button data-a="anyAdj" data-d='{"r":"${r}","n":1}' ${total >= pr.n ? 'disabled' : ''}>+</button></div>`).join('') +
          `<button class="primary" data-a="anyGo" ${total === pr.n ? '' : 'disabled'}>Confirm (${total}/${pr.n})</button>`);
      }
      case 'option':
        return modal('Pay to continue?', `<div>Pay ${costHTML(pr.cost)} to ${opsHTML(pr.then)}</div>
          <div class="row"><button class="primary" ${ans({ accept: true })}>Pay</button><button ${ans({ accept: false })}>Skip</button></div>`);
      case 'choose':
        return modal('Choose one', `<div class="choices">${pr.options.map((o, i) => `<button ${ans({ pick: i })}>${opsHTML(o)}</button>`).join('')}</div>`);
      case 'anyOrder':
        return modal('Choose which action to do next', `<div class="choices">${pr.remaining.map((i) => `<button ${ans({ pick: i })}>${opsHTML(pr.items[i])}</button>`).join('')}</div>`);
      case 'checkpoint':
        return modal('Passage of time checkpoint', `<div>Pay ${g1('seal', pr.cost, true)} to move on (${pr.steps} step${pr.steps > 1 ? 's' : ''} left)?</div>
          <div class="row"><button class="primary" ${ans({ pay: true })}>Pay</button><button ${ans({ pay: false })}>Stay here</button></div>`);
      case 'warrior':
        return modal('Send a warrior to a training yard', `<div class="choices">${pr.yards.map((i) => `<button ${ans({ yard: i })}>${icon('iron')}<b class="neg">${g.yards[i].ironCost}</b> worth ${g.yards[i].value} ${opsHTML(g.yards[i].ops)}</button>`).join('')}</div>`);
      case 'gardener': {
        const all = Object.values(g.gardens).flat();
        return modal('Send a gardener to a garden', `<div class="choices">${pr.gardens.map((id) => { const c = all.find((x) => x.id === id); return `<button ${ans({ garden: id })}>${icon('food')}<b class="neg">${c.foodCost}</b> ${icon('cp')}${c.cp} ${opsHTML(c.ops)}</button>`; }).join('')}</div>`);
      }
      case 'favor':
        return modal("Claim a favor from the Daimyo", `<div class="choices">${pr.slots.map((i) => `<button ${ans({ slot: i })}>${opsHTML(g.daimyo.slots[i].ops)}</button>`).join('')}</div>`);
      case 'courtier': return courtierModal(g, pr);
      default: return modal('Unknown prompt', pr.type);
    }
  }

  function courtierModal(g, pr) {
    const c = S.ui.court || (S.ui.court = { audience: false, climb: null });
    const p = g.players[pr.player];
    const climbs = pr.climbs.flatMap((cl) => cl.targets.map((room) => ({ from: cl.from, levels: cl.levels, room, cost: cl.cost, loc: p.courtiers[cl.from] })));
    const picked = (x) => c.climb && c.climb.from === x.from && c.climb.levels === x.levels && c.climb.room === x.room;
    return modal('Courtier action', `${pr.audience ? `<button class="${c.audience ? 'primary' : ''}" data-a="cAud">${c.audience ? '&#10003; ' : ''}Request an audience &mdash; pay ${g1('coin', 2, true)}, new courtier to the Gate</button>` : ''}
      ${climbs.length ? `<div class="muted">Social climbing (one move):</div><div class="choices">${climbs.map((x) => `<button class="${picked(x) ? 'primary' : ''}" data-a="cClimb" data-d="${attr({ from: x.from, levels: x.levels, room: x.room })}">${LOC[x.loc]} &rarr; ${x.room === 'daimyo' ? 'Daimyo' : 'room ' + esc(x.room)} &mdash; ${g1('mop', x.cost, true)}</button>`).join('')}</div>` : ''}
      <div class="row"><button class="primary" data-a="cGo" ${c.audience || c.climb ? '' : 'disabled'}>Do it</button>
      <button data-a="answer" data-d='{}'>Skip</button></div>`);
  }

  const modal = (title, body) => `<div class="modal"><div class="box"><h2>${title}</h2>${body}</div></div>`;

  function resultsHTML(g) {
    const keys = ['game', 'coins', 'resources', 'passage', 'courtiers', 'warriors', 'gardeners', 'total'];
    const order = g.players.map((p) => p.idx).sort((a, b) => g.scores[b].total - g.scores[a].total);
    return modal(`${esc(nameOf(g.winner))} wins!`, `<table class="scores"><tr><th></th>${keys.map((k) => `<th>${k}</th>`).join('')}</tr>
      ${order.map((i) => `<tr><td>${meeple(g.players[i].color)} ${esc(nameOf(i))}</td>${keys.map((k) => `<td>${k === 'total' ? '<b>' + g.scores[i][k] + '</b>' : g.scores[i][k]}</td>`).join('')}</tr>`).join('')}</table>
      <div class="row"><button class="primary" data-a="leave">Back to lobby</button></div>`);
  }

  // ------------------------------------------------------------ events
  const H = {
    create: () => { const name = nm(); send({ t: 'create', name }); },
    demo: () => send({ t: 'demo', name: nm(), bots: Number($('#bots').value) }),
    join: () => send({ t: 'join', room: $('#code').value.trim(), name: nm() }),
    addBot: () => send({ t: 'addBot' }),
    start: () => send({ t: 'start' }),
    leave: () => { store.set('wc-session', 'null'); S.room = null; S.game = null; S.legal = []; location.reload(); },
    selDie: (d) => { S.sel = S.sel && S.sel.bridge === d.bridge && S.sel.end === d.end ? null : d; render(); },
    place: (d) => { act({ type: 'place', bridge: S.sel.bridge, end: S.sel.end, space: d }); },
    answer: (d) => act({ type: 'answer', ...d }),
    pickStart: (d) => act({ type: 'pickStart', pair: d.pair }),
    exchange: (d) => act({ type: 'exchange', ...d }),
    anyAdj: (d) => { const a = S.ui.any; a[d.r] = Math.max(0, a[d.r] + d.n); render(); },
    anyGo: () => act({ type: 'answer', pick: S.ui.any }),
    cAud: () => { S.ui.court.audience = !S.ui.court.audience; render(); },
    cClimb: (d) => { const c = S.ui.court; c.climb = c.climb && c.climb.from === d.from && c.climb.levels === d.levels && c.climb.room === d.room ? null : d; render(); },
    cGo: () => { const c = S.ui.court; act({ type: 'answer', audience: c.audience, climb: c.climb || undefined }); },
  };
  function nm() { const v = ($('#name').value.trim() || 'Player').slice(0, 16); store.set('wc-name', v); return v; }

  function render() {
    const app = $('#app');
    app.innerHTML = !S.room ? lobbyHTML() : !S.game ? waitingHTML() : gameHTML();
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = H[el.dataset.a];
    if (fn) fn(el.dataset.d ? JSON.parse(el.dataset.d) : null);
  });

  $('#bannerWrap').innerHTML = bannerArt();
  badge();
  render();
  connect();
})();
