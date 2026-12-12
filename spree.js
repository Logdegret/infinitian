// The fishing scene, used by Fishing Spree lobbies (up to 8 players) and by 1v1 duels.
// Everything happens in the ocean itself: the question hangs on a sign, you type in your octopus's speech bubble,
// and the depth of the hook is the timer. Uses helpers from index.html.
//   Spree.turn(state, {answer, again, leave}) - call whenever the game changes. `again` is left out if you can't restart.
const Spree = (() => {
  const TURN = 12000, CATCH = 2200;
  // you are always the red octopus; everyone else gets a color by seat
  const INKS = ['#b06cff', '#ff9f43', '#4db8ff', '#7ee081', '#ff7ac3', '#ffd84d', '#5fe0d0', '#c9a27a'];
  const HOOK = ['.....ww.', '....w..w', '.....ww.', '.....ww.', '.....ww.', 'w....ww.', 'ww...ww.', 'www..ww.', 'ww..www.', '.wwwww..', '..www...'];
  const BOAT = ['.......f..........', '......fff.........', '.......s..........', '......jjj.........', '......jjjj........', 'bbbbbbbbbbbbbbbbbb', '.BBBBBBBBBBBBBBBB.', '..bbbbbbbbbbbbbb..'];
  const WEED = [['g..', '.g.', 'g..', '.g.', 'g..', '.g.'], ['.g.', 'g..', '.g.', 'g..', '.g.', 'g..']];
  const GOTCHA = ['Got one!', 'Dinner!', 'Gotcha!', 'A big one!'];
  let s = null, act = {}, seen = -1, lastSeed = null, mineBefore = false, raf = 0, sec = 0, actors = [], bits = [], boat = null, shout = { t: -9e9 }, catchNow = null, before = 0, tall = 0;
  const el = id => document.getElementById(id), me = () => s && s.players[s.you];
  // only show other players' answers that are on our own list, so nobody can use answers as a chat
  const known = name => { const r = match(duelCat(s.seed), name); return r && !r.hint ? r.name : (judged[duelCat(s.seed) + '|' + name.toLowerCase()] || {}).name || null };

  const css = document.createElement('style');
  css.textContent = `
body:has(#spree) #pstrip{display:none!important}
#spree{position:fixed;left:0;right:0;top:0;height:100%;z-index:4;overflow:hidden;text-align:center}
#spree canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none}
#spree .sign{position:absolute;z-index:3;left:50%;top:20px;width:max-content;max-width:min(520px,100vw - 130px);padding:8px 22px 10px;transform:translateX(-50%) rotate(-1deg);color:#ffe9c4;
  background:repeating-linear-gradient(#8a5630 0 17px,#6d4223 17px 20px);border:4px solid #3d2412;box-shadow:inset 0 4px 0 #a5703f,0 6px 0 #0005}
#spree .sign:before,#spree .sign:after{content:'';position:absolute;bottom:100%;height:120px;border-left:4px dotted #e2c08d}#spree .sign:before{left:16px}#spree .sign:after{right:16px}
#spree .sign h2{margin:0;font-size:clamp(1.25rem,5vw,1.9rem);line-height:1.1;text-shadow:2px 2px 0 #3d2412}
#spree .plank{font-size:1rem;padding:6px 14px;margin:8px 4px 0;background:#c98d4e;border:3px solid #3d2412;color:#2a1608;box-shadow:none}
#spree .bail{position:absolute;z-index:3;left:58px;top:8px;height:38px;padding:0 6px;font-size:.95rem;font-weight:400;background:none;border:0;box-shadow:none;color:#fff;text-shadow:1px 1px 0 #000;text-decoration:underline}
#spree .tag,#spree .talk,#spree .secs{position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap}
#spree .tag{font-size:.8rem;line-height:1.1;text-shadow:1px 1px 0 #000,-1px 0 0 #000}#spree .tag span{display:block;overflow:hidden;text-overflow:ellipsis}#spree .tag b{color:#ff8f8f}#spree .tag.off{opacity:.5}
#spree .talk,#spree .mine{z-index:2;background:#eafff8;color:#06171c;box-shadow:4px 4px 0 #0005}
#spree .talk{padding:5px 11px;font-size:1rem;font-weight:700}#spree .talk[hidden]{display:none}
#spree .talk:after{content:'';position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-top-color:#eafff8;border-bottom:0}
#spree .mine{position:absolute;left:0;top:0;width:min(330px,100vw - 108px);padding:6px 10px;text-align:left;transition:opacity .15s}
#spree .mine:before{content:'';position:absolute;right:100%;top:18px;border:8px solid transparent;border-right-color:#eafff8;border-left:0}
#spree .mine.rest{opacity:0;pointer-events:none}
#spree .mine div{display:flex;align-items:center}
#spree .mine input{flex:1;min-width:0;width:100%;background:none;border:0;border-bottom:3px dashed #4a8f88;color:#06171c;padding:5px 2px;font-size:1.2rem}
#spree .mine input::placeholder{color:#55807c}
#spree .mine button{flex:none;background:none;border:0;box-shadow:none;color:#b3402f;font-size:1.5rem;padding:2px 4px 2px 10px}
#spree .mine small{color:#b3402f;min-height:1.2em}
#spree .secs{font-size:1.05rem;font-weight:700;text-shadow:2px 2px 0 #000}#spree .secs.low{color:#ff8f8f;font-size:1.4rem}
#spree .sand{position:absolute;left:0;right:0;bottom:0;height:40px;padding:3px 12px;overflow-y:auto;font-size:.85rem;line-height:1.2;color:#3f3115}
#spree .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:700px){#spree .sign{top:54px;max-width:calc(100vw - 28px);padding:6px 14px 8px}#spree .sand{height:36px;font-size:.75rem}}`;
  document.head.appendChild(css);

  function build() {
    clearInterval(timer); live = false; clearFx(); meter(false);
    actors = []; bits = []; seen = -1; lastSeed = null; mineBefore = false; boat = null; catchNow = null; tall = 0; shout = { t: -9e9 };
    app.innerHTML = `<div id="spree"><canvas aria-hidden="true"></canvas>
    <div class="sign"><h2 id="spc"></h2><div id="spx"></div></div><button class="bail" id="spl">leave</button>
    <div class="talk" id="spf" hidden></div><div class="secs" id="sps" aria-hidden="true"></div>
    <div class="mine rest" id="spm"><div><input id="a" aria-label="Your answer" placeholder="type an answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><button id="sub" aria-label="Send answer">➜</button></div><small id="msg" aria-live="polite"></small></div>
    <div class="sand" id="spused"></div><div class="sr" id="spe" aria-live="polite"></div></div>`;
    const box = el('a');
    el('sub').onclick = () => { go(); box.focus() };
    // the box keeps its focus between turns so phone keyboards stay open, but ignores typing
    box.addEventListener('beforeinput', e => { if (!myTurn()) e.preventDefault() });
    box.onkeydown = e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); go() } };
    el('spl').onclick = () => { if (s.phase === 'over' || confirm('Leave this game?')) act.leave() };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  const myTurn = () => !!s && s.phase === 'play' && s.turn === s.you && me().lives > 0;
  function say(m) { const e = el('msg'); if (e) e.textContent = m }
  let pend = false;
  async function go() {
    audio();
    const box = el('a'), text = box.value, cat = duelCat(s.seed), seed = s.seed;
    if (!text.trim() || !myTurn() || pend) return;
    const r = match(cat, text);
    if (r && !r.hint) { say(''); box.value = ''; return act.answer(r.name) }
    if (!r) {
      say('Not on our list… asking the judge. Clock stopped!'); pend = true; if (act.wait) act.wait();
      const j = await judge(cat, text); pend = false;
      if (!s || s.seed !== seed || !myTurn()) return;
      if (j) { say(''); box.value = ''; return act.answer(j.name) }
      if (act.resume) act.resume();
    }
    say(r ? 'So close! Check your spelling.' : judgeBusy ? 'The judge is busy right now. Try another!' : 'The judge says no. Try another!');
    SFX.wrong(); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); box.select();
  }
  function dup() { say('Already used! Try another.'); SFX.wrong() }

  function turn(state, actions) {
    s = state; act = actions;
    if (!el('spree')) build();
    const now = performance.now(), last = s.last, sc = el('spree');
    while (actors.length < s.players.length) {
      const tag = document.createElement('div'), talk = document.createElement('div');
      tag.className = 'tag'; talk.className = 'talk'; talk.hidden = true; sc.append(tag, talk);
      actors.push({ tag, talk, kind: '', t0: 0, word: '', wt: -9e9, gone: false });
    }
    actors.forEach((a, i) => { const p = s.players[i]; if (!p) { a.tag.remove(); a.talk.remove() } }); actors.length = s.players.length;
    if (last && last.n !== seen) {
      const a = actors[last.by];
      if (a && (seen !== -1 || last.n === 1)) {
        a.t0 = now;
        if (last.lost) {
          a.kind = 'caught'; a.y0 = a.y; catchNow = last.by; shout = { t: now + 900, text: pick(GOTCHA) };
          if (last.by === s.you) { SFX.wrong(); if (!still) { sc.classList.add('quake'); setTimeout(() => sc.classList.remove('quake'), 500) } } else SFX.splash();
        } else {
          a.kind = 'dodge'; a.ink = 0; a.word = known(last.name) || '!'; a.wt = now; before = Math.max(.1, before); catchNow = null; a.snap = now; SFX.score(last.by === s.you ? 70 : 30);
        }
      }
      seen = last.n;
    }
    if (!last) seen = 0;
    s.players.forEach((p, i) => {
      const a = actors[i];
      if (p.lives > 0) a.gone = false; else if (a.kind !== 'caught') a.gone = true;
      a.tag.className = 'tag' + (p.online && p.lives > 0 ? '' : ' off');
      a.tag.innerHTML = `<span>${i === s.you ? 'you' : esc(p.name)}</span><b>${p.lives > 0 ? '♥'.repeat(p.lives) : 'caught'}</b>`;
    });
    const over = s.phase === 'over', win = over && s.players[s.winner], box = el('a');
    if (s.seed !== lastSeed) { lastSeed = s.seed; say('') }
    el('spc').textContent = over ? (s.winner === s.you ? 'You got away!' : (win ? win.name : 'Nobody') + ' got away!') : ask2(duelCat(s.seed));
    el('spx').innerHTML = over ? (act.again ? '<button class="plank" id="spa">PLAY AGAIN</button>' : '<small style="color:#ffe9c4">The host can start another game.</small>') : '';
    if (el('spa')) el('spa').onclick = () => { SFX.click(); act.again() };
    const mine = myTurn();
    el('spm').classList.toggle('rest', !mine); el('sub').disabled = !mine;
    if (mine && !mineBefore) { say(''); box.value = ''; box.focus() }
    if (!mine && mineBefore) box.value = '';
    mineBefore = mine;
    const used = (s.used || []).map(known).filter(Boolean);
    el('spused').textContent = over ? '' : used.length ? 'already said: ' + used.join(', ') : '';
    const who = last && s.players[last.by];
    el('spe').textContent = [who ? who.name + (last.lost ? ' got hooked. ' : ' escaped. ') : '', mine ? 'Your turn.' : ''].join('');
  }

  // ---- the scene ----
  function frame(now) {
    const sc = el('spree'); if (!sc || !s) return;
    raf = requestAnimationFrame(frame);
    const vv = window.visualViewport, w = innerWidth, h = Math.round(vv ? Math.min(innerHeight, vv.height) : innerHeight);
    sc.style.height = h + 'px'; sc.style.top = (vv ? vv.offsetTop : 0) + 'px';
    if (tall !== h + ':' + innerHeight) { tall = h + ':' + innerHeight; go2(Math.max(0, (.36 - .34 * h / innerHeight) / 5), 500) }   // keep the waterline in view above a phone keyboard
    const n = s.players.length, P = w < 480 ? (n > 5 ? 2 : 3) : 4, W = Math.ceil(w / P), H = Math.ceil(h / P), t = still ? 0 : now;
    const c = sc.firstElementChild; if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
    const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
    const R = (x, y, a, b, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, a, b) };
    const paint = (rows, x, y, pal) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (pal[row[i]]) R((x | 0) + i, (y | 0) + j, 1, 1, pal[row[i]]) });
    const put = (e, x, y) => { e.style.transform = `translate(calc(${Math.round(x)}px - 50%),${Math.round(y)}px)` };
    const surf = innerHeight * (.36 - cam * 5) / P, sandTop = H - Math.ceil((w <= 700 ? 36 : 40) / P) - 1;
    // seabed
    for (let x = 0; x < W; x++) { const y = sandTop - Math.round(2 + Math.sin(x / 17) * 1.5 + Math.sin(x / 7)); R(x, y, 1, H - y, '#c9ab6b'); R(x, y, 1, 1, '#e6cd92') }
    for (let x = 7, k = 0; x < W; x += 31, k++) { paint(WEED[(t / 600 + k | 0) % 2], x, sandTop - 8, { g: '#3f9a6b' }); if (k % 3 === 1) { R(x + 9, sandTop - 5, 8, 4, '#56636b'); R(x + 11, sandTop - 7, 5, 2, '#6d7c85') } }

    const home = i => ({ x: W * (i + .5) / n - 7, y: sandTop - Math.ceil(42 / P) - 15 });
    // the player whose turn it is swims up to the middle; "stage" is where the hook is headed
    const stage = { x: w < 700 ? 12 / P + 2 : W / 2 - 190 / P, y: surf + (home(0).y - surf) * .5 };
    const playing = s.phase === 'play', left = s.held ? s.held : Math.max(0, s.end - Date.now()), drop = playing ? Math.min(1, Math.max(0, 1 - left / TURN)) : 0;
    const dt = Math.min(60, now - (frame.p || now)); frame.p = now;
    const ease = still ? 1 : 1 - Math.exp(-dt / 170);
    let held = null;
    actors.forEach((a, i) => {
      const p = s.players[i], on = playing && s.turn === i && catchNow === null, winner = s.phase === 'over' && s.winner === i, hm = home(i);
      const k = now - a.t0; let mood = on ? (drop > .6 ? 'nervous' : 'think') : winner ? 'star' : 'idle', tx = hm.x, ty = hm.y;
      if (on || winner) { tx = on ? stage.x : W / 2 - 7; ty = stage.y }
      if (a.x === undefined) { a.x = hm.x; a.y = hm.y }
      a.hide = false;
      if (a.kind === 'caught') {
        const up = Math.min(1, k / 1300);
        if (k > CATCH) { a.kind = ''; a.gone = p.lives <= 0; if (catchNow === i) catchNow = null }
        else if (k < 1300) { a.x += (stage.x - a.x) * ease; a.y = (a.y0 ?? stage.y) + (surf - 10 - (a.y0 ?? stage.y)) * up * up; mood = k < 500 ? 'wow' : 'sad'; held = i }
        else if (p.lives <= 0) a.hide = true;                 // landed in the boat for good
        else { mood = 'wow'; if (a.kind && !a.fell) { a.fell = true; splash(a.x + 7, surf) } }
        if (k < 1300) a.fell = false;
      }
      if (a.kind === 'dodge') {
        mood = 'happy'; if (k > 900) a.kind = '';
        else if (!still && a.ink < 12 && k < 400) { a.ink++; bits.push({ x: a.x + 7 + rnd(-5, 5), y: a.y + 8 + rnd(-5, 5), vx: rnd(-.15, .15), vy: rnd(-.15, .15), r: rnd(3, 7), life: 1, col: '#17122b' }) }
      }
      if (held !== i) { a.x += (tx - a.x) * ease; a.y += (ty - a.y) * ease }
      if (a.gone && a.kind !== 'caught') a.hide = true;
      const wr = on && !still ? Math.sin(t / (drop > .6 ? 90 : 300)) * (1 + drop * 3) : Math.sin(t / 900 + i * 2), yy = a.y + Math.sin(t / 600 + i) * 1.5;
      a.dx = a.x + wr;
      if (!a.hide) {
        const col = i === s.you ? '' : INKS[i % INKS.length], pal = col ? { ...OPAL, o: col, l: '#ffffff99', m: '#17122b', c: col } : OPAL;
        paint(faceOf(mood), a.dx, yy, pal); paint(ARMS[still ? 0 : ((t + i * 90) / 260 | 0) % 2], a.dx, (yy | 0) + 10, pal);
      }
      a.tag.style.maxWidth = Math.max(40, w / n - 2) + 'px';
      put(a.tag, (a.hide ? hm.x + 7 : a.x + 7) * P, (a.hide ? hm.y + 15 : yy + 15) * P);
      // speech bubble: what they just answered, or dots while they think
      const talk = now - a.wt < 2200 ? a.word : on && i !== s.you ? '.'.repeat(1 + (now / 400 | 0) % 3) : winner ? 'Ha!' : '';
      a.talk.hidden = !talk || a.hide; if (talk) { if (a.talk.textContent !== talk) a.talk.textContent = talk; put(a.talk, Math.max(50, Math.min(w - 50, (a.x + 7) * P)), yy * P - 44) }
    });
    for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += b.g || 0; b.life -= .015; if (b.life > 0) { g.globalAlpha = Math.min(1, b.life); R(b.x - b.r / 2, b.y - b.r / 2, Math.ceil(b.r), Math.ceil(b.r), b.col) } } g.globalAlpha = 1;
    bits = bits.filter(b => b.life > 0).slice(-90);

    // hook: its depth is the time left
    const reach = stage.y - surf - 2, snapT = Math.max(...actors.map(a => a.snap || -9e9)), snapK = (now - snapT) / 450;
    let hx = stage.x + 7 + Math.sin(t / 700) * 1.5, hy = surf + 2;
    if (held !== null) { hx = actors[held].x + 7; hy = actors[held].y - 7 }
    else if (snapK < 1) hy = surf + 2 + reach * before * (1 - snapK);
    else if (playing && catchNow === null) { hy = surf + 2 + (reach - 11) * drop; before = drop }
    const want = hx - 26 < 2 ? hx + 8 : hx - 26, flip = want > hx;   // the boat turns around if there's no room on the left
    boat = boat === null || still ? want : boat + (want - boat) * ease;
    const by = surf - 7 + Math.round(Math.sin(t / 500)), rx = flip ? boat : boat + 24, ry = by - 6;
    for (let i = 0; i < 12; i++) R(flip ? boat + 10 - i * .85 : boat + 12 + i, by + 3 - i * .75, 2, 1, '#5b3d22');
    for (let y = ry; y < hy; y++) { const k = Math.min(1, (y - ry) / Math.max(5, surf - ry)); R(rx + (hx - rx) * k, y, 1, 1, '#f4fffb') }
    paint(HOOK, hx - 6, hy, { w: playing && drop > .7 ? '#ff5e7a' : '#e8f1f4' });
    paint(BOAT, boat, by, { b: '#5b3520', B: '#a5693c', f: '#ffc857', j: '#3d6fb5', s: '#f0c49a' });
    const fb = el('spf'), yell = now > shout.t && now < shout.t + 2000; fb.hidden = !yell;
    if (yell) { fb.textContent = shout.text; put(fb, Math.max(60, Math.min(w - 60, (boat + 8) * P)), by * P - 46) }
    const sx = el('sps'); sx.hidden = !playing || catchNow !== null || left > TURN; sx.style.display = sx.hidden ? 'none' : '';
    if (!sx.hidden) { const v = Math.ceil(left / 1000); sx.textContent = v; sx.classList.toggle('low', v <= 4); put(sx, (hx + 8) * P, (hy + 3) * P); if (s.turn === s.you && v !== sec && v > 0 && v <= 3) SFX.tick(); sec = v }
    // your bubble sits beside your octopus
    const mineA = actors[s.you]; if (mineA) { const m = el('spm'); m.style.transform = `translate(${Math.round(Math.min(w - m.offsetWidth - 8, (mineA.x + 17) * P))}px,${Math.round((mineA.y + 1) * P)}px)` }
  }
  function splash(x, y) { SFX.splash(); if (!still) for (let i = 0; i < 14; i++) bits.push({ x: x + rnd(-6, 6), y, vx: rnd(-.6, .6), vy: rnd(-1.4, -.4), g: .07, r: 2, life: .9, col: '#bff5e6' }) }
  function stop() { cancelAnimationFrame(raf); s = null; const e = el('spree'); if (e) e.remove() }
  return { turn, dup, stop };
})();
