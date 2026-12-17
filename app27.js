/* دروسي — static viewer for the captured courses */
(function () {
  'use strict';

  var DATA = null;
  var YT_READY = false, YT_PLAYER = null, YT_PENDING = null;

  var ORDER = ['اللغة العربية', 'English', 'كيمياء', 'فيزياء', 'أحياء'];
  var FONTS = [['cairo','Cairo'],['tajawal','Tajawal'],['almarai','Almarai'],['kufi','Noto Kufi']];
  var THEMES = [['olive','زيتوني شفاف'],['glass','شفاف'],['dark','ليلي'],['light','نهاري'],['paper','ورقي'],['notebook','دفتر'],['bold','جريء'],['pastel','هادئ'],['arcade','أركيد']];
  var PREFS = { theme: 'olive', font: 'cairo', rate: 1 };
  try { var sp = JSON.parse(localStorage.getItem('dr-prefs') || '{}'); for (var k in sp) PREFS[k] = sp[k]; } catch (e) {}
  if (new URLSearchParams(location.search).get('look') === 'olive') PREFS.theme = 'olive';
  function savePrefs() { try { localStorage.setItem('dr-prefs', JSON.stringify(PREFS)); } catch (e) {} }
  var FONT_URLS = {
    tajawal: 'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700&display=swap',
    almarai: 'https://fonts.googleapis.com/css2?family=Almarai:wght@400;700&display=swap',
    kufi: 'https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;700&display=swap'
  };
  var FONT_DONE = {};
  function loadFont(f) {
    if (!FONT_URLS[f] || FONT_DONE[f]) return;
    FONT_DONE[f] = 1;
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = FONT_URLS[f];
    document.head.appendChild(l);
  }
  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', PREFS.theme);
    document.documentElement.setAttribute('data-font', PREFS.font);
    loadFont(PREFS.font);
  }
  applyPrefs();
  function sortSubjects() {
    if (!DATA || !DATA.subjects) return;
    DATA.subjects.sort(function (a, b) {
      var ia = ORDER.indexOf(a.name), ib = ORDER.indexOf(b.name);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }

  var LEVELS = [
    { p: 144, mb: 1.5, yt: 'small' },
    { p: 280, mb: 3.5, yt: 'small' },
    { p: 300, mb: 4.5, yt: 'medium' },
    { p: 350, mb: 6.0, yt: 'large' }
  ];

  var $app = document.getElementById('app');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n || 0).toLocaleString('ar-EG'); }
  function mb(n) {
    if (!n) return '';
    if (n > 1048576) return (n / 1048576).toFixed(1) + ' ميجا';
    return Math.round(n / 1024) + ' ك.ب';
  }

  /* ---------- appearance settings ---------- */
  function appearanceOptions() {
    function choices(items, attr, label) {
      return '<div class="prow"><b>' + label + '</b><div class="pbtns">' + items.map(function (item) {
        return '<button class="pbtn" type="button" data-appearance-' + attr + '="' + item[0] + '">' + esc(item[1]) + '</button>';
      }).join('') + '</div></div>';
    }
    return '<details class="appearance"><summary id="theme">المظهر والخط</summary><div class="appearance-options">' +
      choices(THEMES, 'theme', 'الثيم') + choices(FONTS, 'font', 'الخط') + '</div></details>';
  }
  function syncAppearance() {
    document.querySelectorAll('[data-appearance-theme],[data-appearance-font]').forEach(function (b) {
      var t = b.getAttribute('data-appearance-theme'), f = b.getAttribute('data-appearance-font');
      var active = t ? t === PREFS.theme : f === PREFS.font;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }

  /* ---------- data ---------- */
  var BOOT = {"title":"دروسي","subtitle":"الصف الثالث الثانوي","subjects":[{"id":"ar","name":"اللغة العربية","tn":2,"cn":16,"ln":55,"vn":327,"fn":290,"f":0},{"id":"chem","name":"كيمياء","tn":3,"cn":14,"ln":50,"vn":223,"fn":181,"f":1},{"id":"bio","name":"أحياء","tn":3,"cn":17,"ln":85,"vn":271,"fn":416,"f":2},{"id":"en","name":"English","tn":6,"cn":24,"ln":136,"vn":340,"fn":210,"f":3},{"id":"ph","name":"فيزياء","tn":5,"cn":19,"ln":120,"vn":298,"fn":296,"f":4}]};
  function load() { DATA = BOOT; return Promise.resolve(); }
  function getList(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }
  function setList(k, v) { try { localStorage.setItem(k, JSON.stringify(v.slice(0, 40))); } catch (e) {} }
  var PF = {};
  var PAGE_CACHE = {};
  function prefetch(i) {
    var subject = DATA.subjects[i];
    if (!subject) return Promise.resolve(false);
    if (subject.teachers) return Promise.resolve(true);
    if (PF[i]) return PF[i];
    PF[i] = fetch('s' + subject.f + '.json')
      .then(function (r) { if (!r.ok) throw new Error('subject fetch'); return r.json(); })
      .then(function (j) {
        if (j.id !== subject.id || !Array.isArray(j.teachers) || !j.teachers.every(function (t) {
          return t && Array.isArray(t.chapters) && t.chapters.every(function (c) {
            return c && Array.isArray(c.lessons) && c.lessons.every(function (l) {
              return l && Array.isArray(l.videos) && Array.isArray(l.files);
            });
          });
        })) throw new Error('subject data');
        subject.teachers = j.teachers;
        return true;
      }).catch(function () { return false; })
      .then(function (ok) { delete PF[i]; return ok; });
    return PF[i];
  }
  function ensureSubject(si, cb) {
    var subject = DATA.subjects[si];
    if (!subject) { viewHome(); return; }
    if (subject.teachers) return cb();
    var requestedHash = location.hash;
    $app.innerHTML = '<div class="empty">لحظة…</div>';
    prefetch(si).then(function (ok) {
      if (location.hash !== requestedHash) return;
      if (ok) cb();
      else $app.innerHTML = '<div class="empty">مش قادر أحمّل المادة. <a href="#/">ارجع للمواد</a></div>';
    });
  }

  function counts(c) {
    var v = 0, f = 0;
    c.lessons.forEach(function (l) { v += l.videos.length; f += l.files.length; });
    return { v: v, f: f, l: c.lessons.length };
  }

  /* ---------- views ---------- */
  function refreshResume() {
    var slot = document.getElementById('resume-slot');
    if (!slot) return;
    slot.textContent = '';
    var raw, saved;
    try { raw = localStorage.getItem('dr-last'); saved = JSON.parse(raw || 'null'); } catch (e) { return; }
    var match = saved && typeof saved.href === 'string' && saved.href.match(/^#\/l\/(\d+)\/(\d+)\/(\d+)\/(\d+)(?:\/\d+)?$/);
    var subject = match && DATA.subjects[+match[1]];
    if (!subject) return;
    function render() {
      if (document.getElementById('resume-slot') !== slot || !subject.teachers) return;
      try { if (localStorage.getItem('dr-last') !== raw) return; } catch (e) { return; }
      var teacher = subject.teachers[+match[2]], chapter = teacher && teacher.chapters[+match[3]];
      var lesson = chapter && chapter.lessons[+match[4]];
      if (!lesson || isEmptyLesson(lesson)) {
        try { localStorage.removeItem('dr-last'); } catch (e) {}
        return;
      }
      slot.innerHTML = '<a class="resume" href="' + esc(saved.href) + '"><span class="rlab">كمّل من حيث وقفت</span>' +
        '<span class="rt">' + esc(saved.title || lesson.title || '') + '</span></a>';
    }
    if (subject.teachers) render();
    else prefetch(+match[1]).then(function (ok) { if (ok) render(); });
  }

  function viewHome() {
    var totL = 0, totV = 0, totF = 0;
    DATA.subjects.forEach(function (s) { totL += s.ln; totV += s.vn; totF += s.fn; });
    document.getElementById('footstats').textContent = num(DATA.subjects.length) + ' مادة · ' + num(totL) + ' حصة · ' + num(totV) + ' فيديو · ' + num(totF) + ' ملف';
    var rows = DATA.subjects.map(function (s, i) {
      var done = 0;
      try { var seenArr = JSON.parse(localStorage.getItem('dr-seen') || '[]'); seenArr.forEach(function (k) { if (String(k).indexOf(i + '/') === 0) done++; }); } catch (e) {}
      var pct = s.ln ? Math.min(100, Math.round(done * 100 / s.ln)) : 0;
      var bar = pct > 0 ? '<span class="pbar"><i style="width:' + pct + '%"></i></span><span class="ppct">' + num(done) + ' من ' + num(s.ln) + ' · ' + num(pct) + '٪</span>' : '';
      return '<li class="sitem"><a class="srow" data-i="' + i + '" href="#/s/' + i + '">' +
        '<span class="snum">' + num(i + 1) + '</span>' +
        '<span class="sbody"><span class="sname">' + esc(s.name) + '</span>' +
        '<span class="smeta">' + num(s.tn) + ' معلم · ' + num(s.cn) + ' باب · ' + num(s.ln) + ' حصة</span>' + bar + '</span>' +
        '<span class="sgo" aria-hidden="true">‹</span></a></li>';
    }).join('');
    var favs = getList('dr-fav').slice(0, 4);
    var favHtml = favs.length ? '<div class="hstrip"><div class="hstrip-t">مفضلاتك</div>' + favs.map(function (f) {
      return '<a class="hchip" href="' + esc(f.href) + '"><span class="hchip-t">' + esc(f.title) + '</span><span class="hchip-s">' + esc(f.sub || '') + '</span></a>';
    }).join('') + '</div>' : '';
    var dls = getList('dr-dl').slice(0, 3);
    var dlHtml = dls.length ? '<div class="hstrip"><div class="hstrip-t">آخر الملفات اللي فتحتها<a class="hmore" href="#/dl">الكل</a></div>' + dls.map(function (f) {
      return '<a class="hchip" href="' + esc(f.href) + '" target="_blank" rel="noopener"><span class="hchip-t">' + esc(f.name) + '</span><span class="hchip-s">' + esc(f.sub || '') + '</span></a>';
    }).join('') + '</div>' : '';
    $app.innerHTML = '<div class="landing">' +
      '<section class="landing-hero" aria-labelledby="landing-title"><div class="landing-copy">' +
      '<p class="landing-kicker"><i></i> الصف الثالث الثانوي</p>' +
      '<h1 id="landing-title">افتح دروسك.<br><span>وابدأ من مكانك.</span></h1>' +
      '<p class="landing-deck">اختار المادة والمدرس، وافتح الحصة وملفاتها من نفس المكان.</p>' +
      '<div class="landing-actions"><button data-home-jump="1" type="button" class="landing-cta">تصفّح المواد <span aria-hidden="true">←</span></button>' + '</div>' +
      '<div id="resume-slot"></div></div>' +
      '<div class="landing-art" aria-hidden="true"><div class="landing-rings"></div>' +
      '<div class="landing-sheet ls-back"></div><div class="landing-sheet ls-side"></div>' +
      '<div class="landing-sheet ls-front"><span class="ls-label">دروسي</span><i></i><i></i><i></i><b>✓</b></div>' +
      '<span class="ls-spark">✦</span></div></section>' +
      '<section class="landing-catalog" aria-labelledby="catalog-title"><p class="landing-kicker">المكتبة · ' + num(DATA.subjects.length) + ' مواد · ' + num(totL) + ' حصة</p>' +
      '<h2 id="catalog-title" tabindex="-1">اختار المادة</h2>' +
      '<p class="landing-intro">هتلاقي المدرسين والأبواب والحصص بالترتيب جوّه كل مادة.</p>' +
      '<button id="search" data-home-search="1" type="button" class="catalog-search"><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15 15 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>ابحث عن حصة أو ملف</span></button>' +
      '<ul class="slist">' + rows + '</ul></section>' +
      '<section class="landing-tools" aria-labelledby="study-tools-title"><p class="landing-kicker">عدّتك للمذاكرة</p>' +
      '<h2 id="study-tools-title">جهّز وقتك</h2>' +
      '<p class="landing-intro">ابدأ وقت تركيز، أو ارجع للملفات اللي فتحتها على الجهاز ده.</p>' +
      '<div class="landing-tools-grid"><button class="landing-tool" id="focushome" type="button"><span class="lt-mark" aria-hidden="true">◴</span><span><strong>مؤقت المذاكرة</strong><small id="focustoday"></small></span><span aria-hidden="true">‹</span></button>' +
      '<a class="landing-tool" href="#/dl"><span class="lt-mark" aria-hidden="true">↧</span><span><strong>الملفات الأخيرة</strong></span><span aria-hidden="true">‹</span></a></div>' +
      appearanceOptions() + favHtml + dlHtml + '</section></div>';
    syncAppearance();
    refreshResume();
    paintTimer();
  }

  /* ---------- study timer ---------- */
  function tGet() { try { return JSON.parse(localStorage.getItem('dr-timer') || 'null'); } catch (e) { return null; } }
  function tSet(v) { try { if (v) localStorage.setItem('dr-timer', JSON.stringify(v)); else localStorage.removeItem('dr-timer'); } catch (e) {} }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function focusToday() {
    var t = null; try { t = JSON.parse(localStorage.getItem('dr-focus') || 'null'); } catch (e) {}
    if (!t || t.d !== todayKey()) t = { d: todayKey(), m: 0 };
    return t;
  }
  function addFocus(sec) {
    var t = focusToday(); t.m += Math.round(sec / 60);
    try { localStorage.setItem('dr-focus', JSON.stringify(t)); } catch (e) {}
  }
  function tRunning() { var t = tGet(); return !!(t && !t.paused && t.end > Date.now()); }
  function tLeft() {
    var t = tGet(); if (!t) return 0;
    if (t.paused) return Math.max(0, t.left || 0);
    return Math.max(0, Math.round((t.end - Date.now()) / 1000));
  }
  function tStart(dur) {
    tSet({ dur: dur, end: Date.now() + dur * 1000, paused: false, left: dur });
    paintTimer();
  }
  function tPause() {
    var t = tGet(); if (!t || t.paused) return;
    tSet({ dur: t.dur, end: 0, paused: true, left: tLeft() });
    paintTimer();
  }
  function tResume() {
    var t = tGet(); if (!t || !t.paused) return;
    tSet({ dur: t.dur, end: Date.now() + (t.left || 0) * 1000, paused: false, left: t.left });
    paintTimer();
  }
  function tClear() { tSet(null); paintTimer(); }
  function ringPaint(left, dur) {
    var ring = document.getElementById('tring'), lab = document.getElementById('tmrLeft');
    if (lab) lab.textContent = fmtT(left);
    if (ring && dur) {
      var done = Math.max(0, Math.min(1, 1 - left / dur));
      ring.style.background = 'conic-gradient(var(--gold) ' + (done * 360).toFixed(1) + 'deg, rgba(255,255,255,.10) ' + (done * 360).toFixed(1) + 'deg)';
    }
  }
  function paintTimer() {
    var t = tGet();
    var pill = document.getElementById('tpill');
    if (tRunning()) {
      if (!pill) {
        pill = document.createElement('button');
        pill.id = 'tpill'; pill.className = 'tpill'; pill.type = 'button';
        pill.onclick = function (e) { e.preventDefault(); openTimer(); };
        document.body.appendChild(pill);
      }
      pill.innerHTML = '<span class="tdot"></span>' + fmtT(tLeft());
    } else if (pill) { pill.remove(); }
    if (t) ringPaint(tLeft(), t.dur);
    var main = document.getElementById('tmain');
    if (main) main.textContent = tRunning() ? 'إيقاف مؤقت' : (t && t.paused && tLeft() > 0 ? 'كمّل' : 'ابدأ');
    var home = document.getElementById('focustoday');
    if (home) {
      var m = focusToday().m;
      home.textContent = m > 0 ? 'النهاردة ذاكرت ' + num(m) + ' دقيقة' : '';
      home.style.display = m > 0 ? '' : 'none';
    }
  }
  function timerTick() {
    var t = tGet();
    if (!t) return;
    if (!t.paused && t.end && t.end <= Date.now()) {
      addFocus(t.dur);
      tSet(null);
      var s = document.getElementById('tsheet'); if (s) s.remove();
      var el = document.createElement('div');
      el.className = 'ttoast'; el.textContent = 'خلصت ' + num(Math.round(t.dur / 60)) + ' دقيقة مذاكرة 👏';
      document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 4200);
    }
    paintTimer();
  }
  function openTimer() {
    var old = document.getElementById('tsheet');
    if (old) { old.remove(); return; }
    var t = tGet() || { dur: 25 * 60, left: 25 * 60, paused: true };
    var d = document.createElement('div');
    d.id = 'tsheet'; d.className = 'tsheet';
    d.innerHTML = '<div class="tring" id="tring"><i id="tmrLeft">' + fmtT(tLeft() || t.left || 25 * 60) + '</i></div>' +
      '<div class="tpresets" id="tpresets">' + [15, 25, 50].map(function (m) {
        return '<button class="tpre' + (Math.round((t.dur || 1500) / 60) === m ? ' on' : '') + '" data-m="' + m + '" type="button">' + num(m) + ' دقيقة</button>';
      }).join('') + '</div>' +
      '<div class="tacts"><button class="tmain" id="tmain" type="button"></button>' +
      '<button class="tghost" id="treset" type="button">من الأول</button></div>' +
      '<div class="tnote">المؤقت بيكمل لو قفلت الصفحة أو رجعت للمواد.</div>' +
      '<button class="tghost" id="tclose" type="button">إغلاق</button>';
    document.body.appendChild(d);
    Array.prototype.forEach.call(d.querySelectorAll('.tpre'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(d.querySelectorAll('.tpre'), function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        var m = +b.getAttribute('data-m');
        tSet({ dur: m * 60, end: 0, paused: true, left: m * 60 });
        paintTimer();
      };
    });
    document.getElementById('tmain').onclick = function () {
      if (tRunning()) tPause();
      else if (tGet() && tGet().paused && tLeft() > 0) tResume();
      else { var on = d.querySelector('.tpre.on'); tStart((on ? +on.getAttribute('data-m') : 25) * 60); }
      paintTimer();
    };
    document.getElementById('treset').onclick = function () { tClear(); d.remove(); };
    document.getElementById('tclose').onclick = function () { d.remove(); };
    paintTimer();
  }
  setInterval(timerTick, 1000);

  function viewDownloads() {
    var list = getList('dr-dl');
    var rows = list.map(function (f, i) {
      return '<div class="dlrow"><a class="dlopen" href="' + esc(f.href) + '" target="_blank" rel="noopener">' +
        '<span class="dlic">' + (/pdf/i.test(f.href) ? 'PDF' : 'ملف') + '</span>' +
        '<span class="dlbody"><span class="dln">' + esc(f.name || 'ملف') + '</span>' +
        '<span class="dls">' + esc(f.sub || '') + '</span></span></a>' +
        '<button class="dlx" data-i="' + i + '" type="button" aria-label="شيل من القائمة">✕</button></div>';
    }).join('');
    $app.innerHTML = '<div class="crumbs"><a href="#/">المواد</a></div>' +
      '<div class="hero"><h1>تحميلاتك</h1><p>' + (list.length ? num(list.length) + ' ملف فتحته' : 'لسه مفيش ملفات') + '</p></div>' +
      (list.length ? '<div class="dlist">' + rows + '</div><button class="dlclear" id="dlclear" type="button">فضّي القائمة</button>'
        : '<div class="empty">أي ملف بتفتحه من الحصة بيظهر هنا، عشان ترجعله بسرعة.</div>');
    Array.prototype.forEach.call(document.querySelectorAll('.dlx'), function (b) {
      b.onclick = function () {
        var l = getList('dr-dl'); l.splice(+b.getAttribute('data-i'), 1); setList('dr-dl', l); viewDownloads();
      };
    });
    var cl = document.getElementById('dlclear');
    if (cl) cl.onclick = function () { setList('dr-dl', []); viewDownloads(); };
  }

  function tInitials(name) {
    var n = String(name || '').replace(/^(أ\.|أ\/|د\.|د\/|م\.|م\/|مستر|Mr\.?|Ms\.?|Eng\.?)\s*/i, '').trim();
    var w = n.split(/\s+/).filter(Boolean);
    if (!w.length) return '؟';
    if (w.length === 1) return w[0].slice(0, 2);
    return w[0].charAt(0) + w[1].charAt(0);
  }
  function tHue(name) {
    var h = 0, str = String(name || '');
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }
  var PHOTOS = {};
  function loadPhotos() {
    return fetch('photos.json').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && typeof j === 'object') PHOTOS = j; })
      .catch(function () {});
  }
  function tAvatar(name, big, key) {
    var src = key ? PHOTOS[key] : null;
    var size = big ? 66 : 38;
    var ini = '<i class="tavi">' + esc(tInitials(name)) + '</i>';
    var img = src ? '<img src="' + esc(src) + '" alt="" width="' + size + '" height="' + size + '" loading="lazy" decoding="async" onerror="this.remove()">' : '';
    return '<span class="tav' + (big ? ' big' : '') + '" style="--h:' + tHue(name) + '" aria-label="' + esc(name) + '">' + ini + img + '</span>';
  }

  function viewSubject(si) {
    var s = DATA.subjects[si]; if (!s) return viewHome();
    var rows = s.teachers.map(function (t, ti) {
      var l = 0, cc = 0;
      t.chapters.forEach(function (c) { var n = visIdx(c.lessons).length; if (n) { cc++; l += n; } });
      return '<a class="row" href="#/t/' + si + '/' + ti + '">' +
        tAvatar(t.name, false, si + '/' + ti) +
        '<span class="rowt">' + esc(t.name) + '</span><span class="spacer"></span>' +
        '<span class="badge">' + num(cc) + ' باب · ' + num(l) + ' حصة</span></a>';
    }).join('');
    $app.innerHTML = '<div class="crumbs"><a href="#/">المواد</a></div>' +
      '<div class="hero"><h1>' + esc(s.name) + '</h1><p>' + num(s.tn) + ' معلم</p></div>' +
      '<div class="sechead"><h2>المعلمون</h2></div><div class="list">' + rows + '</div>';
  }

  function viewTeacher(si, ti) {
    var s = DATA.subjects[si]; if (!s) return viewHome();
    var t = s.teachers[ti]; if (!t) return viewSubject(si);
    var chaps = [];
    t.chapters.forEach(function (c, ci) { var n = visIdx(c.lessons).length; if (n) chaps.push({ c: c, ci: ci, n: n }); });
    var rows = chaps.map(function (x, pos) {
      return '<a class="row" href="#/c/' + si + '/' + ti + '/' + x.ci + '">' +
        '<span class="rownum">' + num(pos + 1) + '</span>' +
        '<span class="rowt">' + esc(x.c.name) + '</span><span class="spacer"></span>' +
        '<span class="badge">' + num(x.n) + ' حصة</span></a>';
    }).join('');
    $app.innerHTML = '<div class="crumbs"><a href="#/">المواد</a> · <a href="#/s/' + si + '">' + esc(s.name) + '</a></div>' +
      '<div class="hero thero">' + tAvatar(t.name, true, si + '/' + ti) + '<h1>' + esc(t.name) + '</h1><p>' + num(chaps.length) + ' باب</p></div>' +
      '<div class="list">' + rows + '</div>';
  }

  function isEmptyLesson(l) { return !(l.videos && l.videos.length) && !(l.files && l.files.length); }
  function visIdx(arr) {
    var out = [];
    for (var i = 0; i < arr.length; i++) if (!isEmptyLesson(arr[i])) out.push(i);
    return out;
  }

  function viewChapter(si, ti, ci) {
    var s = DATA.subjects[si]; if (!s) return viewHome();
    var t = s.teachers[ti]; if (!t) return viewSubject(si);
    var c = t.chapters[ci]; if (!c) return viewTeacher(si, ti);
    var vi = visIdx(c.lessons);
    var rows = vi.map(function (li, pos) {
      var l = c.lessons[li];
      return '<a class="row" href="#/l/' + si + '/' + ti + '/' + ci + '/' + li + '/0">' +
        '<span class="rownum">' + num(pos + 1) + '</span>' +
        '<span class="rowt">' + esc(l.title) + '</span><span class="spacer"></span>' +
        (l.videos.length ? '<span class="badge">' + num(l.videos.length) + ' فيديو</span>' : '') +
        (l.files.length ? '<span class="badge">' + num(l.files.length) + ' ملف</span>' : '') + '</a>';
    }).join('');
    $app.innerHTML = '<div class="crumbs"><a href="#/">المواد</a> · <a href="#/s/' + si + '">' + esc(s.name) + '</a> · <a href="#/t/' + si + '/' + ti + '">' + esc(t.name) + '</a></div>' +
      '<div class="hero"><h1>' + esc(c.name) + '</h1><p>' + num(vi.length) + ' حصة</p></div>' +
      '<div class="list">' + rows + '</div>';
  }

  function srcNote(kind) {
    if (kind === 'yt') return 'يوتيوب';
    if (kind === 'vm') return 'مشغّل vidmoly';
    if (kind === 'gd') return 'جوجل درايف';
    return 'مصدر خارجي';
  }

  function viewLesson(si, ti, ci, li, pi) {
    var s = DATA.subjects[si]; if (!s) return viewHome();
    var t = s.teachers[ti]; if (!t) return viewSubject(si);
    var c = t.chapters[ci]; if (!c) return viewTeacher(si, ti);
    var l = c.lessons[li]; if (!l) return viewChapter(si, ti, ci);
    var part = l.videos[pi] || l.videos[0] || null;
    PN.src = part ? srcNote(part.kind) : '';
    if (!isEmptyLesson(l)) {
      try { localStorage.setItem('dr-last', JSON.stringify({ href: '#/l/' + si + '/' + ti + '/' + ci + '/' + li + '/' + pi, title: s.name + ' · ' + (l.title || '') })); } catch (e) {}
    }
    PAGE_CACHE = {};
    try { var sk = 'dr-seen'; var seen = JSON.parse(localStorage.getItem(sk) || '[]'); var key = si + '/' + ti + '/' + ci + '/' + li; if (seen.indexOf(key) < 0) { seen.push(key); localStorage.setItem(sk, JSON.stringify(seen)); } } catch (e) {}

    var chips = l.videos.map(function (v, i) {
      return '<button class="pchip' + (i === pi ? ' on' : '') + '" data-i="' + i + '">' +
        '<span class="pn">' + num(i + 1) + '</span><span class="pl">' + esc(v.label || ('الجزء ' + (i + 1))) + '</span></button>';
    }).join('');

    var files = l.files.length ? l.files.map(function (f) {
      var ext = (f.mime || '').indexOf('pdf') > -1 ? 'PDF' : (f.mime || '').indexOf('image') > -1 ? 'IMG' : 'ملف';
      return '<a class="frow" href="' + esc(f.url) + '" target="_blank" rel="noopener">' +
        '<span class="fic">' + ext + '</span>' +
        '<span><span class="fn">' + esc(f.name) + '</span><br><span class="fsub">اضغط للتحميل أو العرض</span></span>' +
        '<span class="fdl">تحميل</span></a>';
    }).join('') : '<div class="empty">مفيش ملفات على الحصة دي.</div>';

    var player = part
      ? '<div class="player" id="pwrap"><div class="empty">بنجهّز المشغل…</div></div>'
      : (isEmptyLesson(l)
        ? '<div class="empty">الحصة دي لسه فاضية: مفيش فيها فيديو ولا ملفات. اختار حصة تانية من نفس الباب.</div>'
        : '<div class="empty">الحصة دي ملهاش فيديو مرفوع، بس فيها ملفات تحت.</div>');

    var vi2 = visIdx(c.lessons), at = vi2.indexOf(li);
    var pv = at > 0 ? vi2[at - 1] : -1;
    var nx = at > -1 && at < vi2.length - 1 ? vi2[at + 1] : -1;
    var prev = pv > -1 ? '<a href="#/l/' + si + '/' + ti + '/' + ci + '/' + pv + '/0">الحصة السابقة</a>' : '<a class="off">الحصة السابقة</a>';
    var next = nx > -1 ? '<a href="#/l/' + si + '/' + ti + '/' + ci + '/' + nx + '/0">الحصة التالية</a>' : '<a class="off">الحصة التالية</a>';

    $app.innerHTML =
      '<div class="crumbs"><a href="#/">المواد</a> · <a href="#/s/' + si + '">' + esc(s.name) + '</a> · <a href="#/t/' + si + '/' + ti + '">' + esc(t.name) + '</a> · <a href="#/c/' + si + '/' + ti + '/' + ci + '">' + esc(c.name) + '</a></div>' +
      player +
      '<div class="pnote" id="pnote">' + (part ? srcNote(part.kind) : '') + '</div>' +
      '<button class="focusbtn" id="focuslesson" type="button"><span class="fic">⏱</span><span>ذاكر بتركيز</span><span class="fgo" id="focustoday"></span></button>' +
      (chips ? '<div class="pchips">' + chips + '</div>' : '') +
      '<div class="ltop"><h1 class="ltitle">' + esc(l.title) + '</h1>' +
      '<button class="fav" id="fav" type="button" aria-label="حفظ الحصة">☆</button></div>' +
      '<div class="lmeta">' + esc(t.name) + ' · ' + esc(s.name) + ' · الحصة ' + num(li + 1) + ' من ' + num(c.lessons.length) + '</div>' +
      '<div class="sechead"><h2>الملفات</h2><span class="chip">' + num(l.files.length) + '</span></div>' +
      '<div class="flist">' + files + '</div>' +
      '<div class="nav">' + prev + next + '</div>';

    Array.prototype.forEach.call(document.querySelectorAll('.pchip'), function (b) {
      b.onclick = function () { location.hash = '#/l/' + si + '/' + ti + '/' + ci + '/' + li + '/' + b.getAttribute('data-i'); };
    });
    paintTimer();
    var favBtn = document.getElementById('fav');
    if (favBtn) {
      var favHref = '#/l/' + si + '/' + ti + '/' + ci + '/' + li + '/0';
      var favs = getList('dr-fav');
      var isFav = favs.some(function (x) { return x.href === favHref; });
      favBtn.textContent = isFav ? '★' : '☆';
      favBtn.className = 'fav' + (isFav ? ' on' : '');
      favBtn.onclick = function () {
        var list = getList('dr-fav');
        var at = -1;
        list.forEach(function (x, i) { if (x.href === favHref) at = i; });
        if (at > -1) { list.splice(at, 1); favBtn.textContent = '☆'; favBtn.className = 'fav'; }
        else { list.unshift({ href: favHref, title: l.title, sub: s.name }); favBtn.textContent = '★'; favBtn.className = 'fav on'; }
        setList('dr-fav', list);
        PAGE_CACHE = {};
      };
    }
    Array.prototype.forEach.call(document.querySelectorAll('.frow'), function (a) {
      a.addEventListener('click', function () {
        var rec = getList('dr-dl');
        rec = rec.filter(function (x) { return x.href !== a.getAttribute('href'); });
        rec.unshift({ href: a.getAttribute('href'), name: (a.querySelector('.fn') || {}).textContent || '', sub: s.name });
        setList('dr-dl', rec);
      }, { passive: true });
    });
    if (part) mountPlayer(part);
  }

  function embed(v) {
    if (v.kind === 'yt') {
      return 'https://www.youtube.com/embed/' + encodeURIComponent(String(v.url).split('/embed/')[1] || v.url) +
        '?rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    }
    if (v.kind === 'vm') return String(v.url).replace(/vidmoly\.(me|to)\//i, 'vidmoly.biz/');
    if (v.kind === 'gd') return 'https://drive.google.com/file/d/' + v.url + '/preview';
    return v.url;
  }

  /* ---------- player: iframe first, hls upgrade if the playlist loads ---------- */
  var QUAL = { mode: null, levels: [], levelsMeta: [], hls: null };
  var PN = { src: '', est: '' };
  var CAP = { play: false, seek: false, rate: false, qual: false, vol: false, full: true, ext: false };
  var TICK = null, HIDE_T = null;
  var HLS_CDN = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.Hls) return res();
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function vmId(url) { var m = String(url || '').match(/embed-([A-Za-z0-9]+)\.html/); return m ? m[1] : ''; }
  function setControls(show) {
    ['sbar', 'qbar', 'qnote'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = show ? '' : 'none';
    });
  }
  function overlay(msg, withRetry, part) {
    var w = document.getElementById('pwrap'); if (!w) return null;
    var o = document.getElementById('pov');
    if (!o) { o = document.createElement('div'); o.id = 'pov'; w.appendChild(o); }
    o.className = 'pov';
    o.innerHTML = '<span class="spinner"></span><span>' + esc(msg) + '</span>' +
      (withRetry ? '<button class="retry" id="pretry">جرّب تاني</button>' : '');
    if (withRetry) {
      document.getElementById('pretry').onclick = function () {
        var f = document.getElementById('pframe');
        if (f && part) f.src = embed(part) + (embed(part).indexOf('?') > -1 ? '&' : '?') + 'r=' + Date.now();
        overlay('بنجهّز الفيديو…', false, part);
        setTimeout(function () { var x = document.getElementById('pov'); if (x) x.remove(); }, 6000);
      };
    }
    return o;
  }
  function clearOverlay() { var o = document.getElementById('pov'); if (o) o.remove(); }

  function resolveVm(url) {
    var id = vmId(url);
    if (!id) return Promise.resolve(null);
    return fetch('https://vidmoly.biz/embed-' + id + '.html', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        if (!t) return null;
        var m = t.match(/https?:\/\/[^"'\\\s]+?\.m3u8[^"'\\\s]*/);
        return m ? m[0].replace(/\\\//g, '/') : null;
      })
      .catch(function () { return null; });
  }

  /* ---------- custom control bar: only controls this player can really drive ---------- */
  function fmtT(t) {
    t = Math.max(0, Math.floor(t || 0));
    var m = Math.floor(t / 60), r = t % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function ytOk() { return QUAL.mode === 'yt' && YT_PLAYER && YT_READY; }
  function pvEl() { return document.getElementById('pv'); }
  function isPlaying() {
    var v = pvEl();
    if (v) return !v.paused && !v.ended;
    if (ytOk()) { try { return YT_PLAYER.getPlayerState() === 1; } catch (e) { return false; } }
    return false;
  }
  function durOf() {
    var v = pvEl();
    if (v) return v.duration || 0;
    if (ytOk()) { try { return YT_PLAYER.getDuration() || 0; } catch (e) { return 0; } }
    return 0;
  }
  function curOf() {
    var v = pvEl();
    if (v) return v.currentTime || 0;
    if (ytOk()) { try { return YT_PLAYER.getCurrentTime() || 0; } catch (e) { return 0; } }
    return 0;
  }
  function seekTo(t) {
    var v = pvEl(), d = durOf();
    if (v) { if (v.duration) v.currentTime = Math.min(Math.max(0, t), v.duration); paint(); return; }
    if (ytOk()) { try { YT_PLAYER.seekTo(Math.min(Math.max(0, t), d || t), true); } catch (e) {} }
  }
  function togglePlay() {
    var v = pvEl();
    if (v) { if (v.paused) v.play(); else v.pause(); return; }
    if (ytOk()) {
      try { if (YT_PLAYER.getPlayerState() === 1) YT_PLAYER.pauseVideo(); else YT_PLAYER.playVideo(); } catch (e) {}
    }
  }
  function fullToggle() {
    var w = document.getElementById('pwrap'); if (!w) return;
    var d = document;
    if (!d.fullscreenElement && !d.webkitFullscreenElement) {
      var fn = w.requestFullscreen || w.webkitRequestFullscreen;
      if (fn) { var r = fn.call(w); if (r && r.catch) r.catch(function () {}); }
    } else {
      var ex = d.exitFullscreen || d.webkitExitFullscreen;
      if (ex) { var q = ex.call(d); if (q && q.catch) q.catch(function () {}); }
    }
  }
  function showBar() {
    var b = document.getElementById('pctl'); if (!b) return;
    b.classList.remove('hide');
    clearTimeout(HIDE_T);
    if (isPlaying()) HIDE_T = setTimeout(function () { var x = document.getElementById('pctl'); if (x) x.classList.add('hide'); }, 2800);
  }
  function paint() {
    var d = durOf(), c = curOf(), p = d ? (c / d) : 0;
    var pr = document.getElementById('prog'), kn = document.getElementById('knob'),
        bf = document.getElementById('buf'), tm = document.getElementById('ctime'), pb = document.getElementById('cbPlay');
    if (pr) pr.style.width = (p * 100).toFixed(2) + '%';
    if (kn) kn.style.left = (p * 100).toFixed(2) + '%';
    if (tm) tm.textContent = fmtT(c) + (d ? ' / ' + fmtT(d) : '');
    if (pb) {
      var on = isPlaying();
      pb.innerHTML = on ? ICON.pause : ICON.play;
      pb.setAttribute('aria-label', on ? 'إيقاف مؤقت' : 'تشغيل');
    }
    var v = pvEl();
    if (bf && v) {
      var bv = 0;
      try { if (v.buffered.length) bv = v.buffered.end(v.buffered.length - 1) / (v.duration || 1); } catch (e) {}
      bf.style.width = (bv * 100).toFixed(2) + '%';
    }
    var mb = document.getElementById('cbMute');
    if (mb && v) mb.textContent = (v.muted || !v.volume) ? '🔇' : '🔊';
  }
  function setRate(r) {
    PREFS.rate = r; savePrefs();
    var v = pvEl();
    if (v) { v.playbackRate = r; try { v.preservesPitch = true; v.mozPreservesPitch = true; } catch (e) {} }
    if (ytOk()) { try { YT_PLAYER.setPlaybackRate(r, true); } catch (e) {} }
    var rb = document.getElementById('cbRate'); if (rb) rb.textContent = r + '×';
  }
  function qualItems() {
    var out = [];
    if (QUAL.mode === 'hls' && QUAL.levelsMeta.length) {
      QUAL.levelsMeta.slice().sort(function (a, b) { return b.height - a.height; }).forEach(function (l) {
        out.push({ label: l.height + 'p', on: QUAL.hls && QUAL.hls.currentLevel === l.i, fn: function () {
          if (!QUAL.hls) return;
          QUAL.hls.currentLevel = l.i;
          QUAL.curLabel = l.height + 'p';
          var qc = document.getElementById('cbQual'); if (qc) qc.textContent = QUAL.curLabel;
          var vv = pvEl(); if (vv && vv.duration) showTotal(l.bitrate, vv.duration);
        } });
      });
      out.push({ label: 'تلقائي', on: QUAL.hls && QUAL.hls.currentLevel === -1, fn: function () {
        if (QUAL.hls) QUAL.hls.currentLevel = -1;
      } });
    } else if (ytOk()) {
      var lv = [];
      try { lv = YT_PLAYER.getAvailableQualityLevels() || []; } catch (e) {}
      lv.forEach(function (q) {
        out.push({ label: String(q), on: false, fn: function () { try { YT_PLAYER.setPlaybackQuality(q); } catch (e) {} } });
      });
    }
    return out;
  }
  function pop(items) {
    var pp = document.getElementById('cpop'); if (!pp || !items.length) return;
    if (pp.classList.contains('on')) { pp.classList.remove('on'); pp.innerHTML = ''; return; }
    pp.innerHTML = items.map(function (it, i) {
      return '<button class="cpi' + (it.on ? ' on' : '') + '" data-i="' + i + '" type="button">' + esc(it.label) + '</button>';
    }).join('');
    pp.classList.add('on');
    Array.prototype.forEach.call(pp.querySelectorAll('.cpi'), function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        items[+b.getAttribute('data-i')].fn();
        pp.classList.remove('on'); pp.innerHTML = '';
      };
    });
  }
  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="7" y="5" width="3.4" height="14" rx="1.1" fill="currentColor"/><rect x="13.6" y="5" width="3.4" height="14" rx="1.1" fill="currentColor"/></svg>',
    full: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M11 5H5v14h14v-6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function buildBar(part) {
    var w = document.getElementById('pwrap'); if (!w) return;
    var old = document.getElementById('pctl'); if (old) old.remove();
    var extUrl = part ? embed(part) : '';
    var h = '<div class="pctl" id="pctl">';
    if (CAP.seek) h += '<div class="scrub" id="scrub"><div class="buf" id="buf"></div><div class="prog" id="prog"></div><div class="knob" id="knob"></div></div>';
    h += '<div class="crow">';
    if (CAP.play) h += '<button class="cb" id="cbPlay" type="button" aria-label="تشغيل">' + ICON.play + '</button>';
    if (CAP.seek) h += '<span class="ctime" id="ctime">0:00</span>';
    else h += '<span class="ctime">مشغّل خارجي</span>';
    h += '<span class="csp"></span>';
    if (CAP.rate) h += '<button class="cb chip" id="cbRate" type="button">' + PREFS.rate + '×</button>';
    if (CAP.qual) h += '<button class="cb chip" id="cbQual" type="button">' + (QUAL.curLabel || 'الجودة') + '</button>';
    if (CAP.ext && extUrl) h += '<a class="cb" id="cbExt" href="' + esc(extUrl) + '" target="_blank" rel="noopener" aria-label="افتح في نافذة">' + ICON.ext + '</a>';
    if (CAP.full) h += '<button class="cb" id="cbFull" type="button" aria-label="شاشة كاملة">' + ICON.full + '</button>';
    h += '</div><div class="cpop" id="cpop"></div></div>';
    w.insertAdjacentHTML('beforeend', h);

    var pb = document.getElementById('cbPlay'); if (pb) pb.onclick = function (e) { e.stopPropagation(); togglePlay(); showBar(); };
    var fb = document.getElementById('cbFull'); if (fb) fb.onclick = function (e) { e.stopPropagation(); fullToggle(); };
    var rb = document.getElementById('cbRate'); if (rb) rb.onclick = function (e) {
      e.stopPropagation();
      pop(RATES.map(function (r) { return { label: r + '×', on: PREFS.rate === r, fn: function () { setRate(r); } }; }));
    };
    var qb = document.getElementById('cbQual'); if (qb) qb.onclick = function (e) { e.stopPropagation(); pop(qualItems()); };

    var sc = document.getElementById('scrub');
    if (sc) {
      var dragging = false;
      var frac = function (ev) {
        var r = sc.getBoundingClientRect();
        return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      };
      var preview = function (f) {
        var pr = document.getElementById('prog'), kn = document.getElementById('knob'), tm = document.getElementById('ctime');
        if (pr) pr.style.width = (f * 100).toFixed(2) + '%';
        if (kn) kn.style.left = (f * 100).toFixed(2) + '%';
        if (tm) tm.textContent = fmtT(f * durOf()) + (durOf() ? ' / ' + fmtT(durOf()) : '');
      };
      sc.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); dragging = true;
        try { sc.setPointerCapture(ev.pointerId); } catch (e) {}
        showBar(); preview(frac(ev));
      });
      sc.addEventListener('pointermove', function (ev) { if (dragging) preview(frac(ev)); });
      sc.addEventListener('pointerup', function (ev) {
        if (!dragging) return;
        dragging = false;
        var d = durOf();
        if (d) seekTo(frac(ev) * d);
        showBar();
      });
      sc.addEventListener('pointercancel', function () { dragging = false; });
    }
    if (!w.__barTap) {
      w.__barTap = true;
      w.addEventListener('pointermove', function () { if (CAP.play || CAP.seek) showBar(); }, { passive: true });
    }
    if (TICK) clearInterval(TICK);
    TICK = setInterval(function () {
      if (!document.getElementById('pctl')) { clearInterval(TICK); TICK = null; return; }
      paint();
    }, 350);
    paint();
  }

  function mountPlayer(part) {
    QUAL = { mode: null, levels: [], levelsMeta: [], hls: null };
    var w = document.getElementById('pwrap');
    if (!w) return;
    if (part.kind === 'yt') { ytPlayer(part); return; }
    if (part.kind !== 'vm') { plainIframe(part); return; }

    // 1) the iframe goes up immediately: it is the path that always loads
    w.innerHTML = '<iframe id="pframe" src="' + esc(embed(part)) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    CAP = { play: false, seek: false, rate: false, qual: false, vol: false, full: true, ext: true };
    buildBar(part);
    overlay('بنجهّز الفيديو…', false, part);
    setTimeout(function () { if (QUAL.mode === null) clearOverlay(); }, 3500);

    // 2) hls may take over, but only if the playlist really loads, inside 4s
    var decided = false;
    var budget = setTimeout(function () { decided = true; }, 4000);
    resolveVm(part.url).then(function (m3u8) {
      if (!m3u8 || decided) return null;
      return loadScript(HLS_CDN).then(function () {
        if (decided || !window.Hls || !window.Hls.isSupported()) return null;
        return fetch(m3u8).then(function (r) { return r.ok ? r.text() : null; })
          .then(function (txt) {
            if (!txt || txt.indexOf('#EXTM3U') !== 0 || decided) return null;
            decided = true; clearTimeout(budget);
            upgradeToHls(m3u8, part);
          });
      });
    }).catch(function () { decided = true; });
  }

  function upgradeToHls(m3u8, part) {
    var w = document.getElementById('pwrap'); if (!w) return;
    var v = document.createElement('video');
    v.id = 'pv'; v.controls = false; v.playsInline = true; v.setAttribute('playsinline', '');
    v.preload = 'metadata';
    v.style.width = '100%'; v.style.height = '100%'; v.style.background = '#000';
    w.innerHTML = ''; w.appendChild(v);
    CAP = { play: true, seek: true, rate: true, qual: false, vol: false, full: true, ext: false };
    buildBar(part);
    v.addEventListener('play', function () { paint(); showBar(); });
    v.addEventListener('pause', function () { paint(); showBar(); });
    v.addEventListener('volumechange', paint);
    v.addEventListener('ended', function () { paint(); showBar(); });
    v.addEventListener('click', function () { if (v.paused) v.play(); else v.pause(); });
    var hls = new window.Hls({ startLevel: -1, maxBufferLength: 20, maxMaxBufferLength: 40 });
    QUAL.hls = hls; QUAL.mode = 'hls';
    hls.loadSource(m3u8); hls.attachMedia(v);
    v.playbackRate = PREFS.rate;
    hls.on(window.Hls.Events.MANIFEST_PARSED, function (e, data) {
      var lv = (data.levels || []).map(function (l, i) { return { i: i, height: l.height, bitrate: l.bitrate }; })
        .filter(function (l) { return l.height; }).sort(function (a, b) { return a.height - b.height; });
      QUAL.levelsMeta = lv; QUAL.levels = lv.map(function (l) { return l.height; });
      if (lv.length) { hls.startLevel = 0; hls.currentLevel = 0; }
      CAP.qual = lv.length > 0;
      QUAL.curLabel = lv.length ? (lv[0].height + 'p') : 'الجودة';
      buildBar(part);
      showBar();
      showEstimate(lv[0]);
      v.addEventListener('loadedmetadata', function () { showTotal(lv[0] && lv[0].bitrate, v.duration); });
    });
    hls.on(window.Hls.Events.ERROR, function (e, d) {
      if (d && d.fatal) { plainIframe(part); }
    });
  }

  function plainIframe(part) {
    var w = document.getElementById('pwrap'); if (!w) return;
    QUAL.mode = null;
    w.innerHTML = '<iframe id="pframe" src="' + esc(embed(part)) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    CAP = { play: false, seek: false, rate: false, qual: false, vol: false, full: true, ext: true };
    buildBar(part);
    clearOverlay();
  }

  function ytPlayer(part) {
    var w = document.getElementById('pwrap'); if (!w) return;
    w.innerHTML = '<iframe id="pframe" src="' + esc(embed(part)) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    QUAL.mode = 'yt';
    YT_READY = false; YT_PLAYER = null;
    CAP = { play: false, seek: false, rate: false, qual: false, vol: false, full: true, ext: true };
    buildBar(part);
    var ytLevels = function () { try { return (YT_PLAYER.getAvailableQualityLevels() || []); } catch (e) { return []; } };
    var ready = function () {
      try {
        YT_PLAYER = new window.YT.Player('pframe', { events: {
          onReady: function () {
            YT_READY = true;
            CAP = { play: true, seek: true, rate: true, qual: ytLevels().length > 0, vol: false, full: true, ext: true };
            buildBar(part); showBar(); paint();
          },
          onStateChange: function (e) {
            if (!CAP.qual && ytLevels().length) {
              CAP.qual = true;
              buildBar(part); showBar();
            }
            paint();
          }
        } });
      } catch (e) {}
    };
    if (window.YT && window.YT.Player) ready();
    else if (!window.__ytApi) {
      window.__ytApi = true;
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s); window.onYouTubeIframeAPIReady = ready;
    } else setTimeout(ready, 400);
  }

  var RATES = [0.75, 1, 1.25, 1.5, 2, 2.5, 3];
  function pnoteSet() {
    var n = document.getElementById('pnote'); if (!n) return;
    n.textContent = [PN.src, PN.est].filter(Boolean).join(' · ');
  }
  function showTotal(bitrate, duration) {
    if (!bitrate || !duration) return;
    PN.est = 'الفيديو كله ≈ ' + (bitrate * duration / 8 / 1048576).toFixed(0) + ' ميجا على ' + Math.round(bitrate / 1000) + ' kbps';
    pnoteSet();
  }
  function nearestLabel(h) { return LEVELS.reduce(function (a, b) { return Math.abs(b.p - h) < Math.abs(a.p - h) ? b : a; }).p; }
  function showEstimate(lv) {
    if (!lv) return;
    if (lv.bitrate) {
      var m = lv.bitrate * 60 / 8 / 1048576;
      PN.est = lv.height + 'p من المصدر · ≈ ' + m.toFixed(1) + ' ميجا/دقيقة · ' + (m * 60).toFixed(0) + ' ميجا/ساعة';
    } else { PN.est = lv.height + 'p'; }
    pnoteSet();
  }
  function setQuality(L) {
    if (QUAL.mode === 'yt') {
      if (YT_PLAYER && YT_READY) YT_PLAYER.setPlaybackQuality(L.yt);
      return;
    }
    if (QUAL.mode === 'hls' && QUAL.hls && QUAL.levelsMeta.length) {
      var meta = QUAL.levelsMeta.reduce(function (a, b) { return Math.abs(b.height - L.p) < Math.abs(a.height - L.p) ? b : a; });
      QUAL.hls.currentLevel = meta.i;
      showEstimate(meta);
      var vv = document.getElementById('pv');
      if (vv && vv.duration) showTotal(meta.bitrate, vv.duration);
    }
  }

  /* ---------- router ---------- */

  /* ---------- search ---------- */
  function fetchAll(cb) {
    Promise.all(DATA.subjects.map(function (_, i) { return prefetch(i); })).then(function () { if (cb) cb(); });
  }
  function openSearch() {
    var old = document.getElementById('sfind'); if (old) old.remove();
    var d = document.createElement('div');
    d.id = 'sfind'; d.className = 'sfind';
    d.innerHTML = '<div class="sfbox"><input id="sfq" type="search" placeholder="ابحث عن حصة أو ملف…" autocomplete="off" enterkeyhint="search"><button id="sfx" class="iconbtn" type="button" aria-label="إغلاق">✕</button></div><div id="sfres" class="sfres"></div>';
    document.body.appendChild(d);
    var q = document.getElementById('sfq'), res = document.getElementById('sfres');
    document.getElementById('sfx').onclick = function () { d.remove(); };
    function render() {
      var term = (q.value || '').trim();
      if (term.length < 2) { res.innerHTML = '<div class="sfhint">اكتب حرفين على الأقل</div>'; return; }
      var out = [], n = 0;
      DATA.subjects.forEach(function (s, si) {
        (s.teachers || []).forEach(function (t, ti) {
          t.chapters.forEach(function (c, ci) {
            c.lessons.forEach(function (l, li) {
              if (isEmptyLesson(l)) return;
              var href = '#/l/' + si + '/' + ti + '/' + ci + '/' + li + '/0';
              if ((l.title || '').indexOf(term) > -1) {
                n++;
                if (out.length < 40) out.push('<a class="sfrow" href="' + href + '"><span class="sft">' + esc(l.title) + '</span><span class="sfm">' + esc(s.name) + ' · ' + esc(t.name) + '</span></a>');
              }
              (l.files || []).forEach(function (f) {
                if ((f.name || '').indexOf(term) > -1) {
                  n++;
                  if (out.length < 40) out.push('<a class="sfrow" href="' + href + '"><span class="sft">' + esc(f.name) + '</span><span class="sfm">ملف · ' + esc(s.name) + '</span></a>');
                }
              });
            });
          });
        });
      });
      res.innerHTML = n ? out.join('') : '<div class="sfhint">مفيش نتايج</div>';
    }
    q.oninput = render; render(); q.focus();
    res.addEventListener('click', function (e) { if (e.target.closest('a')) d.remove(); });
    fetchAll(render);
  }

  var routeBack = document.getElementById('route-back');
  var lastRouteHash = null;
  function updateRouteBack(h) {
    var hash = location.hash || '#/';
    var state = history.state;
    if (!state || state.drosiRoute !== hash) {
      state = Object.assign({}, state, { drosiRoute: hash, drosiPrevious: lastRouteHash });
      try { history.replaceState(state, ''); } catch (e) { state = null; }
    }
    lastRouteHash = hash;
    if (!routeBack) return;
    var parent = null;
    if (h[0] === 's' || h[0] === 'dl') parent = '#/';
    if (h[0] === 't' && h[1] != null) parent = '#/s/' + h[1];
    if (h[0] === 'c' && h[2] != null) parent = '#/t/' + h[1] + '/' + h[2];
    if (h[0] === 'l' && h[3] != null) parent = '#/c/' + h[1] + '/' + h[2] + '/' + h[3];
    routeBack.closest('nav').hidden = !parent;
    routeBack.hidden = !parent;
    if (parent) routeBack.setAttribute('href', state && state.drosiPrevious ? state.drosiPrevious : parent);
  }
  if (routeBack) routeBack.addEventListener('click', function (ev) {
    if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    var state = history.state;
    if (state && state.drosiRoute === (location.hash || '#/') && state.drosiPrevious) {
      ev.preventDefault();
      history.back();
    }
  });

  function route() {
    var h = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    updateRouteBack(h);
    var key = h.join('/');
    window.scrollTo(0, 0);
    if (PAGE_CACHE[key]) { $app.innerHTML = PAGE_CACHE[key]; if (!h.length) { bindPrefetch(); refreshResume(); syncAppearance(); } return; }
    if (!h.length) { viewHome(); PAGE_CACHE[key] = $app.innerHTML; bindPrefetch(); return; }
    var k = h[0];
    function keep() { PAGE_CACHE[key] = $app.innerHTML; }
    if (k === 's') return ensureSubject(+h[1], function () { viewSubject(+h[1]); keep(); });
    if (k === 't') return ensureSubject(+h[1], function () { viewTeacher(+h[1], +h[2]); keep(); });
    if (k === 'c') return ensureSubject(+h[1], function () { viewChapter(+h[1], +h[2], +h[3]); keep(); });
    if (k === 'l') return ensureSubject(+h[1], function () { viewLesson(+h[1], +h[2], +h[3], +h[4], h[5] != null ? +h[5] : 0); });
    if (k === 'dl') { viewDownloads(); return; }
    viewHome(); PAGE_CACHE[key] = $app.innerHTML; bindPrefetch();
  }
  function bindPrefetch() {
    Array.prototype.forEach.call(document.querySelectorAll('.srow'), function (a) {
      var i = +a.getAttribute('data-i');
      if (isNaN(i)) return;
      a.addEventListener('mouseenter', function () { prefetch(i); }, { passive: true });
      a.addEventListener('touchstart', function () { prefetch(i); }, { passive: true });
      a.addEventListener('focus', function () { prefetch(i); });
    });
  }

  /* ---------- first run wizard ---------- */
  function wizDone() { try { return localStorage.getItem('dr-wiz') === '1'; } catch (e) { return true; } }
  function wizClose() { try { localStorage.setItem('dr-wiz', '1'); } catch (e) {} var w = document.getElementById('wiz'); if (w) w.remove(); }
  function showWizard() {
    if (document.getElementById('wiz')) return;
    var step = 0, pickTheme = PREFS.theme;
    var d = document.createElement('div');
    d.id = 'wiz'; d.className = 'wiz';
    document.body.appendChild(d);
    function render() {
      var body;
      if (step === 0) {
        body = '<div class="wz-eye">دروسي</div>' +
          '<h2 class="wz-h">أهلاً بيك</h2>' +
          '<p class="wz-p">حصص وملفات الصف الثالث الثانوي كلها في مكان واحد. أسرع، وأهدى، ومن غير إعلانات.</p>' +
          '<div class="wz-acts"><button class="wz-main" data-go="1" type="button">يلا نبدأ</button></div>' +
          '<button class="wz-skip" data-skip="1" type="button">خليني أتفرج الأول</button>';
      } else if (step === 1) {
        body = '<div class="wz-eye">خطوة ١ من ٢</div>' +
          '<h2 class="wz-h">اختار شكل الموقع</h2>' +
          '<p class="wz-p">تقدر تغيّره في أي وقت من المظهر والخط في الصفحة الرئيسية.</p>' +
          '<div class="wz-themes">' + THEMES.map(function (t) {
            return '<button class="wz-th' + (pickTheme === t[0] ? ' on' : '') + '" data-th="' + t[0] + '" type="button">' +
              '<span class="wz-sw" data-sw="' + t[0] + '"></span><span class="wz-tn">' + t[1] + '</span></button>';
          }).join('') + '</div>' +
          '<div class="wz-acts"><button class="wz-ghost" data-back="1" type="button">رجوع</button>' +
          '<button class="wz-main" data-go="2" type="button">التالي</button></div>';
      } else {
        body = '<div class="wz-eye">خطوة ٢ من ٢</div>' +
          '<h2 class="wz-h">ابدأ بمادة</h2>' +
          '<div class="wz-subs">' + DATA.subjects.map(function (s, i) {
            return '<button class="wz-sub" data-sub="' + i + '" type="button"><span class="wz-sn">' + esc(s.name) + '</span>' +
              '<span class="wz-sm">' + num(s.tn) + ' معلم · ' + num(s.ln) + ' حصة</span></button>';
          }).join('') + '</div>' +
          '<div class="wz-acts"><button class="wz-ghost" data-back="1" type="button">رجوع</button></div>';
      }
      d.innerHTML = '<div class="wz-card">' + body + '</div>';
      var go = d.querySelector('[data-go]');
      if (go) go.onclick = function () { step = +go.getAttribute('data-go'); render(); };
      var bk = d.querySelector('[data-back]');
      if (bk) bk.onclick = function () { step = Math.max(0, step - 1); render(); };
      var sk = d.querySelector('[data-skip]');
      if (sk) sk.onclick = function () { wizClose(); };
      Array.prototype.forEach.call(d.querySelectorAll('[data-th]'), function (b) {
        b.onclick = function () {
          pickTheme = b.getAttribute('data-th');
          PREFS.theme = pickTheme; savePrefs(); applyPrefs();
          Array.prototype.forEach.call(d.querySelectorAll('.wz-th'), function (x) { x.classList.remove('on'); });
          b.classList.add('on');
        };
      });
      Array.prototype.forEach.call(d.querySelectorAll('[data-sub]'), function (b) {
        b.onclick = function () {
          var i = +b.getAttribute('data-sub');
          wizClose();
          location.hash = '#/s/' + i;
        };
      });
    }
    render();
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#focushome,#focuslesson') : null;
    if (t) { e.preventDefault(); openTimer(); return; }
    var option = e.target && e.target.closest ? e.target.closest('[data-appearance-theme],[data-appearance-font]') : null;
    if (option) {
      var theme = option.getAttribute('data-appearance-theme'), font = option.getAttribute('data-appearance-font');
      if (theme && THEMES.some(function (t) { return t[0] === theme; })) {
        PREFS.theme = theme;
        var url = new URL(location.href);
        if (url.searchParams.has('look')) { url.searchParams.delete('look'); history.replaceState(history.state, '', url.href); }
      }
      if (font && FONTS.some(function (f) { return f[0] === font; })) PREFS.font = font;
      savePrefs(); applyPrefs(); syncAppearance(); return;
    }
    var action = e.target && e.target.closest ? e.target.closest('[data-home-jump],[data-home-search]') : null;
    if (!action) return;
    if (action.hasAttribute('data-home-search')) { openSearch(); return; }
    var title = document.getElementById('catalog-title');
    if (title) {
      title.focus({ preventScroll: true });
      title.parentElement.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });
  window.addEventListener('hashchange', route);

  load().then(function () {
    sortSubjects();
    loadPhotos().then(function () { route(); });
    if (!wizDone()) setTimeout(showWizard, 500);
  }).catch(function () {
    $app.innerHTML = '<div class="empty">مش قادر أحمّل المحتوى. <a href="" onclick="location.reload();return false">جرّب تحديث الصفحة</a></div>';
  });
})();
