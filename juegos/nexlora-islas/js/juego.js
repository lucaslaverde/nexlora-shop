/* Nexlora Islas · lógica del juego. Sin dependencias, sin red, todo queda en este dispositivo. */
(function () {
  'use strict';
  const CFG = window.NX_CONFIG || {}; const G = window.NXGen; const LEVELS = window.NX_LEVELS;
  const $ = s => document.querySelector(s); const $$ = s => Array.from(document.querySelectorAll(s));
  const SVGNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const FREE_WORLDS = 2;

  // ---------- Textos ----------
  const T = {
    es: {
      tagline: 'Une todas las islas con puentes', play: 'Jugar', daily: 'Reto del día', howto: 'Cómo se juega', settings: 'Ajustes', worlds: 'Archipiélagos',
      undo: 'Deshacer', reset: 'Reiniciar', hint: 'pistas', win: '¡Archipiélago unido!', toMap: 'Niveles', next: 'Siguiente', ok: 'Entendido',
      r1: 'Cada isla muestra cuántos puentes salen de ella.', r2: 'Los puentes van en línea recta, en horizontal o vertical, y nunca se cruzan.', r3: 'Entre dos islas puede haber 1 o 2 puentes.', r4: 'Al final, todas las islas tienen que quedar conectadas entre sí.',
      r5: 'Arrastra desde una isla hacia otra, o toca una isla y luego su vecina. Toca un puente para pasar de 1 a 2 y de 2 a ninguno.',
      sound: 'Sonido', vibe: 'Vibración', motion: 'Menos animaciones', lang: 'Idioma', wipe: 'Borrar progreso', cancel: 'Cancelar', yes: 'Sí, borrar',
      wipeQ: '¿Borrar todo tu progreso? No se puede deshacer.', wiped: 'Progreso borrado',
      privacyT: 'Privacidad', privacy: 'Nexlora Islas no pide cuentas, no usa cookies ni rastreadores y no envía datos a ningún servidor. Tu progreso y tus ajustes se guardan solo en este navegador, y puedes borrarlos aquí cuando quieras.',
      creditsT: 'Créditos', credits: 'Diseño, código, sonidos e ilustraciones: Nexlora. Todos los recursos son propios: el arte se dibuja con código, los sonidos se generan en el navegador y las letras son las del sistema.',
      fullT: 'Versión completa', fullMsg: 'Esta demo trae los 2 primeros archipiélagos. La versión completa suma 36 niveles más en 3 archipiélagos nuevos, por {p} un solo pago, sin anuncios.', fullSoon: 'La versión completa llega pronto con 36 niveles más.', later: 'Ahora no', buy: 'Conseguirla',
      locked: 'Termina 8 niveles del archipiélago anterior para abrir este.', lockedLvl: 'Termina el nivel anterior primero.',
      noHints: 'No te quedan pistas. Ganas una cada día y otra con cada reto diario.', hintUsed: 'Pista: ese puente va así', cross: 'Ese puente cruzaría otro', solvedAlready: 'Todo está en su sitio',
      lvl: 'Nivel {n}', dailyT: 'Reto del {d}', dailyDone: 'Hecho hoy · {t}', dailyNew: 'Nuevo hoy', streak: 'Racha: {n} días', gift: '+1 pista de regalo por volver hoy',
      winMsg: '{t} · {s}', noHintStar: 'sin pistas', hintsUsed: '{n} pista(s)', dailyWin: '+1 pista. Vuelve mañana por un reto nuevo.',
      coach1: 'Arrastra desde el 1 hasta la otra isla', coach2: 'Este 2 necesita dos puentes: toca el puente otra vez', coach3: 'Une todo para terminar', resetQ: '¿Quitar todos los puentes?',
      names: { coral: ['Bahía Coral', 'Aguas tranquilas para empezar'], bruma: ['Islas de Bruma', 'Más islas, más caminos'], volcan: ['Islas Volcán', 'Rutas largas y apretadas'], hielo: ['Mar de Hielo', 'Grandes y tramposas'], estelar: ['Atolón Estelar', 'Para maestros de puentes'] }
    },
    en: {
      tagline: 'Connect every island with bridges', play: 'Play', daily: 'Daily puzzle', howto: 'How to play', settings: 'Settings', worlds: 'Archipelagos',
      undo: 'Undo', reset: 'Reset', hint: 'hints', win: 'Archipelago connected!', toMap: 'Levels', next: 'Next', ok: 'Got it',
      r1: 'Each island shows how many bridges leave it.', r2: 'Bridges run in straight lines, horizontal or vertical, and never cross.', r3: 'Two islands can share 1 or 2 bridges.', r4: 'In the end, all islands must be connected together.',
      r5: 'Drag from one island to another, or tap an island and then its neighbour. Tap a bridge to go from 1 to 2 and from 2 to none.',
      sound: 'Sound', vibe: 'Vibration', motion: 'Reduce motion', lang: 'Language', wipe: 'Erase progress', cancel: 'Cancel', yes: 'Yes, erase',
      wipeQ: 'Erase all your progress? This cannot be undone.', wiped: 'Progress erased',
      privacyT: 'Privacy', privacy: 'Nexlora Islas asks for no account, uses no cookies or trackers and sends no data to any server. Your progress and settings stay in this browser only, and you can erase them here at any time.',
      creditsT: 'Credits', credits: 'Design, code, sounds and art: Nexlora. Every asset is original: the art is drawn with code, the sounds are generated in the browser and the fonts are the system ones.',
      fullT: 'Full version', fullMsg: 'This demo includes the first 2 archipelagos. The full version adds 36 more levels in 3 new archipelagos, for a single {p} payment, no ads.', fullSoon: 'The full version with 36 more levels is coming soon.', later: 'Not now', buy: 'Get it',
      locked: 'Finish 8 levels of the previous archipelago to open this one.', lockedLvl: 'Finish the previous level first.',
      noHints: 'No hints left. You earn one every day and one for each daily puzzle.', hintUsed: 'Hint: that bridge goes like this', cross: 'That bridge would cross another one', solvedAlready: 'Everything is in place',
      lvl: 'Level {n}', dailyT: 'Puzzle of {d}', dailyDone: 'Done today · {t}', dailyNew: 'New today', streak: 'Streak: {n} days', gift: '+1 free hint for coming back today',
      winMsg: '{t} · {s}', noHintStar: 'no hints', hintsUsed: '{n} hint(s)', dailyWin: '+1 hint. Come back tomorrow for a new puzzle.',
      coach1: 'Drag from the 1 to the other island', coach2: 'This 2 needs two bridges: tap the bridge again', coach3: 'Connect everything to finish', resetQ: 'Remove all bridges?',
      names: { coral: ['Coral Bay', 'Calm waters to start'], bruma: ['Mist Isles', 'More islands, more paths'], volcan: ['Volcano Isles', 'Long, tight routes'], hielo: ['Ice Sea', 'Big and tricky'], estelar: ['Star Atoll', 'For bridge masters'] }
    }
  };

  // ---------- Guardado local ----------
  const SKEY = 'nexlora-islas-v1';
  const blank = () => ({ v: 1, lang: (navigator.language || 'es').startsWith('es') ? 'es' : 'en', sound: true, vibe: true, motion: matchMedia('(prefers-reduced-motion: reduce)').matches, hints: 5, lastGift: '', done: {}, daily: {}, streak: 0, lastDaily: '', tutorial: false });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { S = blank(); }
  if (typeof S.done !== 'object' || !S.done) S.done = {}; if (typeof S.daily !== 'object' || !S.daily) S.daily = {};
  S.hints = Math.max(0, Math.min(99, Number(S.hints) || 0));
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { /* modo privado: se juega igual */ } };
  const t = (k, vars) => { let s = (T[S.lang] || T.es)[k] ?? T.es[k] ?? k; if (vars) for (const v in vars) s = s.replace('{' + v + '}', vars[v]); return s; };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  // Regalo diario: 1 pista por día que vuelves (máx. 9 guardadas)
  if (S.lastGift !== today()) { const first = !S.lastGift; S.lastGift = today(); if (!first && S.hints < 9) { S.hints++; setTimeout(() => toast(t('gift')), 900); } save(); }

  // ---------- Sonido (generado, sin archivos) ----------
  let AC = null;
  function tone(freq, dur, type, vol, when) {
    if (!S.sound) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = AC.currentTime + (when || 0); const o = AC.createOscillator(); const g = AC.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0); g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* sin audio */ }
  }
  const sfx = {
    place: c => tone(c === 2 ? 660 : 520, 0.12, 'triangle', 0.14),
    remove: () => tone(300, 0.1, 'sine', 0.1),
    full: () => { tone(784, 0.1, 'sine', 0.08); tone(1046, 0.14, 'sine', 0.07, 0.06); },
    bad: () => tone(150, 0.18, 'square', 0.05),
    win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, i * 0.09)),
    tap: () => tone(440, 0.05, 'sine', 0.05)
  };
  const buzz = ms => { if (S.vibe && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* */ } };

  // ---------- Pantallas ----------
  function show(id) { $$('.screen').forEach(s => { s.hidden = s.id !== 's-' + id; }); }
  function modal(id, on) { $('#m-' + id).hidden = !on; }
  $$('[data-close]').forEach(b => b.addEventListener('click', () => { b.closest('.modal').hidden = true; }));
  $$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m && m.id !== 'm-win') m.hidden = true; }));
  $$('[data-back]').forEach(b => b.addEventListener('click', () => { sfx.tap(); go(b.dataset.back); }));
  let toastTimer;
  function toast(msg) { const x = $('#toast'); x.textContent = msg; x.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => x.classList.remove('on'), 2200); }
  function applyTexts() {
    document.documentElement.lang = S.lang;
    $$('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
    document.body.classList.toggle('reduce', !!S.motion);
  }

  const isFull = () => CFG.edicion !== 'demo';
  const doneKey = (w, l) => LEVELS[w].id + '-' + l;
  const doneCount = w => LEVELS[w].levels.reduce((n, _, l) => n + (S.done[doneKey(w, l)] ? 1 : 0), 0);
  const starsIn = w => LEVELS[w].levels.reduce((n, _, l) => n + ((S.done[doneKey(w, l)] || {}).s || 0), 0);
  const worldOpen = w => w === 0 || doneCount(w - 1) >= 8;
  const levelOpen = (w, l) => worldOpen(w) && (l === 0 || !!S.done[doneKey(w, l - 1)]);

  function go(where) {
    if (where === 'home') { document.body.dataset.world = 'coral'; renderHome(); show('home'); }
    if (where === 'map') { document.body.dataset.world = 'coral'; renderMap(); show('map'); }
    if (where === 'world') { renderWorld(curWorld); show('world'); }
  }

  function renderHome() {
    const d = S.daily[today()];
    $('#daily-sub').textContent = d ? t('dailyDone', { t: fmt(d.time) }) : (S.streak > 1 ? t('streak', { n: S.streak }) : t('dailyNew'));
    $('#home-foot').textContent = 'v' + (CFG.version || '1.0') + (isFull() ? '' : ' · demo');
  }

  const WORLD_ART = '<svg viewBox="0 0 100 100"><circle cx="30" cy="60" r="16" fill="#fff"/><circle cx="72" cy="40" r="12" fill="#fff"/><path d="M44 58h16M44 64h16" stroke="#fff" stroke-width="4"/></svg>';
  function renderMap() {
    const box = $('#worlds'); box.textContent = '';
    let total = 0;
    LEVELS.forEach((W, w) => {
      const [name, sub] = t('names')[W.id]; const n = doneCount(w); total += starsIn(w);
      const premium = !isFull() && w >= FREE_WORLDS; const open = worldOpen(w) && !premium;
      const b = document.createElement('button'); b.className = 'world w-' + W.id + (open ? '' : ' locked');
      b.innerHTML = WORLD_ART + '<h3></h3><p></p><div class="bar2"><i></i></div><span class="meta"></span>' + (open ? '' : '<span class="lock">' + (premium ? '★' : '🔒') + '</span>');
      b.querySelector('h3').textContent = name; b.querySelector('p').textContent = sub;
      b.querySelector('.bar2 i').style.width = (n / 12 * 100) + '%'; b.querySelector('.meta').textContent = n + '/12';
      b.addEventListener('click', () => {
        sfx.tap();
        if (premium) return openFull();
        if (!worldOpen(w)) { buzz(30); return toast(t('locked')); }
        curWorld = w; go('world');
      });
      box.appendChild(b);
    });
    $('#stars-total').textContent = '★ ' + total + '/' + LEVELS.length * 36;
  }
  function openFull() {
    $('#full-msg').textContent = CFG.urlCompra ? t('fullMsg', { p: CFG.precio || '' }) : t('fullSoon');
    const a = $('#full-buy'); if (CFG.urlCompra && /^https:\/\//.test(CFG.urlCompra)) { a.href = CFG.urlCompra; a.hidden = false; } else a.hidden = true;
    modal('full', true);
  }

  // Ruta serpenteante de 12 islas
  const ROUTE = [[20, 90], [50, 86], [80, 80], [70, 66], [40, 63], [16, 54], [32, 41], [62, 40], [86, 31], [66, 18], [38, 14], [14, 8]];
  let curWorld = 0;
  function renderWorld(w) {
    const W = LEVELS[w]; document.body.dataset.world = W.id;
    $('#world-title').textContent = t('names')[W.id][0]; $('#world-stars').textContent = '★ ' + starsIn(w) + '/36';
    const box = $('#route'); box.querySelectorAll('.node').forEach(n => n.remove());
    const path = $('#route-path'); path.textContent = '';
    el('path', { d: 'M' + ROUTE.map(p => p.join(' ')).join(' L') }, path);
    let nextMarked = false;
    W.levels.forEach((L, l) => {
      const b = document.createElement('button'); const d = S.done[doneKey(w, l)]; const open = levelOpen(w, l);
      b.className = 'node' + (d ? ' done' : '') + (open ? '' : ' locked');
      if (open && !d && !nextMarked) { b.classList.add('next'); nextMarked = true; }
      b.style.left = ROUTE[l][0] + '%'; b.style.top = ROUTE[l][1] + '%';
      b.textContent = String(l + 1);
      if (d) { const s = document.createElement('small'); s.textContent = '★'.repeat(d.s) + '☆'.repeat(3 - d.s); b.appendChild(s); }
      b.setAttribute('aria-label', t('lvl', { n: l + 1 }));
      b.addEventListener('click', () => { sfx.tap(); if (!open) { buzz(30); return toast(t('lockedLvl')); } startLevel(w, l); });
      box.appendChild(b);
    });
  }

  // ---------- Partida ----------
  let P = null; // partida actual
  function puzzleFrom(L) { return { w: L.w, h: L.h, islands: L.i.map(([x, y, n]) => ({ x, y, n })), sol: L.s }; }

  function startLevel(w, l) {
    const L = LEVELS[w].levels[l]; document.body.dataset.world = LEVELS[w].id;
    begin(puzzleFrom(L), { kind: 'level', w, l, title: t('names')[LEVELS[w].id][0], sub: t('lvl', { n: l + 1 }) });
  }
  function startDaily() {
    const d = today(); const worlds = ['coral', 'bruma', 'volcan', 'hielo', 'estelar']; const dow = new Date().getDay();
    const size = [9, 7, 7, 8, 8, 9, 10][dow]; const isl = [16, 10, 11, 13, 14, 16, 19][dow];
    const p = G.makeUnique({ w: size, h: size, islands: isl, loops: 0.22, nodes: 150000 }, 'nexlora-islas/dia/' + d, 40);
    document.body.dataset.world = worlds[dow % 5];
    const sol = [...p.solution].map(([k, c]) => { const [a, b] = k.split('-').map(Number); return [a, b, c]; });
    const dt = new Date(); const label = dt.toLocaleDateString(S.lang === 'es' ? 'es-CO' : 'en-US', { day: 'numeric', month: 'long' });
    begin({ w: p.w, h: p.h, islands: p.islands, sol }, { kind: 'daily', date: d, title: t('daily'), sub: t('dailyT', { d: label }) });
  }

  function begin(pz, meta) {
    const edges = G.candidates(pz);
    const solMap = new Map(pz.sol.map(([a, b, c]) => [G.key(a, b), c]));
    P = { pz, meta, edges, val: new Array(edges.length).fill(0), hist: [], hints: 0, t0: performance.now(), elapsed: 0, done: false, sel: -1, solMap, tut: meta.kind === 'level' && meta.w === 0 && meta.l === 0 && !S.tutorial };
    P.byPair = new Map(edges.map((e, i) => [G.key(e.a, e.b), i]));
    $('#g-title').textContent = meta.title; $('#g-sub').textContent = meta.sub;
    show('game'); drawBoard(); updateHints(); tick(); coach();
  }

  function neighbourIn(i, dx, dy) {
    const s = P.pz.islands[i];
    for (let k = 0; k < P.edges.length; k++) {
      const e = P.edges[k]; if (e.a !== i && e.b !== i) continue; const o = e.a === i ? e.b : e.a; const O = P.pz.islands[o];
      if (dx && O.y === s.y && Math.sign(O.x - s.x) === dx) return k;
      if (dy && O.x === s.x && Math.sign(O.y - s.y) === dy) return k;
    }
    return -1;
  }
  function degree(i) { let d = 0; P.edges.forEach((e, k) => { if (e.a === i || e.b === i) d += P.val[k]; }); return d; }

  function cycle(k, viaHint) {
    if (P.done) return; const cur = P.val[k]; const nxt = cur === 2 ? 0 : cur + 1;
    if (cur === 0) { const blocker = P.edges[k].cross.find(x => P.val[x] > 0); if (blocker !== undefined) { sfx.bad(); buzz([20, 40, 20]); flashBridge(blocker); toast(t('cross')); return; } }
    P.hist.push([k, cur]); P.val[k] = nxt; afterMove(k, nxt, viaHint);
  }
  function setVal(k, v) { if (P.val[k] === v) return; P.hist.push([k, P.val[k]]); P.val[k] = v; afterMove(k, v, true); }
  function afterMove(k, v) {
    const e = P.edges[k]; const before = [e.a, e.b].map(i => degree(i) === P.pz.islands[i].n);
    drawBoard(k);
    if (v) sfx.place(v); else sfx.remove(); buzz(8);
    [e.a, e.b].forEach((i, j) => { if (!before[j] && degree(i) === P.pz.islands[i].n) { sfx.full(); popIsland(i); } });
    checkWin(); coach();
  }

  function undo() { if (!P || P.done || !P.hist.length) return; const [k, v] = P.hist.pop(); P.val[k] = v; sfx.remove(); drawBoard(); coach(); }
  function reset() { if (!P || P.done || !P.val.some(Boolean)) return; confirmBox(t('resetQ'), t('reset'), () => { P.hist = []; P.val.fill(0); drawBoard(); coach(); }); }

  function hint() {
    if (!P || P.done) return;
    if (S.hints <= 0) { sfx.bad(); return toast(t('noHints')); }
    // Primero corrige un puente equivocado; si no hay, coloca uno que falta.
    let target = -1, want = 0;
    for (let k = 0; k < P.edges.length && target < 0; k++) { const s = P.solMap.get(G.key(P.edges[k].a, P.edges[k].b)) || 0; if (P.val[k] > s) { target = k; want = s; } }
    for (let k = 0; k < P.edges.length && target < 0; k++) { const s = P.solMap.get(G.key(P.edges[k].a, P.edges[k].b)) || 0; if (P.val[k] < s) { target = k; want = s; } }
    if (target < 0) return toast(t('solvedAlready'));
    // Si estorba un puente equivocado que lo cruza, quítalo antes
    for (const x of P.edges[target].cross) if (P.val[x] > 0) { setVal(x, 0); }
    S.hints--; P.hints++; save(); updateHints();
    setVal(target, want); toast(t('hintUsed')); flashBridge(target);
  }
  function updateHints() { $('#hint-n').textContent = S.hints; }

  function checkWin() {
    const n = P.pz.islands.length;
    for (let i = 0; i < n; i++) if (degree(i) !== P.pz.islands[i].n) return;
    if (!G.connected(n, P.edges, P.val)) return;
    P.done = true; P.elapsed = (performance.now() - P.t0) / 1000;
    const stars = P.hints === 0 ? 3 : P.hints === 1 ? 2 : 1;
    let msg;
    if (P.meta.kind === 'level') {
      const k = doneKey(P.meta.w, P.meta.l); const prev = S.done[k];
      S.done[k] = { s: Math.max(stars, prev ? prev.s : 0), t: Math.round(prev ? Math.min(prev.t, P.elapsed) : P.elapsed) };
      if (P.tut) S.tutorial = true;
      msg = t('winMsg', { t: fmt(P.elapsed), s: P.hints ? t('hintsUsed', { n: P.hints }) : t('noHintStar') });
    } else {
      const first = !S.daily[P.meta.date];
      if (first) {
        const y = new Date(); y.setDate(y.getDate() - 1); const yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
        S.streak = S.lastDaily === yk ? (S.streak || 0) + 1 : 1; S.lastDaily = P.meta.date; S.hints = Math.min(99, S.hints + 1);
        S.daily[P.meta.date] = { time: Math.round(P.elapsed), s: stars };
        // guarda solo los últimos 60 días
        Object.keys(S.daily).sort().slice(0, -60).forEach(d => delete S.daily[d]);
      }
      msg = fmt(P.elapsed) + ' · ' + (first ? t('dailyWin') : '') + (S.streak > 1 ? ' ' + t('streak', { n: S.streak }) : '');
    }
    save(); updateHints(); drawBoard(); sfx.win(); buzz([30, 60, 30]); confetti();
    $('#win-stars').innerHTML = [0, 1, 2].map(i => '<span class="' + (i < stars ? '' : 'off') + '">★</span>').join('');
    $('#win-msg').textContent = msg;
    const nx = nextLevel(); $('#w-next').hidden = !nx; $('#w-map').textContent = P.meta.kind === 'daily' ? t('ok') : t('toMap');
    const mine = P; setTimeout(() => { if (P === mine && !$('#s-game').hidden) modal('win', true); }, 650);
  }
  function nextLevel() {
    if (P.meta.kind !== 'level') return null; let { w, l } = P.meta; l++;
    if (l >= 12) { w++; l = 0; } if (w >= LEVELS.length) return null;
    if (!isFull() && w >= FREE_WORLDS) return { w, l, premium: true };
    return levelOpen(w, l) ? { w, l } : null;
  }
  $('#w-next').addEventListener('click', () => { modal('win', false); const nx = nextLevel(); if (!nx) return go('map'); if (nx.premium) { go('map'); return openFull(); } curWorld = nx.w; startLevel(nx.w, nx.l); });
  $('#w-map').addEventListener('click', () => { modal('win', false); if (P.meta.kind === 'daily') go('home'); else { curWorld = P.meta.w; go('world'); } });
  $('#g-back').addEventListener('click', () => { sfx.tap(); if (P && P.meta.kind === 'level') { curWorld = P.meta.w; go('world'); } else go('home'); P = null; });

  function tick() { if (!P || P.done) return; $('#g-time').textContent = fmt((performance.now() - P.t0) / 1000); setTimeout(tick, 500); }

  // ---------- Tablero (SVG) ----------
  const C = 100; let boardEl = $('#board');
  const cx = i => (P.pz.islands[i].x + 0.5) * C, cy = i => (P.pz.islands[i].y + 0.5) * C;
  function drawBoard(fresh) {
    const { w, h, islands } = P.pz; boardEl.textContent = '';
    boardEl.setAttribute('viewBox', `-10 -10 ${w * C + 20} ${h * C + 20}`);
    const g0 = el('g', {}, boardEl);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) el('circle', { cx: (x + .5) * C, cy: (y + .5) * C, r: 3, class: 'grid-dot' }, g0);
    const gb = el('g', {}, boardEl);
    P.edges.forEach((e, k) => {
      const v = P.val[k]; const x1 = cx(e.a), y1 = cy(e.a), x2 = cx(e.b), y2 = cy(e.b);
      const g = el('g', { class: 'br' + (k === fresh ? ' new' : ''), 'data-k': k }, gb);
      if (v) {
        const offs = v === 2 ? [-13, 13] : [0];
        for (const o of offs) {
          const ox = e.horiz ? 0 : o, oy = e.horiz ? o : 0;
          el('line', { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy, 'stroke-width': v === 2 ? 13 : 18 }, g);
          el('line', { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy, 'stroke-width': 3, class: 'rail', 'stroke-dasharray': '3 9' }, g);
        }
      }
      el('line', { x1, y1, x2, y2, class: 'hit', 'data-k': k }, g);
    });
    P.previewEl = el('line', { class: 'preview', x1: 0, y1: 0, x2: 0, y2: 0, visibility: 'hidden' }, boardEl);
    const gi = el('g', {}, boardEl);
    islands.forEach((s, i) => {
      const d = degree(i); const cls = 'isl' + (d === s.n ? ' full' : d > s.n ? ' over' : '') + (P.sel === i ? ' sel' : '');
      const g = el('g', { class: cls, 'data-i': i }, gi);
      el('circle', { cx: cx(i) + 3, cy: cy(i) + 6, r: 37, class: 'shadow' }, g);
      el('circle', { cx: cx(i), cy: cy(i), r: 37, class: 'base' }, g);
      const tx = el('text', { x: cx(i), y: cy(i) + 1 }, g); tx.textContent = String(s.n);
    });
  }
  function popIsland(i) { const g = boardEl.querySelector('.isl[data-i="' + i + '"]'); if (g) { g.classList.remove('pop'); void g.getBBox(); g.classList.add('pop'); } }
  function flashBridge(k) { [P.edges[k].a, P.edges[k].b].forEach(i => { const g = boardEl.querySelector('.isl[data-i="' + i + '"]'); if (g) { g.classList.add('hintme'); setTimeout(() => g.classList.remove('hintme'), 900); } }); }

  function svgPoint(ev) { const pt = boardEl.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; return pt.matrixTransform(boardEl.getScreenCTM().inverse()); }
  let drag = null;
  boardEl.addEventListener('pointerdown', ev => {
    if (!P || P.done) return;
    const ig = ev.target.closest('.isl'); const hit = ev.target.closest('.hit');
    if (ig) { const i = +ig.dataset.i; drag = { i, p0: svgPoint(ev), k: -1 }; try { boardEl.setPointerCapture(ev.pointerId); } catch (e) { /* */ } }
    else if (hit) { cycle(+hit.dataset.k); P.sel = -1; }
    else if (P.sel >= 0) { P.sel = -1; drawBoard(); }
  });
  boardEl.addEventListener('pointermove', ev => {
    if (!drag) return; const p = svgPoint(ev); const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (Math.hypot(dx, dy) < C * 0.35) { drag.k = -1; P.previewEl.setAttribute('visibility', 'hidden'); return; }
    const k = Math.abs(dx) > Math.abs(dy) ? neighbourIn(drag.i, Math.sign(dx), 0) : neighbourIn(drag.i, 0, Math.sign(dy));
    drag.k = k;
    if (k >= 0) { const e = P.edges[k]; Object.entries({ x1: cx(e.a), y1: cy(e.a), x2: cx(e.b), y2: cy(e.b) }).forEach(([a, v]) => P.previewEl.setAttribute(a, v)); P.previewEl.setAttribute('visibility', 'visible'); }
    else P.previewEl.setAttribute('visibility', 'hidden');
  });
  const endDrag = ev => {
    if (!drag) return; const d = drag; drag = null; P.previewEl && P.previewEl.setAttribute('visibility', 'hidden');
    if (d.k >= 0) { P.sel = -1; cycle(d.k); return; }
    if (ev.type === 'pointercancel') return;
    // toque: selecciona o conecta con la isla seleccionada
    if (P.sel >= 0 && P.sel !== d.i) { const k = P.byPair.get(G.key(P.sel, d.i)); P.sel = -1; if (k !== undefined) { cycle(k); return; } }
    P.sel = P.sel === d.i ? -1 : d.i; sfx.tap(); drawBoard();
  };
  boardEl.addEventListener('pointerup', endDrag); boardEl.addEventListener('pointercancel', endDrag);

  // Tutorial del primer nivel
  function coach() {
    const box = $('#coach'); if (!P || !P.tut || P.done) { box.hidden = true; return; }
    const placed = P.val.reduce((a, b) => a + b, 0);
    box.textContent = placed === 0 ? t('coach1') : P.val.some(v => v === 1) && P.pz.islands.some(s => s.n === 2) && placed < 3 ? t('coach2') : t('coach3');
    box.hidden = false;
  }

  // ---------- Botones ----------
  $('#t-undo').addEventListener('click', undo); $('#t-reset').addEventListener('click', reset); $('#t-hint').addEventListener('click', hint);
  $('#b-play').addEventListener('click', () => { sfx.tap(); if (!S.tutorial) { curWorld = 0; return startLevel(0, 0); } go('map'); });
  $('#b-daily').addEventListener('click', () => { sfx.tap(); startDaily(); });
  $('#b-howto').addEventListener('click', () => { sfx.tap(); modal('howto', true); });
  $('#b-settings').addEventListener('click', () => {
    sfx.tap(); $('#o-sound').checked = S.sound; $('#o-vibe').checked = S.vibe; $('#o-motion').checked = S.motion; $('#o-lang').value = S.lang; modal('settings', true);
  });
  $('#o-sound').addEventListener('change', e => { S.sound = e.target.checked; save(); sfx.tap(); });
  $('#o-vibe').addEventListener('change', e => { S.vibe = e.target.checked; save(); });
  $('#o-motion').addEventListener('change', e => { S.motion = e.target.checked; save(); applyTexts(); });
  $('#o-lang').addEventListener('change', e => { S.lang = e.target.value === 'en' ? 'en' : 'es'; save(); applyTexts(); renderHome(); });
  $('#o-wipe').addEventListener('click', () => confirmBox(t('wipeQ'), t('yes'), () => { const lang = S.lang; S = blank(); S.lang = lang; S.lastGift = today(); save(); modal('settings', false); toast(t('wiped')); go('home'); }));
  function confirmBox(msg, okText, fn) { $('#c-msg').textContent = msg; const ok = $('#c-ok'); ok.textContent = okText; ok.onclick = () => { modal('confirm', false); fn(); }; modal('confirm', true); }
  document.addEventListener('keydown', e => {
    if ($('#s-game').hidden || !P) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    if (e.key === 'h' || e.key === 'H') hint();
  });

  function confetti() {
    if (S.motion) return; const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['#fde68a', '#4ade80', '#fb7185', '#60a5fa', '#fff'];
    for (let i = 0; i < 60; i++) { const c = document.createElement('i'); c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % 5]; c.style.animationDelay = Math.random() * 0.5 + 's'; c.style.animationDuration = 1.2 + Math.random() + 's'; box.appendChild(c); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }

  // Para pruebas automáticas (no cambia el juego)
  window.NXDebug = { state: () => S, game: () => P, start: startLevel, daily: startDaily, go, solve: () => { if (!P) return; P.edges.forEach((e, k) => { P.val[k] = P.solMap.get(G.key(e.a, e.b)) || 0; }); drawBoard(); checkWin(); } };

  applyTexts(); go('home');
})();
