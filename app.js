(function () {
  'use strict';
  var D = window.DATA, S = D.settings, KEY = 'tck_v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LVL = ['', 'Kolay', 'Orta', 'Zor'];

  /* ---------- depolama ---------- */
  var store = load();
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY)); if (o && o.drawings) return o; } catch (e) {}
    return { drawings: [], days: [], seen: [] };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast('Depolama dolu: eski çizimleri silmeyi dene.'); } }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function streak() {
    var set = {}; store.days.forEach(function (k) { set[k] = 1; });
    var d = new Date(); if (!set[dayKey(d)]) d.setDate(d.getDate() - 1);
    var n = 0; while (set[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, 2600); }

  /* ---------- yol üretimi ---------- */
  function ptsToPath(p) {
    if (p.length < 4) return p.length >= 2 ? 'M' + p[0] + ' ' + p[1] + ' L' + (p[0] + 1) + ' ' + p[1] : '';
    var d = 'M' + p[0] + ' ' + p[1], i;
    for (i = 2; i < p.length - 2; i += 2) {
      var mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2;
      d += ' Q' + p[i] + ' ' + p[i + 1] + ' ' + mx.toFixed(0) + ' ' + my.toFixed(0);
    }
    return d + ' L' + p[p.length - 2] + ' ' + p[p.length - 1];
  }
  function svgFor(d, anim) {
    return '<svg viewBox="0 0 1000 1000" role="img" aria-label="Tek çizgi çizimi"' + (anim ? ' class="anim"' : '') + '>' +
      '<path class="stroke-glow" pathLength="1" d="' + d + '"/><path class="stroke-ink" pathLength="1" d="' + d + '"/></svg>';
  }
  function replay(box) {
    var s = $('svg', box); if (!s) return; s.classList.remove('anim'); void s.getBoundingClientRect(); s.classList.add('anim');
  }
  function measure(p) {
    var len = 0, turns = 0, i, lastA = null, ax = p[0], ay = p[1];
    for (i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1];
      len += Math.sqrt(dx * dx + dy * dy);
    }
    // dönüş sayısı: ~30 birimlik adımlarla yön değişimi
    var q = [p[0], p[1]];
    for (i = 2; i < p.length; i += 2) {
      var ex = p[i] - q[q.length - 2], ey = p[i + 1] - q[q.length - 1];
      if (ex * ex + ey * ey > 900) { q.push(p[i], p[i + 1]); }
    }
    for (i = 2; i < q.length; i += 2) {
      var a = Math.atan2(q[i + 1] - q[i - 1], q[i] - q[i - 2]);
      if (lastA !== null) { var da = Math.abs(a - lastA); if (da > Math.PI) da = 2 * Math.PI - da; if (da > 1.0) turns++; }
      lastA = a;
    }
    return { len: len, turns: turns };
  }
  function badge(m, dur) {
    if (dur < 6) return 'Hızlı Bilek';
    if (m.len > 5200) return 'Dolambaçlı Usta';
    if (m.turns <= 6) return 'Minimalist';
    if (m.turns >= 30) return 'Detaycı';
    if (dur >= 24) return 'Sabırlı Çizgi';
    return 'Tek Nefes';
  }
  function cm(len) { return (len / 1000 * 25); } // 1000 birim ≈ 25 cm kâğıt
  function fmt(n, d) { return n.toFixed(d || 0).replace('.', ','); }

  /* ---------- yönlendirme ---------- */
  var views = ['home', 'play', 'result', 'gallery', 'how', 'oda'];
  var cur = 'home';
  function show(v, push) {
    if (v === 'result' && !last) v = 'home';
    if (cur === 'play' && v !== 'play') stopRun(true);
    cur = v;
    views.forEach(function (n) { $('#v-' + n).hidden = n !== v; });
    var tabName = v === 'result' ? 'play' : v;
    $$('.tab').forEach(function (t) { var on = t.dataset.go === tabName; t.classList.toggle('is-on', on); if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    var view = $('#v-' + v); view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    if (push !== false && v !== 'result' && location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
    window.scrollTo(0, 0);
    if (v === 'play') { if (!word) pickWord(); resetRun(); }
    if (v === 'gallery') renderGallery();
    if (v === 'home') renderHome();
  }
  function route() {
    var h = (location.hash || '').slice(1);
    if (views.indexOf(h) < 0 || h === 'result' || h === 'oda') h = 'home';
    if (h !== cur) show(h, false);
  }

  /* ---------- ana sayfa ---------- */
  var catFilter = '';
  function buildChips() {
    var box = $('.chips');
    D.categories.forEach(function (c) {
      var b = document.createElement('button'); b.className = 'chip'; b.dataset.cat = c; b.setAttribute('aria-pressed', 'false'); b.textContent = c; box.appendChild(b);
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      catFilter = b.dataset.cat;
      $$('.chip').forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
    });
  }
  function renderHome() {
    var n = store.drawings.length;
    $('#homeStats').hidden = n === 0;
    $('#stCount').textContent = n;
    $('#stStreak').textContent = streak();
    $('#stFav').textContent = store.drawings.filter(function (d) { return d.fav; }).length;
    var dw = dailyWord();
    var did = store.drawings.some(function (d) { return d.daily === dayKey(); });
    $('#dailyHint').textContent = did ? 'Bugünün çizimini yaptın: “' + dw.t + '”. Yarın yenisi gelecek.' : 'Bugün herkes aynı şeyi çiziyor. Sen de dene!';
    $('#galDot').hidden = true;
  }
  function dailyWord() {
    var d = new Date(), n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    return D.words[(n * 7 + 3) % D.words.length];
  }

  /* ---------- kelime seçimi ---------- */
  var word = null, isDaily = false;
  function pickWord(daily) {
    isDaily = !!daily;
    if (daily) { word = dailyWord(); }
    else {
      var pool = D.words.filter(function (w) { return !catFilter || w.c === catFilter; });
      var fresh = pool.filter(function (w) { return store.seen.indexOf(w.t) < 0; });
      if (fresh.length < 1) { store.seen = []; fresh = pool; }
      if (word && fresh.length > 1) fresh = fresh.filter(function (w) { return w.t !== word.t; });
      word = fresh[Math.floor(Math.random() * fresh.length)];
      store.seen.push(word.t); if (store.seen.length > 40) store.seen.shift(); save();
    }
    $('#wordText').textContent = word.t;
    $('#wordCat').textContent = word.c;
    $('#wordLvl').textContent = LVL[word.d];
    $('#hintText').hidden = true; $('#hintText').textContent = '💡 ' + word.h;
    var el = $('#wordText'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }

  /* ---------- çizim ---------- */
  var cv = $('#pad'), ctx = cv.getContext('2d'), box = $('#padBox'), tip = $('#padTip');
  var pts = [], started = false, drawing = false, locked = false, t0 = 0, raf = 0, autoTimer = 0, size = 300, auto = false, lastMid = null, resetT = 0;
  function setupCanvas() {
    var r = box.getBoundingClientRect(); if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5); size = r.width;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(cv.width / 1000, 0, 0, cv.height / 1000, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0d1f1b'; ctx.lineWidth = 11;
    ctx.shadowColor = 'rgba(26,188,156,.9)'; ctx.shadowBlur = 14 * (cv.width / 1000) * 2.2;
  }
  function clearCanvas() { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); }
  // Sadeleştirme: aynı kelimeyi yeniden çizerken önceki en kısa çizginin %15 altı hedeflenir
  function enKisa(w, haric) { return store.drawings.reduce(function (a, d) { return d.word === w && !d.auto && d.id !== haric && d.len < a ? d.len : a; }, Infinity); }
  function hedef() { var e = word ? enKisa(word.t) : Infinity, h = Math.round(cm(e * .85)); return isFinite(e) && h >= 20 ? h : 0; }
  function resetRun() {
    clearTimeout(resetT); clearInterval(autoTimer); cancelAnimationFrame(raf);
    pts = []; started = false; drawing = false; locked = false; auto = false; lastMid = null;
    setupCanvas(); clearCanvas();
    box.classList.remove('live', 'done'); document.body.classList.remove('playing');
    $('#preActions').hidden = false; $('#finishBtn').disabled = true; $('#autoBtn').disabled = false;
    setTime(S.timeLimit); var hd = hedef(); $('#status').textContent = hd ? 'Daha sade çiz: ' + hd + ' cm altında anlat.' : 'Kalemi tuvale koy, süre başlasın.';
    $('.timerbar').classList.remove('warn'); $('.timerline').classList.remove('warn');
  }
  function stopRun(silent) { clearTimeout(resetT); clearInterval(autoTimer); cancelAnimationFrame(raf); locked = true; drawing = false; document.body.classList.remove('playing'); }
  function setTime(rem) {
    $('#timeNum').textContent = Math.ceil(rem);
    $('#timeFill').style.transform = 'scaleX(' + Math.max(0, rem / S.timeLimit) + ')';
  }
  function posOf(e) {
    var r = cv.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)];
  }
  function moveTip(x, y) { tip.style.transform = 'translate(' + (x / 1000 * size) + 'px,' + (y / 1000 * size) + 'px)'; }
  function begin() {
    started = true; t0 = performance.now();
    box.classList.add('live'); document.body.classList.add('playing'); $('#preActions').hidden = true;
    $('#finishBtn').disabled = false; var hd = hedef(); $('#status').textContent = 'Çiziyorsun… kalemi kaldırma!' + (hd ? ' Hedef ' + hd + ' cm' : '');
    tick();
  }
  function tick() {
    var el = (performance.now() - t0) / 1000, rem = Math.max(0, S.timeLimit - el);
    setTime(rem);
    var w = rem <= S.warnAt;
    $('.timerbar').classList.toggle('warn', w); $('.timerline').classList.toggle('warn', w);
    if (rem <= 0) { finish('time'); return; }
    raf = requestAnimationFrame(tick);
  }
  function addPt(x, y) {
    var n = pts.length;
    if (n >= 2) { var dx = x - pts[n - 2], dy = y - pts[n - 1]; if (dx * dx + dy * dy < 9) return; }
    pts.push(x, y); moveTip(x, y);
    n = pts.length;
    if (n === 2) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + .01, y); ctx.stroke(); lastMid = [x, y]; return; }
    var px = pts[n - 4], py = pts[n - 3], mx = (px + x) / 2, my = (py + y) / 2;
    ctx.beginPath(); ctx.moveTo(lastMid[0], lastMid[1]); ctx.quadraticCurveTo(px, py, mx, my); ctx.stroke(); lastMid = [mx, my];
  }
  cv.addEventListener('pointerdown', function (e) {
    if (locked || auto || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (drawing) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    if (pts.length) return; // ikinci dokunuş: çizgi zaten bitti
    drawing = true; if (!started) begin();
    var p = posOf(e); addPt(p[0], p[1]);
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing || locked) return;
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (!evs.length) evs = [e];
    evs.forEach(function (ev) { var p = posOf(ev); addPt(p[0], p[1]); });
  });
  function up(e) { if (!drawing || locked) return; drawing = false; finish('lift'); }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  function finish(reason) {
    if (locked || !started) return;
    locked = true; drawing = false; cancelAnimationFrame(raf); clearInterval(autoTimer);
    var hdf = hedef(), dur = Math.min(S.timeLimit, (performance.now() - t0) / 1000);
    var m = measure(pts);
    document.body.classList.remove('playing');
    if (m.len < S.minLen) {
      box.classList.add('shake'); $('#status').textContent = 'Çizgi çok kısaydı, bu sayılmadı. Tekrar dene!'; toast('Çizgi çok kısa — yeniden dene');
      resetT = setTimeout(function () { box.classList.remove('shake'); resetRun(); }, 1100); return;
    }
    box.classList.add('done'); if (navigator.vibrate) { try { navigator.vibrate(30); } catch (x) {} }
    $('#status').textContent = reason === 'time' ? 'Süre doldu!' : 'Çizgi tamam!';
    var flat = pts.slice(); var maxN = 900;
    if (flat.length > maxN * 2) { var step = Math.ceil(flat.length / 2 / maxN), o = []; for (var i = 0; i < flat.length; i += 2 * step) o.push(flat[i], flat[i + 1]); o.push(flat[flat.length - 2], flat[flat.length - 1]); flat = o; }
    var rec = { id: Date.now().toString(36) + Math.floor(Math.random() * 99), word: word.t, cat: word.c, pts: flat, len: Math.round(m.len), turns: m.turns, dur: Math.round(dur * 10) / 10, ts: Date.now(), fav: false, auto: auto, daily: isDaily ? dayKey() : null };
    rec.badge = badge(m, dur); if (hdf && !auto) rec.hedef = hdf; if (rec.hedef && cm(m.len) < rec.hedef) rec.badge = 'Daha Sade';
    store.drawings.unshift(rec);
    if (!auto) { var k = dayKey(); if (store.days.indexOf(k) < 0) store.days.push(k); }
    while (store.drawings.length > 40) { var idx = -1, j; for (j = store.drawings.length - 1; j >= 0; j--) if (!store.drawings[j].fav) { idx = j; break; } if (idx < 0) idx = store.drawings.length - 1; store.drawings.splice(idx, 1); }
    save(); last = rec;
    setTimeout(function () { showResult(rec); }, reduce ? 200 : 650);
  }

  function autoDraw() {
    if (started || locked) return;
    auto = true; $('#autoBtn').disabled = true;
    var ph = Math.random() * 6, a = 2 + Math.floor(Math.random() * 2), b = 3 + Math.floor(Math.random() * 2), i = 0, N = 140;
    drawing = true; begin(); $('#status').textContent = 'Rastgele çizgi çiziliyor…';
    autoTimer = setInterval(function () {
      var t = i / N, x = 500 + 340 * Math.sin(2 * Math.PI * a * t + ph) * (0.55 + 0.45 * Math.cos(t * 5)), y = 500 + 330 * Math.sin(2 * Math.PI * b * t);
      addPt(Math.round(x), Math.round(y)); i++;
      if (i > N) { clearInterval(autoTimer); drawing = false; finish('lift'); }
    }, 22);
  }

  /* ---------- sonuç ---------- */
  var last = null;
  function showResult(r) {
    last = r; show('result', false);
    $('#resBadge').textContent = 'Rozet · ' + r.badge;
    $('#resTitle').textContent = r.auto ? 'Rastgele çizgi hazır' : (r.dur >= 20 ? 'Son saniyeye kadar çizdin!' : 'Çizgin hazır!');
    if (r.hedef) $('#resTitle').textContent = cm(r.len) < r.hedef ? 'Daha sade anlattın!' : 'Hedef ' + r.hedef + ' cm idi';
    $('#retryBtn').textContent = !r.auto && cm(r.len * .85) >= 20 ? 'Daha kısa çizgiyle dene' : '↻ Tekrar dene';
    $('#resWord').textContent = r.word; $('#resDur').textContent = fmt(r.dur, 1);
    $('#resSvg').innerHTML = svgFor(ptsToPath(r.pts), true);
    $('#resFacts').innerHTML = '<li><b>' + fmt(r.dur, 1) + '</b><span>saniye</span></li><li><b>' + fmt(cm(r.len)) + ' cm</b><span>çizgi boyu</span></li><li><b>' + r.turns + '</b><span>keskin dönüş</span></li>';
    $('#resSaved').textContent = r.auto ? '✓ Galeriye kaydedildi (rastgele çizgi — seriyi etkilemez)' : '✓ Galeriye kaydedildi' + (streak() > 1 ? ' · ' + streak() + ' günlük seri 🔥' : '');
    $('#resCard').focus && $('#resTitle').setAttribute('tabindex', '-1'); $('#resTitle').focus({ preventScroll: true });
  }

  /* ---------- galeri ---------- */
  var gFilter = 'all', openRec = null;
  function renderGallery() {
    var list = store.drawings.filter(function (d) { return gFilter === 'all' || d.fav; });
    var g = $('#galGrid');
    g.innerHTML = list.map(function (d) {
      return '<button class="gi" data-id="' + d.id + '" aria-label="' + esc(d.word) + ' çizimini aç"><div class="paper"><div>' + svgFor(ptsToPath(d.pts)) + '</div></div>' +
        '<span class="gw">' + esc(d.word) + '</span><span class="gm">' + fmt(d.dur, 1) + ' sn · ' + esc(d.badge || '') + '</span>' + (d.fav ? '<span class="heart" aria-hidden="true">♥</span>' : '') + '</button>';
    }).join('');
    $('#galEmpty').hidden = list.length > 0;
    if (!list.length && gFilter === 'fav') $('#galEmpty').querySelector('p').innerHTML = '<strong>Favorin yok.</strong><br>Galerideki bir çizimi açıp ♥ ile favorile.';
    else $('#galEmpty').querySelector('p').innerHTML = '<strong>Henüz bir çizgin yok.</strong><br>İlk çizimini yap, galeriye as.';
    $('#exGrid').innerHTML = D.examples.map(function (x, i) {
      return '<button class="gi" data-ex="' + i + '" aria-label="' + esc(x.word) + ' örneğini aç"><div class="paper"><div>' + svgFor(x.d) + '</div></div><span class="gw">' + esc(x.word) + '</span><span class="gm">Stüdyo seçkisi</span></button>';
    }).join('');
  }
  var dlg = $('#dlg');
  function openDlg(rec, ex) {
    openRec = rec || null;
    var meta = rec ? (rec.cat + ' · ' + fmt(rec.dur, 1) + ' sn · ' + fmt(cm(rec.len)) + ' cm') : 'Stüdyo seçkisi';
    $('#dlgMeta').textContent = meta; $('#dlgWord').textContent = rec ? rec.word : ex.word;
    $('#dlgSvg').innerHTML = svgFor(rec ? ptsToPath(rec.pts) : ex.d, true);
    $('#dlgNote').textContent = rec ? (rec.badge + ' · ' + new Date(rec.ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + (rec.auto ? ' · rastgele çizgi' : '')) : ex.note;
    var a = $('#dlgActions');
    if (rec) a.innerHTML = '<button class="btn primary" data-a="share">📤 Paylaş</button><button class="btn ghost" data-a="replay">▶ İzle</button><button class="btn ghost" data-a="fav" aria-pressed="' + !!rec.fav + '">' + (rec.fav ? '♥ Favoride' : '♡ Favori') + '</button><button class="btn ghost" data-a="del">Sil</button>';
    else a.innerHTML = '<button class="btn primary" data-a="draw">Bunu sen de çiz</button><button class="btn ghost" data-a="replay">▶ İzle</button>';
    dlg.dataset.word = rec ? rec.word : ex.word;
    if (!dlg.open) dlg.showModal();
  }
  $('#dlgActions').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a;
    if (a === 'replay') replay($('#dlgSvg'));
    else if (a === 'share') shareRec(openRec);
    else if (a === 'fav') { openRec.fav = !openRec.fav; save(); b.textContent = openRec.fav ? '♥ Favoride' : '♡ Favori'; b.setAttribute('aria-pressed', openRec.fav); renderGallery(); }
    else if (a === 'del') { if (confirm('Bu çizim silinsin mi?')) { store.drawings = store.drawings.filter(function (d) { return d.id !== openRec.id; }); save(); dlg.close(); renderGallery(); toast('Çizim silindi'); } }
    else if (a === 'draw') { var w = D.words.filter(function (x) { return x.t === dlg.dataset.word; })[0]; dlg.close(); word = w || word; isDaily = false; show('play'); setWord(w); }
  });
  function setWord(w) { if (!w) return; word = w; $('#wordText').textContent = w.t; $('#wordCat').textContent = w.c; $('#wordLvl').textContent = LVL[w.d]; $('#hintText').hidden = true; $('#hintText').textContent = '💡 ' + w.h; }
  $('#dlgClose').addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  $('#v-gallery').addEventListener('click', function (e) {
    var b = e.target.closest('.gi'); if (b) {
      if (b.dataset.id) openDlg(store.drawings.filter(function (d) { return d.id === b.dataset.id; })[0]);
      else openDlg(null, D.examples[+b.dataset.ex]);
      return;
    }
    var s = e.target.closest('.seg-b');
    if (s) { gFilter = s.dataset.f; $$('.seg-b').forEach(function (x) { var on = x === s; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); }); renderGallery(); }
  });

  /* ---------- paylaşım ---------- */
  var shDlg = $('#shareDlg'), shRec = null;
  function shareText(r) {
    var url = location.href.split('#')[0];
    return '“' + r.word + '” dediler, ' + fmt(r.dur, 1) + ' saniyede kalemi kaldırmadan TEK ÇİZGİYLE çizdim ✍️ (' + r.badge + '). Sen de dene: ' + url;
  }
  function cardBlob(r) {
    return new Promise(function (res) {
      var c = document.createElement('canvas'); c.width = 1080; c.height = 1350; var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, '#1ABC9C'); g.addColorStop(1, '#0e8c75'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
      function rr(X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
      x.fillStyle = '#0d1f1b'; rr(78, 138, 940, 940, 48); x.fill();
      x.fillStyle = '#fff'; rr(60, 120, 940, 940, 48); x.fill(); x.lineWidth = 6; x.strokeStyle = '#0d1f1b'; x.stroke();
      x.fillStyle = '#dcefe9'; for (var i = 100; i < 1000; i += 40) for (var j = 160; j < 1060; j += 40) { x.beginPath(); x.arc(i, j, 2, 0, 7); x.fill(); }
      var pad = 90, k = (940 - pad * 2) / 1000, ox = 60 + pad, oy = 120 + pad, p = r.pts;
      x.lineCap = 'round'; x.lineJoin = 'round';
      var path = new Path2D(); path.moveTo(ox + p[0] * k, oy + p[1] * k);
      for (var q = 2; q < p.length - 2; q += 2) path.quadraticCurveTo(ox + p[q] * k, oy + p[q + 1] * k, ox + (p[q] + p[q + 2]) / 2 * k, oy + (p[q + 1] + p[q + 3]) / 2 * k);
      path.lineTo(ox + p[p.length - 2] * k, oy + p[p.length - 1] * k);
      x.strokeStyle = 'rgba(26,188,156,.4)'; x.lineWidth = 34; x.stroke(path);
      x.strokeStyle = '#0d1f1b'; x.lineWidth = 12; x.stroke(path);
      x.fillStyle = '#fff'; x.font = '800 96px "Bricolage Grotesque", Manrope, Arial, sans-serif'; x.textAlign = 'center';
      var w = r.word, fs = 96; while (x.measureText(w).width > 900 && fs > 40) { fs -= 4; x.font = '800 ' + fs + 'px "Bricolage Grotesque", Manrope, Arial, sans-serif'; }
      x.fillStyle = '#0d1f1b'; x.fillText(w, 540, 1190);
      x.font = '700 38px Manrope, Arial, sans-serif'; x.fillStyle = '#073d33';
      x.fillText('tek çizgi · ' + fmt(r.dur, 1) + ' sn · ' + r.badge, 540, 1250);
      x.font = '800 34px "Bricolage Grotesque", Manrope, Arial, sans-serif'; x.fillStyle = '#0d1f1b';
      x.fillText('Tek Çizgi Kelime  ·  Her Gün 1 Proje', 540, 1308);
      c.toBlob(function (b) { res(b); }, 'image/png');
    });
  }
  function shareRec(r) {
    if (!r) return; shRec = r; if (dlg.open) dlg.close();
    var url = location.href.split('#')[0], text = shareText(r).replace(url, '').trim();
    var ready = (document.fonts && document.fonts.ready) || Promise.resolve();
    HG1X.share({ heading: 'Kartını paylaş', title: 'Tek Çizgi Kelime', text: text, url: url,
      filename: 'tek-cizgi-' + r.word.toLowerCase().replace(/\s+/g, '-') + '.png',
      image: function () { return ready.then(function () { return cardBlob(r); }); } });
  }
  function openShareSheet(text) {
    $('#shText').value = text; $('#shWa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
    copy(text, true); if (dlg.open) dlg.close(); if (!shDlg.open) shDlg.showModal();
  }
  function copy(text, quiet) {
    var done = function () { if (!quiet) toast('Metin panoya kopyalandı'); else toast('Metin panoya kopyalandı — WhatsApp ile de gönderebilirsin'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var t = $('#shText'); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Metni seçip kopyalayabilirsin'); } }
  }
  $('#shCopy').addEventListener('click', function () { copy($('#shText').value); });
  $('#shImg').addEventListener('click', function () {
    cardBlob(shRec).then(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'tek-cizgi-kelime.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('Kart indirildi'); });
  });
  $('#shareClose').addEventListener('click', function () { shDlg.close(); });
  shDlg.addEventListener('click', function (e) { if (e.target === shDlg) shDlg.close(); });

  /* ---------- olaylar ---------- */
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]');
    if (g && g.classList.contains('tab') || (g && g.classList.contains('btn'))) { var to = g.dataset.go; if (to === 'play' && cur !== 'play') { pickWord(); isDaily = false; } show(to); }
  });
  $('#goPlay').addEventListener('click', function () { pickWord(); show('play'); });
  $('#goDaily').addEventListener('click', function () { pickWord(true); show('play'); });
  $('#hintBtn').addEventListener('click', function () { var h = $('#hintText'); h.hidden = !h.hidden; });
  $('#swapBtn').addEventListener('click', function () { if (started) return; pickWord(); });
  $('#finishBtn').addEventListener('click', function () { if (!started) return; if (!pts.length) { return; } drawing = false; finish('lift'); });
  $('#autoBtn').addEventListener('click', autoDraw);
  $('#shareBtn').addEventListener('click', function () { shareRec(last); });
  $('#replayBtn').addEventListener('click', function () { replay($('#resSvg')); });
  $('#retryBtn').addEventListener('click', function () { show('play'); });
  $('#nextBtn').addEventListener('click', function () { pickWord(); show('play'); });
  $('#wipeBtn').addEventListener('click', function () { if (confirm('Tüm çizimlerin ve serin bu cihazdan silinsin mi?')) { store = { drawings: [], days: [], seen: [] }; save(); last = null; toast('Tüm veriler silindi'); renderHome(); } });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', function () { if (cur === 'play' && !started) { setupCanvas(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden && cur === 'play' && started && !locked) { /* sekme değişirse süre devam eder */ } });

  /* ---------- açılış animasyonu ---------- */
  function intro() {
    var el = $('#intro');
    if (reduce) { el.remove(); return; }
    var i, n = 16;
    for (i = 0; i < n; i++) {
      var s = document.createElement('i'); s.className = 'splat';
      var ang = (i / n) * 6.283 + Math.random() * .4, dist = 110 + Math.random() * 190, sz = 10 + Math.random() * 30;
      s.style.cssText = 'width:' + sz + 'px;height:' + sz + 'px;margin:' + (-sz / 2) + 'px;--dx:' + Math.cos(ang) * dist + 'px;--dy:' + Math.sin(ang) * dist + 'px;animation-delay:' + (0.02 + Math.random() * .12) + 's';
      el.appendChild(s);
    }
    var path = $('.intro-line .ink', el), svg = $('.intro-line', el), tipEl = $('.intro-tip', el);
    var tot = path.getTotalLength(), start = performance.now() + 1050, dur = 1700;
    function ease(t) { return t < .5 ? 2 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } // yaklaşık cubic-bezier(.5,0,.3,1)
    function step() {
      var t = (performance.now() - start) / dur;
      if (t >= 0) {
        var tt = Math.min(1, t), pt = path.getPointAtLength(ease(tt) * tot), m = svg.getScreenCTM();
        if (m) { tipEl.style.transform = 'translate(' + (pt.x * m.a + m.e) + 'px,' + (pt.y * m.d + m.f) + 'px)'; tipEl.style.opacity = 1; }
      }
      if (t < 1.6) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    setTimeout(function () { el.remove(); }, 3900);
  }

  /* ---------- başlat ---------- */
  buildChips();
  intro();
  pickWord(); store.seen.pop(); // ilk kelimeyi "görülmüş" sayma
  renderHome();
  window.G = { D: D, esc: esc, show: show, toast: toast, svgFor: svgFor, ptsToPath: ptsToPath, cur: function () { return cur; } };
  route();
})();
