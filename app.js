// White Castle client. Renders whatever state the server sends; all rules live in the backend.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const attr = (o) => esc(JSON.stringify(o));
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  const S = {
    ws: null, on: false, room: null, game: null, legal: [], sel: null, ui: {}, toast: '',
    chat: [], tab: 'board', unread: { log: 0, chat: 0 }, lastSeq: null,
  };
  const SEAT_COLORS = ['red', 'blue', 'yellow', 'green'];
  const LOC = ['Gate', 'Floor 1', 'Floor 2', 'Daimyo'];
  const GEISHA_LOC = { E: 'Tea Garden entrance', S1: 'Path of Tea, step 1', S2: 'Path of Tea, step 2', P: 'Pond Overlook' };
  const geishaLoc = (l) => GEISHA_LOC[l] || `Tea House room ${Number(l.slice(1)) + 1}`;
  const MEMBER = { coral: 'courtier', black: 'gardener', white: 'warrior', green: 'geisha' };
  const LINE_ROW = { coral: 0, black: 1, white: 2 };
  const COLORS = ['coral', 'black', 'white'];
  const bColors = (g) => (g.matcha ? [...COLORS, 'green'] : COLORS);

  const mqWide = window.matchMedia('(min-width: 1360px)');
  const mqMid = window.matchMedia('(min-width: 760px)');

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
        trackLog(m.game);
        S.game = m.game; S.legal = m.legal; S.sel = null; S.ui = {};
      } else if (m.t === 'chatlog') {
        S.chat = m.msgs;
      } else if (m.t === 'chat') {
        if (!S.chat.some((c) => c.id === m.msg.id)) S.chat.push(m.msg);
        if (S.chat.length > 150) S.chat.shift();
        if (m.msg.seat !== (S.room && S.room.you) && !paneVisible('chat')) S.unread.chat++;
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

  // log entries carry a monotonic seq, so "new since last time" works even after the log is trimmed
  function trackLog(g) {
    const last = g.history.length ? g.history[g.history.length - 1].seq : 0;
    if (S.lastSeq !== null && last > S.lastSeq && !paneVisible('log')) S.unread.log += last - S.lastSeq;
    S.lastSeq = last;
  }

  // which panes are on screen at the current width: wide = all, mid = board + one side pane, narrow = one pane
  function sideTab() { return S.tab === 'board' ? 'players' : S.tab; }
  function paneVisible(t) {
    if (mqWide.matches) return true;
    if (mqMid.matches) return t === 'board' || t === sideTab();
    return S.tab === t;
  }

  // ------------------------------------------------------------ ops -> html
  const g1 = (k, n, neg) => `<span class="g ${neg ? 'neg' : ''}">${icon(k)}${n > 1 || neg ? n : ''}</span>`;
  const costHTML = (c) => Object.entries(c).map(([k, n]) => g1(k, n, true)).join('');
  function opsHTML(ops) {
    return `<span class="ops">${(ops || []).map((op) => {
      if (op.gain) return Object.entries(op.gain).map(([k, n]) => g1(k, n)).join('');
      if (op.any) return g1('any', op.any);
      if (op.do) return `<span class="g do" title="${esc(DO_NAMES[op.do] || op.do)}">${DO_ICON[op.do] ? icon(DO_ICON[op.do]) : `<small>${esc(DO_NAMES[op.do] || op.do)}</small>`}</span>`;
      if (op.favor) return icon('favor');
      if (op.pay) return costHTML(op.pay);
      if (op.takeCard) return `<small>take ${esc(op.takeCard)} card</small>`;
      if (op.option) return `<span class="opt">${costHTML(op.option.cost)}&#8594;${opsHTML(op.option.then)}</span>`;
      if (op.choose) return op.choose.map(opsHTML).join('<span class="muted"> or </span>');
      if (op.anyOrder) return op.anyOrder.map(opsHTML).join('<span class="muted"> + </span>');
      return '';
    }).join('')}</span>`;
  }
  const DO_ICON = { courtier: 'courtier', warrior: 'warrior', gardener: 'gardener', well: 'well', lantern: 'lantern', geisha: 'geisha', geishaStep: 'geisha', climbFree: 'courtier' };
  const DO_NAMES = {
    courtier: 'Courtier action', warrior: 'Warrior action', gardener: 'Gardener action', well: 'The Well action', lantern: 'Lantern reward',
    geisha: 'Geisha action', geishaStep: 'Move a geisha 1 step free', climbFree: 'Climb one floor free', pond: 'Pond action',
    lilies: '3 water lily rewards', overlookTile: 'Pond ceremony tile', castleAny: 'any castle action', castleLight2: '2 light castle actions',
    yardBlue: 'a blue yard action', yardYellow2: '2 yard rewards', stoneRewards2: '2 stone garden rewards', blueFree: 'free blue curtain',
    skirtsTake: 'take an Outskirts card', skirtsBlue: 'blue curtain', skirtsYellowBoth: 'both yellow curtains',
  };
  const members = (list) => `<span class="members">${list.map((pi) => meeple(G().players[pi].color)).join('')}</span>`;

  // ------------------------------------------------------------ helpers
  const G = () => S.game;
  const me = () => S.room.you;
  const nameOf = (i) => (S.room.seats[i] ? S.room.seats[i].name + (S.room.seats[i].bot ? ' (bot)' : '') : `P${i + 1}`);
  const seatHex = (i) => PLAYER_HEX[SEAT_COLORS[i]] || '#888';
  const myTurn = () => S.legal.length > 0;
  const isLegal = (space) => !!S.sel && S.legal.some((a) =>
    a.bridge === S.sel.bridge && a.end === S.sel.end && a.space.kind === space.kind && a.space.id === space.id);
  const placeAttrs = (space) => (isLegal(space) ? `data-a="place" data-d="${attr(space)}"` : '');
  const legalCls = (space) => (isLegal(space) ? ' legal' : '');
  const stackCap = (g) => (g.n === 2 ? 1 : 2);

  // A board space: its printed value, any dice sitting on it (stacked, oldest at the bottom, ringed in the owner's
  // colour) and the value the next die will be compared with.
  function slotHTML(g, printed, dice, cap) {
    const under = dice.length ? dice[dice.length - 1].value : printed;
    const stack = dice.length
      ? `<span class="dstack" style="--n:${dice.length}">${dice.map((d, i) => `<span class="dst" style="--i:${i};--own:${PLAYER_HEX[g.players[d.player].color]}">${die(d.color, d.value, 'die')}</span>`).join('')}</span>`
      : '';
    const full = cap && dice.length >= cap;
    return `<span class="slot">
      <span class="printed ${dice.length ? 'covered' : ''}" title="Printed value ${printed}${dice.length ? ' (covered by a die)' : ''}">${printed}</span>${stack}
      <span class="slotinfo ${full ? 'neg' : 'muted'}" title="${full ? 'No more dice fit here' : 'The next die is compared with this value'}">${full ? 'full' : `vs ${under}`} &middot; ${dice.length}/${cap || '&infin;'}</span></span>`;
  }
  const lineDie = (c, d, printed) => (d ? die(c, d.value, 'die sm') : `<span class="printed" title="Printed value ${printed}">${printed}</span>`);

  // ------------------------------------------------------------ screens
  function lobbyHTML() {
    const saved = store.get('wc-name') || '';
    return `<div class="lobby">
      <div class="card"><h2 style="margin-top:0">Play</h2>
        <div class="row"><label>Your name <input id="name" maxlength="16" value="${esc(saved)}" placeholder="name"></label></div>
        <p class="muted">Create a room and share the code with friends, or try a game against bots on your own.</p>
        <label class="check"><input type="checkbox" id="matcha"> Play with the <b>Matcha</b> expansion</label>
        <div class="row" style="margin-top:8px"><button class="primary" data-a="create">Create room</button>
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
      <ul>${r.seats.map((s, i) => `<li>${meeple(SEAT_COLORS[i])} ${esc(s.name)}${s.bot ? ' (bot)' : ''}${i === r.you ? ' &mdash; you' : ''}${i === 0 ? ' &mdash; host' : ''}${!s.online ? ' <span class="neg">offline</span>' : ''}</li>`).join('')}</ul>
      ${r.host
        ? `<label class="check"><input type="checkbox" data-a="optMatcha" ${r.options.matcha ? 'checked' : ''}> Matcha expansion</label>
           <div class="row" style="margin-top:8px"><button data-a="addBot" ${r.seats.length >= 4 ? 'disabled' : ''}>Add bot</button>
           <button class="primary" data-a="start" ${r.seats.length < 2 ? 'disabled' : ''}>Start game</button></div>`
        : `<p class="muted">Expansion: ${r.options.matcha ? 'Matcha' : 'base game only'}. Waiting for the host to start&hellip;</p>`}
      ${S.toast ? `<p class="neg">${esc(S.toast)}</p>` : ''}</div>
      <div class="card"><h3 style="margin:0 0 8px" class="muted">Chat</h3>${chatInner(null)}</div></div>`;
  }

  function gameHTML() {
    const g = G();
    return `<div class="game" data-tab="${S.tab}">
      ${statusHTML(g)}
      <div class="pane" data-p="board">${bridgesHTML(g)}${castleHTML(g)}${groundsHTML(g)}${g.matcha ? matchaHTML(g) : ''}${yardsHTML(g)}${passageHTML(g)}</div>
      <div class="pane" data-p="players">${g.turnOrder.map((pi) => playerHTML(g, pi)).join('')}</div>
      <div class="sidecol">
        <section class="pane sect" data-p="log"><h3>Game log</h3>${logInner(g)}</section>
        <section class="pane sect" data-p="chat"><h3>Chat</h3>${chatInner(g)}</section>
      </div>
    </div>${tabsHTML(g)}${modalHTML(g)}`;
  }

  function statusHTML(g) {
    const who = g.phase === 'setup' ? g.setupOrder[g.setupIdx] : g.prompt ? g.prompt.player : g.turnOrder[g.cur];
    const mine = g.phase !== 'over' && who === me();
    const dice = bColors(g).reduce((s, c) => s + g.bridges[c].length, 0);
    let hint = '';
    if (g.phase === 'play' && mine && !g.prompt) hint = S.sel ? 'Now choose a highlighted space.' : 'Pick a die from either end of a bridge.';
    return `<div class="card statusbar">
      <span>Round <b>${g.round}</b>/3</span><span>Dice left: <b>${dice}</b></span>
      ${g.matcha ? '<span class="tag">Matcha</span>' : ''}
      ${g.phase === 'over' ? '<span class="turn">Game over</span>'
        : `<span class="turn ${mine ? 'me' : ''}">${mine ? 'Your turn' : esc(nameOf(who)) + "'s turn"}</span>`}
      <span class="muted hint">${hint}</span>
      ${g.meta.placeholder ? '<span class="warn">placeholder card data</span>' : ''}
      ${S.toast ? `<span class="neg">${esc(S.toast)}</span>` : ''}
      <button style="margin-left:auto" data-a="leave">Leave</button>
    </div>`;
  }

  function bridgesHTML(g) {
    return `<section class="sect"><h3>Bridges &amp; gardens</h3><div class="bridges">${bColors(g).map((c) => {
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
    const rows = room.slots.map((c, i) => `<div class="crow">${dieTile(c)}${opsHTML(room.card.rows[i])}</div>`).join('');
    return `<div class="room${legalCls(sp)}" ${placeAttrs(sp)}>
      <div class="spaceval">${slotHTML(g, room.printed, room.dice, stackCap(g))}<span class="muted">${esc(room.id)}</span></div>
      <div class="cardrows">${rows}<div class="crow light">${icon('lantern')}${opsHTML(room.card.light)}</div></div></div>`;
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
      return `<div class="space${legalCls(sp)}" ${placeAttrs(sp)}><div class="spaceval">${slotHTML(g, o.printed, o.dice, stackCap(g))}</div>
        <div class="cardrows">${o.choices.map((c) => `<div class="crow">${opsHTML(c)}</div>`).join('')}</div></div>`;
    }).join('');
    const well = { kind: 'well' };
    return `<section class="sect"><h3>Outside the walls &amp; the well</h3><div class="two">${out}
      <div class="space${legalCls(well)}" ${placeAttrs(well)}><div class="spaceval">${icon('well', 'ic big')}<span class="printed">1</span>
        <span class="wellDice">${g.well.dice.map((d) => `<span class="dst flat" style="--own:${PLAYER_HEX[g.players[d.player].color]}">${die(d.color, d.value, 'die sm')}</span>`).join('')}</span>
        <span class="slotinfo muted">${g.well.dice.length} here &middot; no limit</span></div>
        <div class="cardrows"><div class="crow">${icon('seal')}${g.well.tiles.map((t) => opsHTML(t.ops)).join('')}</div></div></div></div></section>`;
  }

  // ---- Matcha board: tea fields, outskirts, tea garden path, pond
  const geishaTokens = (g, loc) => `<span class="members">${g.players.flatMap((p) => (p.geishas || []).filter((l) => l === loc)
    .map(() => svg(meepleInner(PLAYER_HEX[p.color]), '0 0 24 24', 'ic', `${p.color} geisha`))).join('')}</span>`;

  function matchaHTML(g) {
    const M = g.matcha;
    const tea = M.teaFields.map((t, i) => {
      const sp = { kind: 'tea', id: i };
      return `<div class="space${legalCls(sp)}" ${placeAttrs(sp)}><div class="spaceval">${slotHTML(g, t.printed, t.dice, stackCap(g))}</div>
        <div class="cardrows"><div class="crow">${icon('geisha')}<span class="muted">Geisha action &mdash; any colour</span></div></div></div>`;
    }).join('');
    const skirts = M.outskirts.map((o, i) => {
      const sp = { kind: 'skirts', id: i }, top = M.decks[o.deck].top;
      return `<div class="space${legalCls(sp)}" ${placeAttrs(sp)}><div class="spaceval">${slotHTML(g, o.printed, o.dice, stackCap(g))}<span class="muted">${esc(o.deck)}</span></div>
        <div class="cardrows">${top ? `<div class="crow curtain y" title="Yellow curtain">${opsHTML(top.yellow)}</div><div class="crow curtain b" title="Blue curtain (costs a seal)">${opsHTML(top.blue)}</div>` : '<div class="crow muted">no cards left</div>'}</div></div>`;
    }).join('');
    const house = M.teaHouse.map((r, k) => `<div class="room"><div class="spaceval">${icon(r.type)}<span class="muted">${r.type} room ${k + 1} &mdash; scores 2&times; your ${r.type}s</span></div>
      <div class="crow">${opsHTML(r.tile.yellow)}</div><div>${geishaTokens(g, 'H' + k)}</div></div>`).join('');
    return `<section class="sect"><h3>Matcha: tea fields &amp; outskirts</h3><div class="two">${tea}${skirts}</div></section>
      <section class="sect"><h3>Matcha: tea garden</h3>
        <div class="path">
          <div class="pstep"><b>Entrance</b> <span class="muted">1 pt</span>${geishaTokens(g, 'E')}</div><span class="arrow">&rarr;</span>
          <div class="pstep"><b>Step 1</b> <span class="muted">2 pts, take a card</span>${geishaTokens(g, 'S1')}</div><span class="arrow">&rarr;</span>
          <div class="pstep"><b>Step 2</b> <span class="muted">3 pts, blue curtain</span>${geishaTokens(g, 'S2')}</div><span class="arrow">&rarr;</span>
          <div class="pstep"><b>Tea House</b> <span class="muted">see rooms</span></div>
        </div>
        <div class="two" style="margin-top:8px">${house}
          <div class="room"><div class="spaceval">${icon('well')}<b>Pond Overlook</b> <span class="muted">2 pts, 1 geisha per clan</span></div>
            <div class="crow">${icon('lantern')}${M.lilies.map((l) => opsHTML(l.ops)).join('<span class="muted"> </span>')}</div>
            <div class="crow">${icon('coin')}<b class="neg">3</b>&rarr;${opsHTML(M.overlook.blue)}</div><div>${geishaTokens(g, 'P')}</div></div></div></section>`;
  }

  function yardsHTML(g) {
    return `<section class="sect"><h3>Training yards</h3><div class="yards">${g.yards.map((y) => `<div class="yard">
      <div class="row">${icon('iron')}<b class="neg">${y.ironCost}</b><span class="muted">worth</span><b>${y.value}</b></div>${opsHTML(y.ops)}${members(y.warriors)}</div>`).join('')}</div></section>`;
  }

  function passageHTML(g) {
    const P = g.meta.passage;
    const cells = Array.from({ length: P.length + 1 }, (_, pos) => {
      const chk = P.checkpoints.find((c) => c.pos === pos);
      const toks = (g.track[pos] || []).map((pi) => `<div class="tok" title="${esc(nameOf(pi))}" style="background:${PLAYER_HEX[g.players[pi].color]}"></div>`).join('');
      return `<div class="pcell ${chk ? 'chk' : ''}">${chk ? `<span class="cost" title="Checkpoint: pay ${chk.cost} seal(s) to pass">${chk.cost}&#9679;</span>` : ''}${toks}<span>${pos}</span></div>`;
    }).join('');
    return `<section class="sect"><h3>Passage of time</h3><div class="track-wrap"><div class="passage">${cells}</div></div></section>`;
  }

  function playerHTML(g, pi) {
    const p = g.players[pi];
    const isMe = pi === me();
    const cur = g.phase === 'play' && (g.prompt ? g.prompt.player : g.turnOrder[g.cur]) === pi;
    const resKeys = g.matcha ? ['food', 'iron', 'mop', 'chasen'] : ['food', 'iron', 'mop'];
    const bar = (k) => `<div class="resbar"><span>${icon(k)} ${p.res[k]}</span><div class="pips">${Array.from({ length: 7 }, (_, i) => `<i class="${i < p.res[k] ? 'f' : ''}"></i>`).join('')}</div></div>`;
    const locs = [0, 1, 2, 3].map((l) => ({ l, n: p.courtiers.filter((x) => x === l).length })).filter((x) => x.n)
      .map((x) => `${LOC[x.l]} &times;${x.n}`).join(', ') || 'none out';
    const lineColors = g.matcha ? [...COLORS, 'green'] : COLORS;
    const lines = lineColors.map((c) => {
      const green = c === 'green';
      const line = green ? g.meta.greenLine : g.meta.lines[c], vis = 5 - p.left[MEMBER[c]], sp = { kind: 'domain' };
      const mineLegal = isMe && S.sel && S.sel.bridge === c && isLegal(sp);
      const reward = green
        ? (p.ceremony ? `${g1('seal', 1, true)}&#9654;${opsHTML(p.ceremony.blue)}` : '')
        : (p.actionCard ? opsHTML(p.actionCard.rows[LINE_ROW[c]]) : '');
      return `<div class="dline${mineLegal ? ' legal' : ''}" ${mineLegal ? `data-a="place" data-d="${attr(sp)}"` : ''}>
        <div class="dhead">${lineDie(c, p.domainDice[c], line.printed)} ${icon(MEMBER[c])}</div>
        <div class="dcells">${line.cells.map((ops, i) => `<span class="dcell ${i < vis ? 'vis' : ''}">${opsHTML(ops)}</span>`).join('')}
          <span class="dcell vis" title="${green ? 'Ceremony tile (costs 1 seal)' : 'Action card row'}">&#9654; ${reward}</span></div></div>`;
    }).join('');
    const exch = isMe ? `<div class="row" style="margin-top:6px"><button data-a="exchange" data-d='{"kind":"coin"}' ${p.seals < 1 ? 'disabled' : ''}>1 ${icon('seal')} &rarr; 1 ${icon('coin')}</button>
        ${resKeys.map((r) => `<button data-a="exchange" data-d='{"kind":"resource","res":"${r}"}' ${p.seals < 2 ? 'disabled' : ''}>2 ${icon('seal')} &rarr; ${icon(r)}</button>`).join('')}</div>` : '';
    return `<div class="card pl ${cur ? 'cur' : ''}" style="border-left-color:${PLAYER_HEX[p.color]}">
      <div class="name">${meeple(p.color, 'ic big')} ${esc(nameOf(pi))}${isMe ? ' (you)' : ''}</div>
      <div class="stats"><span class="stat">${icon('coin')}${p.coins}</span><span class="stat">${icon('seal')}${p.seals}/5</span>
        <span class="stat">${icon('cp')}${p.cp}</span><span class="stat">${icon('influence')}${p.pos}</span></div>
      <div class="resbars">${resKeys.map(bar).join('')}</div>
      <div class="muted">Left at home: ${icon('courtier')}${p.left.courtier} ${icon('gardener')}${p.left.gardener} ${icon('warrior')}${p.left.warrior}${g.matcha ? ` ${icon('geisha')}${p.left.geisha}` : ''}<br>Courtiers: ${locs}
        ${g.matcha ? `<br>Geishas: ${p.geishas.length ? p.geishas.map(geishaLoc).join(', ') : 'none out'}` : ''}</div>
      <div class="domain">${lines}</div>
      <div class="lantern">${icon('lantern')}${p.lantern.map((c) => `<span class="lc">${opsHTML(c.ops)}</span>`).join('')}</div>
      ${g.matcha && p.ceremony ? `<div class="muted" style="margin-top:4px" title="Your Ceremony tile (used by green dice)">Ceremony tile: ${opsHTML(p.ceremony.blue)}</div>` : ''}
      ${exch}</div>`;
  }

  // ------------------------------------------------------------ game log + chat + tabs
  function logInner(g) {
    let lastR = 0;
    const items = g.history.map((h) => {
      const div = h.r !== lastR ? `<div class="rdiv">Round ${h.r}</div>` : '';
      lastR = h.r;
      const who = h.p >= 0 ? `${meeple(g.players[h.p].color)} <b>${esc(nameOf(h.p))}</b> ` : '';
      return `${div}<div class="le ${h.p < 0 ? 'sys' : ''}">${who}${esc(h.msg)}</div>`;
    }).join('');
    return `<div class="scroller" id="logScroll">${items}</div>`;
  }

  function chatInner(g) {
    const items = S.chat.map((m) => {
      if (m.sys) return `<div class="cm sys">${esc(m.text)}</div>`;
      return `<div class="cm ${m.seat === (S.room && S.room.you) ? 'mine' : ''}"><b style="color:${seatHex(m.seat)}">${esc(m.name)}</b> <span>${esc(m.text)}</span></div>`;
    }).join('');
    return `<div class="scroller" id="chatScroll">${items || '<div class="cm sys">No messages yet.</div>'}</div>
      <form class="chatform" data-form="chat"><input id="chatIn" maxlength="300" autocomplete="off" placeholder="Message&hellip;" aria-label="Chat message"><button class="primary" type="submit">Send</button></form>`;
  }

  function tabsHTML(g) {
    const active = mqMid.matches && !mqWide.matches ? sideTab() : S.tab;
    const needMe = g.phase !== 'over' && (g.phase === 'setup' ? g.setupOrder[g.setupIdx] === me() : (g.prompt ? g.prompt.player === me() : myTurn()));
    const tabs = [['board', 'Board'], ['players', 'Players'], ['log', 'Log'], ['chat', 'Chat']];
    return `<nav class="tabs" aria-label="Sections">${tabs.map(([t, label]) => {
      const n = S.unread[t] || 0;
      const dot = t === 'board' && needMe && !paneVisible('board') ? '<i class="bdg dotbadge">!</i>' : n ? `<i class="bdg">${n > 99 ? '99+' : n}</i>` : '';
      return `<button class="tab ${active === t ? 'on' : ''}" data-t="${t}" data-a="tab" data-d='{"t":"${t}"}'>${label}${dot}</button>`;
    }).join('')}</nav>`;
  }

  // ------------------------------------------------------------ prompts
  const modal = (title, body) => `<div class="modal"><div class="box"><h2>${title}</h2>${body}</div></div>`;

  function modalHTML(g) {
    if (g.phase === 'over') return resultsHTML(g);
    if (g.phase === 'setup') {
      const who = g.setupOrder[g.setupIdx];
      if (who !== me()) return '';
      return modal('Choose your starting cards', `<div class="choices">${g.startPairs.map((pr, i) => pr.taken ? '' :
        `<button data-a="pickStart" data-d='{"pair":${i}}'><span class="pair">Resources: ${opsHTML(pr.res.ops)} lantern ${opsHTML(pr.res.lantern)}
          ${pr.res.decree ? `decree ${opsHTML(pr.res.decree.lantern)}` : ''}<br>Action rows: ${pr.action.rows.map(opsHTML).join(' | ')}
          ${pr.tile ? `<br>Ceremony tile: ${opsHTML(pr.tile.blue)}` : ''}</span></button>`).join('')}</div>`);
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
        return modal('Claim a favor from the Daimyo', `<div class="choices">${pr.slots.map((i) => `<button ${ans({ slot: i })}>${opsHTML(g.daimyo.slots[i].ops)}</button>`).join('')}</div>`);
      case 'courtier': return courtierModal(g, pr);
      case 'geisha': return geishaModal(g, pr);
      case 'pick': return pickModal(pr);
      default: return modal('Unknown prompt', esc(pr.type));
    }
  }

  function courtierModal(g, pr) {
    const c = S.ui.court || (S.ui.court = { audience: false, climb: null });
    const p = g.players[pr.player];
    const climbs = pr.climbs.flatMap((cl) => cl.targets.map((room) => ({ from: cl.from, levels: cl.levels, room, cost: cl.cost, loc: p.courtiers[cl.from] })));
    const picked = (x) => c.climb && c.climb.from === x.from && c.climb.levels === x.levels && c.climb.room === x.room;
    return modal('Courtier action', `${pr.audience ? `<button class="${c.audience ? 'primary' : ''}" data-a="cAud">${c.audience ? '&#10003; ' : ''}Request an audience &mdash; pay ${g1('coin', 2, true)}, new courtier to the Gate</button>` : ''}
      ${climbs.length ? `<div class="muted">Social climbing (one move):</div><div class="choices">${climbs.map((x) => `<button class="${picked(x) ? 'primary' : ''}" data-a="cClimb" data-d="${attr({ from: x.from, levels: x.levels, room: x.room })}">${LOC[x.loc]} &rarr; ${x.room === 'daimyo' ? 'Daimyo' : 'room ' + esc(x.room)} &mdash; ${x.cost ? g1('mop', x.cost, true) : 'free'}</button>`).join('')}</div>` : ''}
      <div class="row"><button class="primary" data-a="cGo" ${c.audience || c.climb ? '' : 'disabled'}>Do it</button>
      <button data-a="answer" data-d='{}'>Skip</button></div>`);
  }

  function geishaModal(g, pr) {
    const c = S.ui.gei || (S.ui.gei = { audience: false, move: null });
    const p = g.players[pr.player];
    const moves = pr.moves.flatMap((m) => m.targets.map((to) => ({ from: m.from, steps: m.steps, to, cost: m.cost, at: p.geishas[m.from] })));
    const picked = (x) => c.move && c.move.from === x.from && c.move.steps === x.steps && c.move.to === x.to;
    return modal('Geisha action', `${pr.audience ? `<button class="${c.audience ? 'primary' : ''}" data-a="gAud">${c.audience ? '&#10003; ' : ''}Send a geisha to the Tea Garden &mdash; pay ${g1('coin', 2, true)}</button>` : ''}
      ${moves.length ? `<div class="muted">Walk the Path of Tea (one move):</div><div class="choices">${moves.map((x) => `<button class="${picked(x) ? 'primary' : ''}" data-a="gMove" data-d="${attr({ from: x.from, steps: x.steps, to: x.to })}">${geishaLoc(x.at)} &rarr; ${geishaLoc(x.to)} &mdash; ${x.cost ? g1('chasen', x.cost, true) : 'free'}</button>`).join('')}</div>` : ''}
      <div class="row"><button class="primary" data-a="gGo" ${c.audience || c.move ? '' : 'disabled'}>Do it</button>
      <button data-a="answer" data-d='{}'>Skip</button></div>`);
  }

  function pickModal(pr) {
    const sel = S.ui.pick || (S.ui.pick = []);
    return modal(esc(pr.title) + (pr.count > 1 ? ` (choose ${pr.count})` : ''), `<div class="choices">${pr.options.map((o, i) =>
      `<button class="${sel.includes(i) ? 'primary' : ''}" data-a="pickTog" data-d='{"i":${i},"count":${pr.count}}'>${sel.includes(i) ? '&#10003; ' : ''}<span class="muted">${esc(o.label)}</span> ${opsHTML(o.ops)}</button>`).join('')}</div>
      ${pr.count > 1 ? `<button class="primary" data-a="pickGo" ${sel.length === pr.count ? '' : 'disabled'}>Confirm (${sel.length}/${pr.count})</button>` : ''}`);
  }

  function resultsHTML(g) {
    const keys = ['game', 'coins', 'resources', 'passage', 'courtiers', 'warriors', 'gardeners', ...(g.matcha ? ['geishas'] : []), 'total'];
    const order = g.players.map((p) => p.idx).sort((a, b) => g.scores[b].total - g.scores[a].total);
    return modal(`${esc(nameOf(g.winner))} wins!`, `<div class="track-wrap"><table class="scores"><tr><th></th>${keys.map((k) => `<th>${k}</th>`).join('')}</tr>
      ${order.map((i) => `<tr><td>${meeple(g.players[i].color)} ${esc(nameOf(i))}</td>${keys.map((k) => `<td>${k === 'total' ? '<b>' + g.scores[i][k] + '</b>' : g.scores[i][k]}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="row"><button class="primary" data-a="leave">Back to lobby</button></div>`);
  }

  // ------------------------------------------------------------ events
  const H = {
    create: () => send({ t: 'create', name: nm(), matcha: $('#matcha').checked }),
    demo: () => send({ t: 'demo', name: nm(), bots: Number($('#bots').value), matcha: $('#matcha').checked }),
    join: () => send({ t: 'join', room: $('#code').value.trim(), name: nm() }),
    optMatcha: (d, el) => send({ t: 'options', matcha: el.checked }),
    addBot: () => send({ t: 'addBot' }),
    start: () => send({ t: 'start' }),
    leave: () => { store.set('wc-session', 'null'); location.reload(); },
    tab: (d) => { S.tab = d.t; S.unread.log = paneVisible('log') ? 0 : S.unread.log; render(); },
    selDie: (d) => { S.sel = S.sel && S.sel.bridge === d.bridge && S.sel.end === d.end ? null : d; render(); },
    place: (d) => act({ type: 'place', bridge: S.sel.bridge, end: S.sel.end, space: d }),
    answer: (d) => act({ type: 'answer', ...d }),
    pickStart: (d) => act({ type: 'pickStart', pair: d.pair }),
    exchange: (d) => act({ type: 'exchange', ...d }),
    anyAdj: (d) => { const a = S.ui.any; a[d.r] = Math.max(0, a[d.r] + d.n); render(); },
    anyGo: () => act({ type: 'answer', pick: S.ui.any }),
    cAud: () => { S.ui.court.audience = !S.ui.court.audience; render(); },
    cClimb: (d) => { const c = S.ui.court; c.climb = same(c.climb, d) ? null : d; render(); },
    cGo: () => { const c = S.ui.court; act({ type: 'answer', audience: c.audience, climb: c.climb || undefined }); },
    gAud: () => { S.ui.gei.audience = !S.ui.gei.audience; render(); },
    gMove: (d) => { const c = S.ui.gei; c.move = same(c.move, d) ? null : d; render(); },
    gGo: () => { const c = S.ui.gei; act({ type: 'answer', audience: c.audience, move: c.move || undefined }); },
    pickTog: (d) => {
      const sel = S.ui.pick || (S.ui.pick = []);
      if (d.count === 1) return act({ type: 'answer', picks: [d.i] });
      const at = sel.indexOf(d.i);
      if (at >= 0) sel.splice(at, 1); else if (sel.length < d.count) sel.push(d.i);
      render();
    },
    pickGo: () => act({ type: 'answer', picks: S.ui.pick }),
  };
  const same = (a, b) => !!a && JSON.stringify(a) === JSON.stringify(b);
  function nm() { const v = ($('#name').value.trim() || 'Player').slice(0, 16); store.set('wc-name', v); return v; }

  // Re-rendering replaces the DOM, so keep what the user is in the middle of: typed text, focus, scroll positions.
  function snapshot() {
    const app = $('#app');
    const vals = {};
    app.querySelectorAll('input[id], select[id]').forEach((el) => { vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    const ae = document.activeElement;
    const focus = ae && ae.id && app.contains(ae) ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null;
    const scr = {};
    app.querySelectorAll('.scroller[id]').forEach((el) => {
      scr[el.id] = { top: el.scrollTop, atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 40 };
    });
    return { vals, focus, scr, y: window.scrollY };
  }
  function restore(sn) {
    for (const [id, v] of Object.entries(sn.vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = v; else el.value = v;
    }
    document.querySelectorAll('#app .scroller[id]').forEach((el) => {
      const was = sn.scr[el.id];
      el.scrollTop = !was || was.atEnd ? el.scrollHeight : was.top; // new or pinned to the bottom: follow the newest line
    });
    if (sn.focus) {
      const el = document.getElementById(sn.focus.id);
      if (el) { el.focus(); try { el.setSelectionRange(sn.focus.s, sn.focus.e); } catch { /* not a text input */ } }
    }
    window.scrollTo(0, sn.y);
  }

  function render() {
    const sn = snapshot();
    for (const t of ['log', 'chat']) if (paneVisible(t)) S.unread[t] = 0;
    $('#app').innerHTML = !S.room ? lobbyHTML() : !S.game ? waitingHTML() : gameHTML();
    restore(sn);
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled || el.tagName === 'INPUT') return;
    const fn = H[el.dataset.a];
    if (fn) fn(el.dataset.d ? JSON.parse(el.dataset.d) : null, el);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('input[data-a]');
    if (el && H[el.dataset.a]) H[el.dataset.a](null, el);
  });
  document.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-form=chat]')) return;
    e.preventDefault();
    const input = $('#chatIn');
    const text = input.value.trim();
    if (text) { send({ t: 'chat', text }); input.value = ''; }
  });
  mqWide.addEventListener('change', render);
  mqMid.addEventListener('change', render);

  $('#bannerWrap').innerHTML = bannerArt();
  badge();
  render();
  connect();
})();
