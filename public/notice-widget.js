/* notice-widget.js — версия v6.1. Подключение:
     <script src="https://адрес-сервера/notice-widget.js?v=6"></script>
   Что нового в v6.1:
     1) пока на странице щит или видео — опрос сервера каждые 2 секунды,
        картинка и музыка уходят за 2 секунды после снятия;
     2) когда всё открыто — опрос спокойный, раз в 10 секунд;
     3) заглушка сервера перезагружается сама — сайт открывается сам.
   Основные задачи те же:
     1) сбор данных гостя (устройство, сеть, батарея, VPN-признаки)
        и отправка на сервер (/api/track);
     2) показ уведомлений: фото-щит, баннер, видео-щит, музыка;
     3) при снятии объявления убирает ВСЁ — сайт открывается сам.
*/

(function () {
  'use strict';
  if (window.__fdWidgetV6) return;
  window.__fdWidgetV4 = true;
  window.__fdWidgetV5 = true;
  window.__fdWidgetV6 = true;

  var BASE = 'https://freshdelivery-server.onrender.com';

  function rm(id) {
    var el = document.getElementById(id);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  /* ---------- ГОСТЬ: ID, отпечаток, мягкий ID ---------- */
  function genId() { return 'vmx' + Math.random().toString(36).slice(2, 16); }

  var uid = '';
  try {
    uid = localStorage.getItem('fd_uid') || '';
    if (!uid) { uid = genId(); localStorage.setItem('fd_uid', uid); }
  } catch (e) { uid = genId(); }

  var soft = '';
  try {
    soft = localStorage.getItem('fd_soft') || '';
    if (!soft) {
      soft = 'S-' + Math.random().toString(36).slice(2, 9).toUpperCase();
      localStorage.setItem('fd_soft', soft);
    }
  } catch (e) {}

  function makeFp() {
    try {
      var parts = [
        navigator.userAgent || '', navigator.language || '',
        screen.width + 'x' + screen.height,
        screen.colorDepth || 0,
        (new Date()).getTimezoneOffset(),
        navigator.hardwareConcurrency || 0,
        navigator.deviceMemory || 0,
        navigator.maxTouchPoints || 0
      ];
      try {
        var c = document.createElement('canvas');
        var ctx = c.getContext('2d');
        ctx.textBaseline = 'top';
        ctx.font = '14px Arial';
        ctx.fillStyle = '#f60';
        ctx.fillRect(0, 0, 62, 20);
        ctx.fillStyle = '#069';
        ctx.fillText('freshdelivery,fp<canvas>1.1', 2, 15);
        parts.push(c.toDataURL().slice(-80));
      } catch (e) {}
      var s = parts.join('|'), h = 0;
      for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
      return 'FP-' + Math.abs(h).toString(36).toUpperCase() +
        Math.abs((h % 99991) * 31).toString(36).toUpperCase();
    } catch (e) { return ''; }
  }
  var fp = makeFp();

  /* ---------- СБОР ДАННЫХ ОБ УСТРОЙСТВЕ ---------- */
  function detectOS() {
    var ua = navigator.userAgent || '', plat = navigator.platform || '';
    var m = ua.match(/Windows NT ([\d.]+)/);
    if (m) {
      var ver = ({ '10.0': '10 · 2004', '6.3': '8.1', '6.2': '8', '6.1': '7' })[m[1]] || m[1];
      var bits = (ua.indexOf('WOW64') !== -1 || ua.indexOf('Win64') !== -1) ? '64-бит' : '32-бит';
      return 'Windows · ' + bits + ' · Windows ' + ver;
    }
    if (/Android/.test(ua)) { var av = ua.match(/Android ([\d.]+)/); return 'Android' + (av ? ' · ' + av[1] : ''); }
    if (/iPhone|iPad|iPod/.test(ua)) { var iv = ua.match(/OS (\d+_\d+)/); return 'iOS' + (iv ? ' · ' + iv[1].replace('_', '.') : ''); }
    if (/Mac OS X/.test(ua)) { var mv = ua.match(/Mac OS X ([\d_]+)/); return 'macOS' + (mv ? ' · ' + mv[1].replace(/_/g, '.') : ''); }
    if (/Linux/.test(plat) || /Linux/.test(ua)) return 'Linux';
    return plat || '—';
  }
  function detectBrowser() {
    var ua = navigator.userAgent || '';
    function ver(re) { var m = ua.match(re); return m ? m[1] : ''; }
    if (/YaBrowser/.test(ua)) return 'Yandex ' + ver(/YaBrowser\/([\d.]+)/);
    if (/Edg\//.test(ua)) return 'Edge ' + ver(/Edg\/([\d.]+)/);
    if (/OPR\/|Opera/.test(ua)) return 'Opera ' + (ver(/OPR\/([\d.]+)/) || '');
    if (/Firefox\//.test(ua)) return 'Firefox ' + ver(/Firefox\/([\d.]+)/);
    if (/Chrome\//.test(ua)) return 'Chrome ' + ver(/Chrome\/([\d.]+)/);
    if (/Safari\//.test(ua)) return 'Safari ' + ver(/Version\/([\d.]+)/);
    return '—';
  }
  function deviceModel() {
    var ua = navigator.userAgent || '';
    var touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
    var cores = navigator.hardwareConcurrency || 0;
    var mem = navigator.deviceMemory || 0;
    var im = ua.match(/(iPhone|iPad|iPod)/);
    if (im) return im[1] + (cores ? ' · ' + cores + ' ядер' : '');
    var am = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build|\))/);
    if (am && touch) {
      var name = am[1].trim().replace(/\s*RU\)?$/i, '');
      return (name || 'Смартфон') + (cores ? ' · ' + cores + ' ядер' : '');
    }
    return (touch ? 'Планшет' : 'Компьютер') +
      (cores ? ' · ' + cores + ' ядер' : '') +
      (mem ? ' · ≈' + mem + ' ГБ ОЗУ' : '');
  }
  function netInfo() {
    try {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) return '';
      var t = { 'slow-2g': 'очень медленный', '2g': 'медленный', '3g': '3G / средний', '4g': '4G / быстрый' }[c.effectiveType] || c.effectiveType || '';
      var d = c.downlink ? ' · ≈' + c.downlink + ' Мбит/с' : '';
      return t ? t + d : '';
    } catch (e) { return ''; }
  }
  function gpuInfo() {
    try {
      var c = document.createElement('canvas').getContext('webgl') ||
              document.createElement('canvas').getContext('experimental-webgl');
      if (!c) return '';
      var e = c.getExtension('WEBGL_debug_renderer_info');
      if (!e) return '';
      return c.getParameter(e.UNMASKED_RENDERER_WEBGL) || '';
    } catch (e) { return ''; }
  }
  function adblockInfo() {
    try {
      var d = document.createElement('div');
      d.className = 'adsbox ad ads adsbygoogle pub_300x250';
      d.style.cssText = 'position:absolute;left:-9999px;height:1px;width:1px;';
      document.body.appendChild(d);
      var blocked = d.offsetHeight === 0 || getComputedStyle(d).display === 'none';
      document.body.removeChild(d);
      return blocked ? 'Обнаружен' : 'Не обнаружен';
    } catch (e) { return ''; }
  }
  function notifPerm() {
    try {
      if (typeof Notification === 'undefined') return '';
      var map = { granted: 'разрешены', denied: 'запрещены', default: 'не спрашивали' };
      return 'Уведомления: ' + (map[Notification.permission] || Notification.permission);
    } catch (e) { return ''; }
  }
  function tzName() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }
  function browserCountry() {
    try {
      var l = navigator.language || '';
      var p = l.split('-');
      return (p[1] || p[0] || '').toUpperCase();
    } catch (e) { return ''; }
  }
  function langLine() {
    try {
      var off = (new Date()).getTimezoneOffset();
      var sign = off <= 0 ? 'UTC+' : 'UTC-';
      var tzoStr = sign + (Math.abs(off) / 60);
      var tz = tzName();
      return (navigator.language || '') + (tz ? ' · пояс ' + tz + ' (' + tzoStr + ')' : '');
    } catch (e) { return navigator.language || ''; }
  }
  function touchInfo() {
    var touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
    return touch ? 'Сенсорный экран' : 'Без сенсора (мышь)';
  }
  function orientInfo() {
    try {
      var o = screen.orientation || {};
      return (o.type || '').indexOf('portrait') !== -1 ? 'вертикально' : 'горизонтально';
    } catch (e) { return ''; }
  }
  function webrtcInfo(cb) {
    try {
      var P = window.RTCPeerConnection || window.webkitRTCPeerConnection;
      if (!P) { cb('', ''); return; }
      var pc = new P({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      var done = false;
      try { pc.createDataChannel('x'); } catch (e) {}
      pc.onicecandidate = function (ev) {
        if (done) return;
        if (!ev.candidate) return;
        var m = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/.exec(ev.candidate.candidate);
        if (m && !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(m[1])) {
          done = true;
          cb(m[1], m[1].replace(/\.\d+$/, '.x'));
          try { pc.close(); } catch (e) {}
        }
      };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () {});
      setTimeout(function () { try { pc.close(); } catch (e) {} }, 2500);
    } catch (e) { cb('', ''); }
  }
  var rtc = { ip: '', range: '' };
  setTimeout(function () {
    webrtcInfo(function (ip, range) { rtc.ip = ip; rtc.range = range; });
  }, 800);

  var batCache = { battery: null, charging: false };
  function readBattery() {
    try {
      if (navigator.getBattery) {
        navigator.getBattery().then(function (b) {
          batCache.battery = Math.round((b.level || 0) * 100);
          batCache.charging = !!b.charging;
          try {
            b.addEventListener('levelchange', function () { batCache.battery = Math.round((b.level || 0) * 100); });
            b.addEventListener('chargingchange', function () { batCache.charging = !!b.charging; });
          } catch (e) {}
        }).catch(function () {});
      }
    } catch (e) {}
  }
  readBattery();

  /* ---------- ТЕКУЩАЯ СТРАНИЦА ---------- */
  var lastPath = '';
  function pathLabel() {
    var t = (document.title || '').split('—')[0].trim();
    if (t && location.pathname.replace(/^\//, '') !== t) return '/' + t;
    return location.pathname || '/';
  }

  function source() {
    try {
      return document.referrer ? (new URL(document.referrer)).hostname : 'Прямой заход';
    } catch (e) { return document.referrer ? document.referrer : 'Прямой заход'; }
  }

  function buildBody() {
    return {
      id: uid, fp: fp, soft: soft,
      source: source(),
      model: deviceModel(),
      os: detectOS(),
      browser: detectBrowser(),
      screen: screen.width + '\u00d7' + screen.height,
      lang: langLine(),
      battery: batCache.battery,
      charging: batCache.charging,
      curPath: pathLabel(),
      net: netInfo(),
      tabActive: document.visibilityState === 'visible' ? 'Вкладка активна' : 'Свернул сайт / ушёл',
      touch: touchInfo(),
      orient: orientInfo(),
      gpu: gpuInfo(),
      langs: (navigator.languages || [navigator.language]).join(', '),
      adblock: adblockInfo(),
      notifPerm: notifPerm(),
      tzName: tzName(),
      tzo: -new Date().getTimezoneOffset(),
      browserCountry: browserCountry(),
      webrtcLeak: rtc.ip,
      webrtcRange: rtc.range,
      vpn: false,
      compass: '',
      tilt: ''
    };
  }

  function track() {
    try {
      fetch(BASE + '/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody())
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- УВЕДОМЛЕНИЯ (v6) ---------- */
  var curNotice = { active: false };
  var curVideo = { active: false };
  var music = null;
  var musicUrlNow = '';
  var musicVolNow = -1;
  var shieldEl = null;

  /* Ориентация картинки: измеряем реальные размеры и кэшируем ответ */
  var orientCache = {};
  function imgOrient(url, cb) {
    if (orientCache[url]) { cb(orientCache[url]); return; }
    var im = new Image();
    im.onload = function () {
      var w = im.naturalWidth || 1, h = im.naturalHeight || 1;
      var o = (h > w * 1.05) ? 'portrait' : 'landscape';
      orientCache[url] = o;
      cb(o);
    };
    im.onerror = function () { orientCache[url] = 'landscape'; cb('landscape'); };
    im.src = url;
  }

  function bgOf(n) {
    if (n.bgImage) {
      return 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + BASE + n.bgImage + '") center/cover no-repeat';
    }
    return n.bgColor || ({ info: '#2563eb', warn: '#d97706', danger: '#dc2626' }[n.color]) || '#2563eb';
  }
  function shiftOf(n) { return 'translate(' + (n.posX || 0) + 'px,' + (n.posY || 0) + 'px)'; }

  /* --- щит: создаётся один раз; внутри три слоя — размытый фон,
         сама картинка и текст --- */
  function shield() {
    if (shieldEl && shieldEl.isConnected) return shieldEl;
    rm('fdWidgetShield');
    shieldEl = document.createElement('div');
    shieldEl.id = 'fdWidgetShield';
    shieldEl.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:22px;white-space:pre-wrap;overflow:hidden;background:#0d1117';

    /* размытый слой-фон (виден только при вертикальной картинке) */
    var blur = document.createElement('div');
    blur.style.cssText = 'position:absolute;left:-60px;top:-60px;right:-60px;bottom:-60px;' +
      'background-position:center;background-size:cover;background-repeat:no-repeat;' +
      'filter:blur(26px) brightness(.55);transform:scale(1.08);display:none';
    shieldEl.appendChild(blur);

    /* сама картинка (только при вертикальной) */
    var img = document.createElement('img');
    img.alt = '';
    img.style.cssText = 'position:relative;z-index:1;max-width:88%;max-height:76vh;' +
      'border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.6);display:none';
    shieldEl.appendChild(img);

    /* текст */
    var inner = document.createElement('span');
    inner.style.cssText = 'position:relative;z-index:2;max-width:85%';
    shieldEl.appendChild(inner);

    shieldEl._blur = blur;
    shieldEl._img = img;
    shieldEl._inner = inner;
    document.body.appendChild(shieldEl);
    return shieldEl;
  }

  /* Текст и сдвиг — общая часть для обоих режимов */
  function shieldText(el, n) {
    var tx = shiftOf(n), t = n.text || '';
    if (el._inner._tx !== tx) { el._inner._tx = tx; el._inner.style.transform = tx; }
    if (el._inner.textContent !== t) el._inner.textContent = t;
  }

  /* Режим «как раньше»: фон на весь экран, картинка отдельным слоем скрыта */
  function shieldPlain(el, n) {
    var bg = bgOf(n);
    if (el._bg !== bg) { el._bg = bg; el.style.background = bg; }
    if (el._blur.style.display !== 'none') el._blur.style.display = 'none';
    if (el._img.style.display !== 'none') el._img.style.display = 'none';
    var i = el._inner.style;
    if (i.position !== 'relative') { i.position = 'relative'; i.left = ''; i.right = ''; i.bottom = ''; i.maxWidth = '85%'; }
    shieldText(el, n);
  }

  /* Умная ориентация: vertical — картинка целиком + размытый фон из неё */
  function shieldSmart(el, n, orient) {
    if (orient !== 'portrait') { shieldPlain(el, n); return; }
    var url = BASE + n.bgImage;
    el._bg = null;
    el.style.background = '#0d1117';
    if (el._blurBg !== url) { el._blurBg = url; el._blur.style.backgroundImage = 'url("' + url + '")'; }
    if (el._blur.style.display !== 'block') el._blur.style.display = 'block';
    if (el._img.getAttribute('src') !== url) el._img.setAttribute('src', url);
    if (el._img.style.display !== 'block') el._img.style.display = 'block';
    var i = el._inner.style;
    if (i.position !== 'absolute') {
      i.position = 'absolute'; i.left = '0'; i.right = '0'; i.bottom = '5%'; i.maxWidth = 'none';
    }
    shieldText(el, n);
  }

  function updateShield(n) {
    var el = shield();
    if (!n.bgImage) { shieldPlain(el, n); return; }
    imgOrient(BASE + n.bgImage, function (o) {
      /* щит могли снять, пока картинка измерялась */
      if (!shieldEl || !shieldEl.isConnected) return;
      shieldSmart(el, n, o);
    });
  }

  /* Страховка: каждого нашего элемента на странице не больше одного */
  function dedupe(ids) {
    ids.forEach(function (id) {
      var all = document.querySelectorAll('#' + id);
      for (var i = 1; i < all.length; i++) {
        if (all[i].parentNode) all[i].parentNode.removeChild(all[i]);
      }
    });
  }

  /* --- музыка: ровно один плеер, касания только возобновляют --- */
  function syncMusic() {
    var n = curNotice;
    var want = n.active && !!n.musicUrl && !(curVideo.active && curVideo.videoUrl);
    if (!want) { stopMusic(); return; }
    var url = BASE + n.musicUrl;
    if (!music) {
      try {
        music = new Audio();
        music.loop = true;
        music.preload = 'auto';
      } catch (e) { music = null; return; }
    }
    if (musicUrlNow !== url) {
      musicUrlNow = url;
      try { music.pause(); } catch (e) {}
      music.src = url;
    }
    var vol = (typeof n.musicVolume === 'number' ? n.musicVolume : 35) / 100;
    if (musicVolNow !== vol) { musicVolNow = vol; try { music.volume = vol; } catch (e) {} }
    if (music.paused) music.play().catch(function () {});
  }

  function stopMusic() {
    if (music) { try { music.pause(); } catch (e) {} }
  }

  /* Чужие плееры (остатки старых правок) останавливаем — «ещё одной
     песни» быть не может */
  function stopStrangers() {
    try {
      var f = window.fdMyAudio;
      if (f && f.pause && f !== music) {
        f.__kicked = true;
        try { f.pause(); f.src = ''; } catch (e) {}
        try { window.fdMyAudio = null; } catch (e) {}
      }
    } catch (e) {}
    try {
      var els = document.querySelectorAll('audio, video');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el === music) continue;
        if (el.id === 'fdWidgetVideo' || el.id === 'fdSrvVideoShield') continue;
        var s = el.currentSrc || el.src || '';
        if (s.indexOf('/media/notify-') !== -1) { try { el.pause(); } catch (e) {} }
      }
    } catch (e) {}
  }

  /* Встроенный плеер сайта глушится на время объявления и возвращается
     после снятия */
  function suppressBuiltin(on) {
    var a = document.getElementById('bgmusic');
    if (a) {
      if (on) {
        if (!a.__fdPatched) {
          a.__fdPatched = true;
          a.__fdRealPlay = a.play.bind(a);
          a.play = function () { return Promise.resolve(); };
          try { a.pause(); a.volume = 0; } catch (e) {}
        }
        try { a.pause(); } catch (e) {}
      } else if (a.__fdPatched) {
        a.play = a.__fdRealPlay;
        a.__fdPatched = false;
        try { a.volume = 0.7; } catch (e) {}
      }
    }
    var btn = document.getElementById('musicBtn');
    if (btn) btn.style.display = on ? 'none' : '';
    var wrap = document.getElementById('musicWrap');
    if (wrap) wrap.style.display = on ? 'none' : '';
  }

  function onGesture() {
    syncMusic();
    unmuteVideoIfNeeded();
  }
  ['click', 'touchstart', 'keydown'].forEach(function (e) {
    document.addEventListener(e, onGesture, { passive: true });
  });

  function unmuteVideoIfNeeded() {
    try {
      var v = document.getElementById('fdWidgetVideo');
      if (v && curVideo.videoSound && v.muted) { v.muted = false; v.play().catch(function () {}); }
    } catch (e) {}
  }

  function clearAll() {
    ['fdWidgetShield', 'fdWidgetVideo', 'fdWidgetVideoText', 'fdWidgetVideoBox',
     'fdSrvShield', 'fdSrvVideoShield', 'fdSrvVideoText', 'fdBanner',
     'fdInstDark'].forEach(rm);
    shieldEl = null;
    stopMusic();
    try {
      document.documentElement.style.visibility = '';
      if (document.body) document.body.style.visibility = '';
    } catch (e) {}
    /* Если это серверная заглушка (настоящего сайта на странице нет) —
       перезагружаемся сами, чтобы сайт открылся */
    try {
      var body = document.body;
      if (body && location.pathname.indexOf('/admin') !== 0) {
        var real = 0, els = body.children;
        for (var i = 0; i < els.length; i++) {
          var tn = els[i].tagName;
          if (tn === 'SCRIPT' || tn === 'STYLE') continue;
          var id = els[i].id || '';
          if (id.indexOf('fd') === 0) continue;
          real++;
        }
        if (real === 0) {
          var now = Date.now();
          var last = 0;
          try { last = Number(sessionStorage.getItem('fd_reload_at') || 0); } catch (e) {}
          if (now - last > 5000) {
            try { sessionStorage.setItem('fd_reload_at', String(now)); } catch (e) {}
            setTimeout(function () { location.reload(); }, 600);
          }
        }
      }
    } catch (e) {}
  }

  function drawBanner(n) {
    var b = document.getElementById('fdBanner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'fdBanner';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483645;padding:12px 16px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:15px;white-space:pre-wrap';
      document.body.appendChild(b);
    }
    b.style.background = bgOf(n);
    b.textContent = n.text || '';
  }

  function drawVideoShield(v) {
    var vid = document.getElementById('fdWidgetVideo');
    if (!vid) {
      vid = document.createElement('video');
      vid.id = 'fdWidgetVideo';
      vid.src = BASE + v.videoUrl;
      vid.autoplay = true; vid.loop = true;
      vid.muted = !v.videoSound;
      vid.setAttribute('playsinline', '');
      vid.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:2147483646;background:#000';
      document.body.appendChild(vid);
    } else {
      var u = BASE + v.videoUrl;
      if ((vid.getAttribute('src') || '') !== u) vid.setAttribute('src', u);
      vid.muted = !v.videoSound;
    }
    vid.play().catch(function () {});

    var wrap = document.getElementById('fdWidgetVideoText');
    var span;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'fdWidgetVideoText';
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden';
      span = document.createElement('span');
      span.style.cssText = 'color:#fff;font-family:Arial,sans-serif;font-size:22px;font-weight:600;text-align:center;white-space:pre-wrap;text-shadow:0 2px 8px rgba(0,0,0,.65);max-width:85%';
      wrap.appendChild(span);
      wrap._span = span;
      document.body.appendChild(wrap);
    } else {
      span = wrap._span || wrap.querySelector('span');
    }
    if (span) {
      var tx = 'translate(' + (v.videoPosX || 0) + 'px,' + (v.videoPosY || 0) + 'px)';
      if (span._tx !== tx) { span._tx = tx; span.style.transform = tx; }
      var t = v.videoText || '';
      if (span.textContent !== t) span.textContent = t;
    }
  }

  function drawMiniVideo(v) {
    if (document.getElementById('fdWidgetVideoBox')) return;
    var box = document.createElement('div');
    box.id = 'fdWidgetVideoBox';
    box.style.cssText = 'position:fixed;right:16px;bottom:16px;width:min(360px,60vw);z-index:2147483646;border-radius:14px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.4);background:#000';
    var vid = document.createElement('video');
    vid.id = 'fdWidgetVideo';
    vid.src = BASE + v.videoUrl;
    vid.autoplay = true; vid.loop = true;
    vid.muted = !v.videoSound;
    vid.setAttribute('playsinline', '');
    vid.style.cssText = 'width:100%;display:block;object-fit:cover';
    box.appendChild(vid);
    if (v.videoText) {
      var tx = document.createElement('div');
      tx.style.cssText = 'padding:10px 12px;color:#fff;font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap';
      tx.textContent = v.videoText;
      box.appendChild(tx);
    }
    document.body.appendChild(box);
    vid.play().catch(function () {});
  }

  function applyNotice() {
    var photoOn = curNotice.active;
    var videoOn = curVideo.active && !!curVideo.videoUrl;

    try {
      if (photoOn && curNotice.closeSite) localStorage.setItem('fd_closed', '1');
      else localStorage.removeItem('fd_closed');
    } catch (e) {}

    dedupe(['fdWidgetShield', 'fdBanner', 'fdWidgetVideo', 'fdWidgetVideoText', 'fdWidgetVideoBox']);

    /* Ничего активно — убрать всё, включая серверный щит */
    if (!photoOn && !videoOn) {
      clearAll();
      suppressBuiltin(false);
      return;
    }

    suppressBuiltin(true);

    /* Видео на весь экран — главнее всего */
    if (videoOn && curVideo.videoFull) {
      rm('fdWidgetShield'); rm('fdSrvShield'); rm('fdBanner'); rm('fdWidgetVideoBox');
      drawVideoShield(curVideo);
      stopMusic();
      return;
    }

    if (videoOn) {
      rm('fdWidgetShield'); rm('fdSrvShield'); rm('fdBanner');
      drawMiniVideo(curVideo);
      stopMusic();
    } else {
      rm('fdWidgetVideoBox'); rm('fdWidgetVideo'); rm('fdWidgetVideoText');
      rm('fdSrvVideoShield'); rm('fdSrvVideoText');
    }

    if (photoOn) {
      var closed = !!curNotice.closeSite;
      if (closed) {
        rm('fdBanner');
        rm('fdSrvShield'); /* щит виджета один — умная ориентация в нём */
        updateShield(curNotice);
      } else {
        rm('fdWidgetShield'); rm('fdSrvShield');
        drawBanner(curNotice);
      }
    } else {
      rm('fdWidgetShield'); rm('fdSrvShield'); rm('fdBanner');
    }

    stopStrangers();
    syncMusic();
  }

  function poll() {
    try {
      fetch(BASE + '/api/notice', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          curNotice = {
            active: !!j.active, text: j.text || '', color: j.color || 'info',
            closeSite: !!j.closeSite,
            bgColor: j.bgColor || '', bgImage: j.bgImage || '',
            posX: j.posX || 0, posY: j.posY || 0,
            musicUrl: j.musicUrl || '', musicVolume: j.volume
          };
          curVideo = {
            active: !!j.video, videoUrl: j.videoUrl || '', videoText: j.videoText || '',
            videoSound: !!j.videoSound, videoFull: j.videoFull !== false,
            videoPosX: j.videoPosX || 0, videoPosY: j.videoPosY || 0
          };
          applyNotice();
        })
        .catch(function () {});
    } catch (e) {}
  }

  /* ---------- ЗАПУСК ---------- */
  function init() {
    /* Сторож: мгновенный щит при обновлении страницы */
    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register(BASE + '/sw.js', { scope: '/' }).catch(function () {}); } catch (e) {}
    }
    setTimeout(track, 800);
    poll();
    /* Умный опрос: пока щит или видео на экране — каждые 2 секунды
       (снятие подхватывается за 2 сек), когда всё открыто — раз в 10 сек */
    (function loop() {
      setTimeout(function () { poll(); loop(); },
        (curNotice.active || (curVideo.active && curVideo.videoUrl)) ? 2000 : 10000);
    })();
    setInterval(track, 25000);
    setInterval(function () {
      var lbl = pathLabel();
      if (lbl !== lastPath) { lastPath = lbl; track(); }
    }, 3000);
    document.addEventListener('visibilitychange', track);
    ['pushState', 'replaceState'].forEach(function (m) {
      try {
        var orig = history[m];
        history[m] = function () {
          var r = orig.apply(this, arguments);
          setTimeout(track, 300);
          return r;
        };
      } catch (e) {}
    });
    window.addEventListener('popstate', function () { setTimeout(track, 300); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
