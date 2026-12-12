// Public lobbies, shared by Infinitian, Geo Dive and Infinite Wordle.
// A page calls Lobby.setup({game, play, stop, home}):
//   play({seed, round, rounds, left, submit}) - show one round; call submit(points, label, [lat,lon]) once
//   stop(players, you)                        - the round is over: freeze it
//   home()                                    - back to the normal game
// Infinitian's lobby game is Fishing Spree: it passes turn(state, actions), and modes lists older games it can still join by link.
const Lobby = (() => {
  const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8787' : 'https://deepcut-answers.logankao99.workers.dev';
  const GAMES = { dive: ['Infinitian', 'index.html', '7 questions, rarest answers win'], spree: ['Fishing Spree', 'index.html', 'take turns naming answers with no repeats. Too slow and the hook gets you'], geo: ['Geo Dive', 'geo.html', '5 places, closest pins win'], wordle: ['Infinite Wordle', 'wordle.html', '3 words, fewest guesses win'] };
  const MEDAL = ['🥇', '🥈', '🥉'];
  let cfg, ws, st = null, code = '', leaving = false, tries = 0, note = '', poll, shown = '', ends = 0, autoEnds = 0, lastPhase = '', wantPub = true;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
  const pid = (() => {
    let v = ''; try { v = sessionStorage.getItem('dc-pid') || '' } catch {}
    if (!/^[a-z0-9]{8,24}$/.test(v)) { v = [...crypto.getRandomValues(new Uint8Array(12))].map(x => (x % 36).toString(36)).join(''); try { sessionStorage.setItem('dc-pid', v) } catch {} }
    return v;
  })();
  const newCode = () => [...Array(4)].map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
  const face = (m, line) => typeof buddy === 'function' ? buddy(m, line, 5) : `<p>${line}</p>`;

  const css = document.createElement('style');
  css.textContent = `
#party{position:fixed;inset:0;z-index:15;display:none;overflow-y:auto;padding:56px 10px 20px;text-align:center;background:radial-gradient(ellipse at top,#0d3b42 0%,#06171c 70%);font-family:inherit;color:#eafff8}
#party.full{display:block}
#party.dock{display:block;inset:auto 0 0 0;max-height:62vh;padding:10px;background:#06171ce6;border-top:3px solid #4fd6b8}
#party .pb{background:#0b2a30;border:3px solid #4fd6b8;box-shadow:6px 6px 0 #0008;padding:14px 16px;max-width:560px;margin:0 auto 14px}
#party.dock .pb{box-shadow:none;border:0;background:none;padding:4px 8px;margin:0 auto}
#party h2{margin:4px 0 8px;font-size:1.7rem}#party p{margin:8px 0}#party small{color:#9fcfc4}
#party button{font:inherit;font-weight:700;font-size:1.05rem;border:3px solid #ffc857;background:#ffc857;color:#2a1a00;padding:10px 16px;cursor:pointer;margin:4px;border-radius:0;box-shadow:none}
#party button.alt{background:transparent;color:#ffc857;text-decoration:none}#party button:disabled{opacity:.45;cursor:default}
#party input{font:inherit;font-size:1.1rem;background:#06171c;color:#eafff8;border:3px solid #4fd6b8;padding:9px 12px;border-radius:0;min-width:0;max-width:100%}
#party .code{font-size:2.6rem;font-weight:700;color:#ffc857;letter-spacing:.15em;margin:0}
#party ul{list-style:none;padding:0;margin:8px 0;text-align:left}
#party li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 4px;border-bottom:2px dashed #4fd6b833}
#party li.me{background:#4fd6b822}#party li.off{opacity:.45}#party li span{min-width:0;overflow-wrap:anywhere}#party li b{color:#ffc857;white-space:nowrap}#party li small{display:block}
#pstrip{position:fixed;z-index:14;top:8px;left:58px;right:8px;height:38px;display:none;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;background:#0b2a30;border:2px solid #4fd6b8;color:#eafff8;font-size:.95rem;white-space:nowrap;overflow:hidden}
body.inparty #pstrip{display:flex}body.inparty #app{padding-top:58px}
#pstrip b{color:#ffc857}#pstrip button{font:inherit;font-size:.9rem;background:none;border:0;box-shadow:none;color:#9fcfc4;padding:4px;cursor:pointer;text-decoration:underline}
#mute{z-index:5}
/* Fishing Spree: wooden signs hanging in the ocean instead of panels */
#party.sea{background:none}body:has(#party.sea) #app{visibility:hidden}
#party.sea .pb{position:relative;width:max-content;max-width:min(520px,100%);padding:12px 24px 16px;margin:0 auto 22px;color:#ffe9c4;background:repeating-linear-gradient(#8a5630 0 17px,#6d4223 17px 20px);border:4px solid #3d2412;box-shadow:inset 0 4px 0 #a5703f,0 6px 0 #0005;transform:rotate(-.7deg)}
#party.sea .pb+.pb{min-width:min(320px,100%);transform:rotate(.6deg)}
#party.sea .pb:before,#party.sea .pb:after{content:'';position:absolute;bottom:100%;height:130px;border-left:4px dotted #e2c08d}#party.sea .pb+.pb:before,#party.sea .pb+.pb:after{height:26px}
#party.sea .pb:before{left:24%}#party.sea .pb:after{right:24%}
#party.sea h2{font-size:clamp(1.8rem,8vw,2.6rem);line-height:1;text-shadow:3px 3px 0 #3d2412}
#party.sea small,#party.sea #pmsg{color:#ffe9c4!important}
#party.sea button{display:block;width:100%;margin:8px 0;background:#c98d4e;border:3px solid #3d2412;color:#2a1608;text-decoration:none}
#party.sea button:not(:disabled):hover,#party.sea button:focus-visible{background:#e2aa6a}
#party.sea .in,#party.sea li{display:flex;gap:8px;align-items:center}#party.sea .in button,#party.sea li button{width:auto;margin:0;flex:none}
#party.sea input{flex:1;width:100%;background:#3d2412;color:#ffe9c4;border:0;border-bottom:3px dashed #e2c08d}#party.sea input::placeholder{color:#d3b189}
#party.sea #pb{width:auto;margin:0 auto;background:none;border:0;color:#fff;font-weight:400;text-shadow:1px 1px 0 #000;text-decoration:underline}
#party.sea li{border-bottom:2px dashed #3d2412;border-left:0}#party.sea li.me{background:#3d241255}#party.sea .code{text-shadow:3px 3px 0 #3d2412}`;
  document.head.appendChild(css);
  const box = document.createElement('div'), strip = document.createElement('div');
  box.id = 'party'; strip.id = 'pstrip'; document.body.append(box, strip);
  const $$ = id => box.querySelector('#' + id);
  const mode = m => { box.className = m + (m === 'full' && sea() ? ' sea' : ''); document.body.classList.toggle('inparty', !!st && st.phase !== 'lobby' && st.phase !== 'over') };
  const sea = () => cfg.game === 'spree', word = g => g === 'spree' ? 'party' : 'lobby';
  const has = g => g === cfg.game || (cfg.modes || []).includes(g);
  const secs = t => Math.max(0, Math.ceil((t - Date.now()) / 1000));
  setInterval(() => { const a = document.querySelectorAll('[data-left]'); a.forEach(e => e.textContent = secs(e.dataset.left === 'auto' ? autoEnds : ends)) }, 250);

  // ---- the list of open rooms ----
  const url = (c, g) => new URL(GAMES[g || cfg.game][1] + '?lobby=' + c, location.href).href;
  function spreeMenu(list) {
    const why = note; note = ''; clearInterval(poll);
    box.innerHTML = list ? `<div class="pb"><h2>OPEN PARTIES</h2><ul id="pl"><li><small>Looking for parties…</small></li></ul></div><button id="pb" class="alt">back</button>`
      : `<div class="pb"><h2>FISHING SPREE</h2><p>Take turns answering one question. No repeats! Run out of time and the hook gets you.<small>3 lives each · 2 to 8 players · last octopus swimming wins</small></p>
      <p class="in"><input id="pn" maxlength="14" aria-label="Your nickname" placeholder="your nickname" autocomplete="off" value="${esc(get('dc-nick', ''))}"></p><small>Everyone can see this, so skip your real name.</small></div>
      <div class="pb"><button id="pm">CREATE PUBLIC PARTY</button><button id="pv">CREATE PRIVATE PARTY</button><button id="po">JOIN PUBLIC PARTY</button>
      <p class="in"><input id="pc" maxlength="4" size="6" aria-label="Party code" placeholder="party code" autocapitalize="characters" autocomplete="off"><button id="pj">JOIN</button></p>
      <p id="pmsg" role="status">${esc(why)}</p></div><button id="pb" class="alt">back</button>`;
    if (list) { $$('pb').onclick = () => spreeMenu(); refresh(); poll = setInterval(() => { if (!document.hidden) refresh() }, 5000); return }
    $$('pm').onclick = () => make(true); $$('pv').onclick = () => make(false);
    $$('po').onclick = () => { saveNick(); spreeMenu(true) };
    codeBox(); $$('pb').onclick = () => { saveNick(true); close() };
  }
  function codeBox() {
    const byCode = () => { const c = $$('pc').value.toUpperCase().replace(/[^A-Z]/g, ''); c.length === 4 ? join(c) : $$('pmsg').textContent = `${sea() ? 'Party' : 'Lobby'} codes are 4 letters.` };
    $$('pj').onclick = byCode; $$('pc').onkeydown = e => { if (e.key === 'Enter') byCode() };
  }
  function menu() {
    if (cfg.modes) cfg.game = cfg.modes[0];
    st = null; code = ''; shown = 'menu'; mode('full');
    if (sea()) return spreeMenu();
    box.innerHTML = `<div class="pb">${face('wow', 'Who wants to dive together?')}<h2>LOBBIES</h2>
      <p><small>${GAMES[cfg.game][0]}: ${GAMES[cfg.game][2]}. Up to 8 players.</small></p>
      <p><input id="pn" maxlength="14" aria-label="Your nickname" placeholder="nickname" autocomplete="off" value="${esc(get('dc-nick', ''))}"></p>
      <p><small>Other players see your nickname, so don't use your real name.</small></p>
      <button id="pq">QUICK PLAY</button><button id="pm" class="alt">NEW PUBLIC LOBBY</button><button id="pv" class="alt">NEW PRIVATE LOBBY</button>
      <p><input id="pc" maxlength="4" size="6" aria-label="Lobby code" placeholder="CODE" autocapitalize="characters" autocomplete="off"><button id="pj" class="alt">JOIN</button></p>
      <p id="pmsg" role="status" style="color:#ffc857">${esc(note)}</p></div>
      <div class="pb"><h2>OPEN NOW</h2><ul id="pl"><li><small>Looking for lobbies…</small></li></ul></div><button id="pb" class="alt">BACK</button>`;
    note = '';
    $$('pq').onclick = async () => {
      const r = (await fetchRooms() || []).filter(x => x.game === cfg.game && x.n < x.max).sort((a, b) => (a.phase !== 'lobby') - (b.phase !== 'lobby') || b.n - a.n)[0];
      r ? join(r.code) : make(true);
    };
    $$('pm').onclick = () => make(true); $$('pv').onclick = () => make(false);
    codeBox();
    $$('pb').onclick = close;
    refresh(); clearInterval(poll); poll = setInterval(() => { if (!document.hidden) refresh() }, 5000);
  }
  const fetchRooms = () => fetch(API + '/lobbies').then(r => r.ok ? r.json() : null).catch(() => null);
  async function refresh() {
    const r = await fetchRooms(), ul = $$('pl'); if (!ul) return;
    if (!r) { ul.innerHTML = `<li><small>Could not reach the ${word(cfg.game)} server. Trying again…</small></li>`; return }
    ul.innerHTML = r.filter(x => sea() ? x.game === 'spree' : GAMES[x.game] && x.game !== 'dive').sort((a, b) => has(b.game) - has(a.game)).map(x => `<li><span>${sea() ? esc(x.host) + "'s party" : esc(GAMES[x.game][0])} <small>${sea() ? '' : esc(x.host) + "'s " + word(x.game) + ' · '}${x.n}/${x.max} · ${x.phase === 'lobby' ? 'waiting' : 'playing'}</small></span><button class="alt" data-c="${esc(x.code)}" data-g="${x.game}" ${x.n >= x.max ? 'disabled' : ''}>${x.n >= x.max ? 'FULL' : 'JOIN'}</button></li>`).join('') || `<li><small>${sea() ? 'No open parties right now. Create one and others can join you!' : 'No open lobbies yet. Start one!'}</small></li>`;
    ul.querySelectorAll('button').forEach(b => b.onclick = () => has(b.dataset.g) ? join(b.dataset.c) : (saveNick(), location.href = url(b.dataset.c, b.dataset.g)));
  }
  const saveNick = keep => { const i = $$('pn'), v = i && i.value.trim().slice(0, 14); if (i && (v || !keep)) put('dc-nick', v || 'Diver') };
  const make = pub => { wantPub = pub; join(newCode(), true) };
  function close() { clearInterval(poll); st = null; shown = ''; mode(''); box.innerHTML = ''; history.replaceState(null, '', location.pathname); cfg.home() }

  // ---- connection ----
  function join(c, create) {
    saveNick(); clearInterval(poll); code = c; leaving = false; tries = 0; lastPhase = ''; shown = 'wait'; mode('full');
    box.innerHTML = `<div class="pb"><h2>Connecting…</h2></div>`;
    connect(create);
  }
  function connect(create) {
    const w = ws = new WebSocket(API.replace(/^http/, 'ws') + '/party/' + code);
    w.onopen = () => w.send(JSON.stringify({ t: 'join', id: pid, code, name: get('dc-nick', 'Diver'), game: cfg.game, create: !!create, pub: wantPub }));
    w.onmessage = e => {
      if (w !== ws) return; let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'no') { leaving = true; if (m.why === 'taken') return make(wantPub); return back({ full: `That ${word(cfg.game)} is full.`, none: `That ${word(cfg.game)} has closed.` }[m.why] || 'Could not join.') }
      if (m.t === 'dup') { cfg.dup && cfg.dup(); return }
      if (m.t !== 'state') return;
      if (m.game !== cfg.game && has(m.game)) cfg.game = m.game;
      if (m.game !== cfg.game) { leaving = true; w.close(); location.href = url(code, m.game); return }
      tries = 0; st = m; ends = Date.now() + m.left; autoEnds = m.auto ? Date.now() + m.auto : 0; render();
    };
    w.onclose = () => {
      if (w !== ws || leaving) return;
      if (tries++ < 5) { const alone = st && st.phase === 'lobby' && st.players.filter(p => p.online).length <= 1; return void setTimeout(() => { if (w === ws && !leaving) connect(create && !st || alone) }, 1200 * tries) }
      back(st ? 'Connection lost.' : `Could not reach the ${word(cfg.game)} server.`);
    };
  }
  const send = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
  function drop() { leaving = true; const w = ws; ws = null; try { w && w.close() } catch {} }
  function back(why) { const playing = st && (st.phase === 'play' || st.game === 'spree'); drop(); if (playing) cfg.stop([], -1); note = why; menu() }
  function leave() { back('') }

  // ---- screens ----
  const ranked = () => st.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const unit = () => cfg.game === 'wordle' ? ' pts' : ' m';
  const rows = reveal => ranked().map((p, k) => `<li class="${p.i === st.you ? 'me' : ''} ${p.online ? '' : 'off'}"><span>${MEDAL[k] || k + 1 + '.'} ${esc(p.name)}${p.i === st.you ? ' (you)' : ''}${p.online ? '' : ' (left)'}${reveal ? `<small>${p.res && p.res.label ? esc(p.res.label) : 'no answer'}</small>` : ''}</span><b>${reveal ? `<small>+${p.res ? p.res.pts : 0}</small>` : ''}${p.score}${unit()}</b></li>`).join('');
  function render() {
    const s = st, isHost = s.host === s.you, was = lastPhase; lastPhase = s.phase;
    const key = s.phase + s.round + ':' + s.seed;
    if (s.phase === 'lobby') {
      shown = key; mode('full'); history.replaceState(null, '', '?lobby=' + s.code);
      const n = s.players.length;
      box.innerHTML = `<div class="pb"><small>${s.pub ? 'PUBLIC' : 'PRIVATE'} ${word(s.game).toUpperCase()} · ${esc(GAMES[s.game][0])}</small><p class="code">${esc(s.code)}</p>
        ${(line => sea() ? `<p>${line}</p>` : face(n > 1 ? 'happy' : 'think', line))(n > 1 ? 'The crew is ready!' : s.pub ? 'Anyone can join. Waiting for divers…' : 'Send your friends the code!')}
        <ul>${s.players.map((p, i) => `<li class="${i === s.you ? 'me' : ''}"><span>${esc(p.name)}${i === s.you ? ' (you)' : ''}</span><b>${i === s.host ? 'HOST' : ''}</b></li>`).join('')}</ul>
        <p><small>${n}/8 players${autoEnds ? ` · starts in <span data-left="auto">${secs(autoEnds)}</span>s` : n < 2 ? ' · needs 2 to start' : isHost ? '' : ' · waiting for the host'}</small></p>
        ${isHost ? `<button id="ps" ${n < 2 ? 'disabled' : ''}>START</button>` : ''}<button id="pk" class="alt">COPY LINK</button><button id="px" class="alt">LEAVE</button></div>`;
      if ($$('ps')) $$('ps').onclick = () => send({ t: 'start' });
      $$('pk').onclick = () => navigator.clipboard.writeText(url(s.code)).then(() => $$('pk').textContent = 'COPIED!', () => $$('pk').textContent = s.code);
      $$('px').onclick = leave; return;
    }
    if (s.game === 'spree') {   // plays out entirely in the fishing scene, ending included
      mode(''); box.innerHTML = ''; shown = key;
      cfg.turn({ ...s, end: ends }, { answer: name => send({ t: 'ans', name }), wait: () => send({ t: 'wait' }), resume: () => send({ t: 'go' }), again: isHost ? () => send({ t: 'again' }) : null, leave });
      return;
    }
    if (s.phase === 'play') {
      mode('');
      const mine = s.players[s.you], here = s.players.filter(p => p.online);
      strip.innerHTML = `<span>ROUND <b>${s.round}/${s.rounds}</b> · <b><span data-left="end">${secs(ends)}</span>s</b> · ${here.filter(p => p.done).length}/${here.length} in</span><span><b>${mine ? mine.score : 0}</b>${unit()} <button type="button">leave</button></span>`;
      strip.querySelector('button').onclick = () => { if (confirm('Leave this game?')) leave() };
      if (shown !== key) {
        shown = key; box.innerHTML = ''; let sent = !!(mine && mine.done);
        if (sent) return;
        cfg.play({ seed: s.seed, round: s.round - 1, rounds: s.rounds, left: s.left, submit(pts, label, at) { if (sent) return; sent = true; send({ t: 'res', r: s.round, pts, label, at }) } });
      }
      return;
    }
    if (s.phase === 'reveal') {
      mode('dock');
      strip.innerHTML = `<span>ROUND <b>${s.round}/${s.rounds}</b> · results</span><span><b>${s.players[s.you] ? s.players[s.you].score : 0}</b>${unit()} <button type="button">leave</button></span>`;
      strip.querySelector('button').onclick = () => { if (confirm('Leave this game?')) leave() };
      if (shown !== key) { shown = key; if (was !== 'reveal') cfg.stop(s.players, s.you) }
      box.innerHTML = `<div class="pb"><small>${s.round < s.rounds ? 'NEXT ROUND' : 'FINAL SCORES'} IN <span data-left="end">${secs(ends)}</span>s</small><ul>${rows(true)}</ul></div>`;
      return;
    }
    shown = key; mode('full');
    const top = ranked()[0], won = top && top.i === s.you;
    box.innerHTML = `<div class="pb">${face(won ? 'star' : 'happy', won ? 'You win! Deepest diver of all!' : esc(top ? top.name : '') + ' takes it. Rematch?')}<h2>${won ? 'YOU WIN!' : 'GAME OVER'}</h2><ul>${rows()}</ul>
      ${isHost ? '<button id="pa">PLAY AGAIN</button>' : '<p><small>The host can start another game.</small></p>'}<button id="px" class="alt">LEAVE</button></div>`;
    if ($$('pa')) $$('pa').onclick = () => send({ t: 'again' });
    $$('px').onclick = leave;
  }

  return {
    setup(c) { cfg = c; const q = (new URLSearchParams(location.search).get('lobby') || '').toUpperCase(); if (/^[A-Z]{4}$/.test(q)) { menu(); if (get('dc-nick', '')) join(q); else { $$('pc').value = q; $$('pmsg').textContent = 'Pick a nickname, then press JOIN.'; $$('pn').focus() } } },
    open: menu,
    get active() { return box.className.startsWith('full') },
    get playing() { return !!st && (st.phase === 'play' || st.phase === 'reveal') },
    // the same "random" numbers for everyone in the room
    rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } },
    draw(list, seed, n) { const r = this.rng(seed), a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]] } return a.slice(0, n) },
  };
})();
