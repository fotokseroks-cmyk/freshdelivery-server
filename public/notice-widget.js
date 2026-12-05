/* notice-widget.js — версия v4. Подключение:
     <script src="https://адрес-сервера/notice-widget.js?v=4"></script>
   Что делает:
     1) собирает данные гостя (устройство, сеть, батарея, VPN-признаки)
        и отправляет их на сервер (/api/track);
     2) показывает уведомления: фото-щит, баннер, видео-щит, музыка;
     3) главная логика v4: если сервер уже вшил щит в страницу
        (window.__FD_NOTICE_STATE.active === true), виджет НЕ рисует свой
        экран — текст не двоится. Виджет управляет музыкой и снимает
        ВСЁ (серверное и своё), когда объявление убрали из админки.
     4) страховка: если на странице остался старый сниппет со скрытием —
        виджет возвращает видимость странице, когда объявление снято.
*/
(function () {
  'use strict';
  if (window.__fdWidgetV4) return;
  window.__fdWidgetV4 = true;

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

  /* ---------- УВЕДОМЛЕНИЯ ---------- */
  var curNotice = { active: false };
  var curVideo = { active: false };
  var music = null;

  function serverState() {
    try { return window.__FD_NOTICE_STATE || null; } catch (e) { return null; }
  }

  var gestureDone = false;
  function onGesture() {
    if (gestureDone) return;
    gestureDone = true;
    startMusicIfNeeded();
    unmuteVideoIfNeeded();
  }
  ['click', 'touchstart', 'keydown'].forEach(function (e) {
    document.addEventListener(e, onGesture, { passive: true });
  });

  function startMusicIfNeeded() {
    var n = curNotice;
    if (!n.active || !n.musicUrl || (curVideo.active && curVideo.videoUrl)) { stopMusic(); return; }
    if (!music) {
      try {
        music = new Audio(BASE + n.musicUrl);
        music.loop = true;
        music.volume = (typeof n.musicVolume === 'number' ? n.musicVolume : 35) / 100;
      } catch (e) { music = null; }
    }
    if (music && music.paused) music.play().catch(function () {});
  }
  function stopMusic() {
    if (music) { try { music.pause(); } catch (e) {} }
  }
  function unmuteVideoIfNeeded() {
    try {
      var v = document.getElementById('fdWidgetVideo');
      if (v && curVideo.videoSound && v.muted) { v.muted = false; v.play().catch(function () {}); }
    } catch (e) {}
  }

  function clearAll() {
    ['fdWidgetShield', 'fdWidgetVideo', 'fdWidgetVideoBox',
     'fdSrvShield', 'fdSrvVideoShield', 'fdSrvVideoText', 'fdBanner'].forEach(rm);
    stopMusic();
    try {
      document.documentElement.style.visibility = '';
      if (document.body) document.body.style.visibility = '';
    } catch (e) {}
  }

  function drawPhotoShield(n) {
    var el = document.createElement('div');
    el.id = 'fdWidgetShield';
    var bg = n.bgImage
      ? 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + BASE + n.bgImage + '") center/cover no-repeat'
      : (n.bgColor || ({ info: '#2563eb', warn: '#d97706', danger: '#dc2626' }[n.color]) || '#2563eb');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:22px;white-space:pre-wrap;background:' + bg;
    if (n.posX || n.posY) {
      var inner = document.createElement('span');
      inner.style.cssText = 'display:inline-block;max-width:85%;transform:translate(' + (n.posX || 0) + 'px,' + (n.posY || 0) + 'px)';
      inner.textContent = n.text || '';
      el.appendChild(inner);
    } else {
      el.textContent = n.text || '';
    }
    document.body.appendChild(el);
  }

  function drawBanner(n) {
    var b = document.getElementById('fdBanner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'fdBanner';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483645;padding:12px 16px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:15px;white-space:pre-wrap';
      document.body.appendChild(b);
    }
    var colors = { info: '#2563eb', warn: '#d97706', danger: '#dc2626' };
    b.style.background = n.bgColor || colors[n.color] || colors.info;
    if (n.bgImage) {
      b.style.background = 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + BASE + n.bgImage + '") center/cover no-repeat';
    }
    b.textContent = n.text || '';
  }

  function drawVideoShield(v) {
    var vid = document.createElement('video');
    vid.id = 'fdWidgetVideo';
    vid.src = BASE + v.videoUrl;
    vid.autoplay = true; vid.loop = true;
    vid.muted = !v.videoSound;
    vid.setAttribute('playsinline', '');
    vid.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:2147483646;background:#000';
    document.body.appendChild(vid);
    vid.play().catch(function () {});
    var wrap = document.createElement('div');
    wrap.id = 'fdWidgetVideoText';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden';
    var span = document.createElement('span');
    span.style.cssText = 'color:#fff;font-family:Arial,sans-serif;font-size:22px;font-weight:600;text-align:center;white-space:pre-wrap;text-shadow:0 2px 8px rgba(0,0,0,.65);max-width:85%;transform:translate(' + (v.videoPosX || 0) + 'px,' + (v.videoPosY || 0) + 'px)';
    span.textContent = v.videoText || '';
    wrap.appendChild(span);
    document.body.appendChild(wrap);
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
    var srv = serverState();
    var srvActive = !!(srv && srv.active);
    var photoOn = curNotice.active;
    var videoOn = curVideo.active && !!curVideo.videoUrl;

    /* Ничего активно — убрать всё, включая серверный щит */
    if (!photoOn && !videoOn) { clearAll(); return; }

    /* Видео на весь экран — главнее всего */
    if (videoOn && curVideo.videoFull) {
      rm('fdWidgetShield'); rm('fdSrvShield'); rm('fdBanner'); rm('fdWidgetVideoBox');
      if (!document.getElementById('fdSrvVideoShield')) drawVideoShield(curVideo);
      stopMusic();
      return;
    }

    if (videoOn) { drawMiniVideo(curVideo); stopMusic(); }
    else { rm('fdWidgetVideoBox'); rm('fdWidgetVideo'); rm('fdSrvVideoShield'); rm('fdSrvVideoText'); }

    if (photoOn) {
      var closed = !!curNotice.closeSite || srvActive;
      if (closed) {
        rm('fdBanner');
        if (srvActive) rm('fdWidgetShield'); /* сервер уже нарисовал — не двоим */
        else if (!document.getElementById('fdWidgetShield')) drawPhotoShield(curNotice);
      } else {
        rm('fdWidgetShield'); rm('fdSrvShield');
        drawBanner(curNotice);
      }
      startMusicIfNeeded();
    } else {
      rm('fdWidgetShield'); rm('fdSrvShield'); rm('fdBanner');
    }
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
    setTimeout(track, 800);
    poll();
    setInterval(poll, 10000);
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
