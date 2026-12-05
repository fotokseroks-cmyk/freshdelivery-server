/* notice-widget.js — ФИНАЛЬНАЯ версия. Вставьте на страницы сайта:
     <script src="https://АДРЕС-ВАШЕГО-СЕРВЕРА/notice-widget.js"></script>
   Скрипт показывает уведомление (или тёмный экран при полном закрытии)
   и передаёт в админку данные о посетителях: устройство, город, IP,
   провайдер, батарея, страницы, VPN (4 слоя), подсеть IP и отпечаток железа.
   NEW: автосинхронизация — виджет каждые 3 секунды сверяется с сервером.
   ЗАМЕНА ОБЪЯВЛЕНИЯ В ЛЮБУЮ СТОРОНУ: публикуешь видео поверх картинки —
   картинка автоматически снимается и показывается видео; публикуешь
   картинку поверх видео — видео автоматически снимается и показывается
   картинка. Выбор закрепляется и не «откатывается», работает даже если
   сервер не хранит дату публикации. Старое объявление полностью
   останавливается и удаляется — звук не двоится и не играет после снятия.
   NEW: демо-шторка по умолчанию УДАЛЕНА — без публикации не показывается
   ничего, только сайт.
   FIX: тёмный экран показывает картинку ЦЕЛИКОМ. Размытые края — только
   если картинка вертикальная, а экран горизонтальный. Горизонтальная
   картинка — без размытого фона вовсе.
   FIX: id своего экрана изменён (fdWidgetShield), чтобы серверный
   скрипт не находил и не «растягивал» наш блок.
   FIX: сторож снимает чужие серверные экраны без нашей метки.
   FIX: СЕРВЕРНЫЙ ДУБЛЬ. Сервер вшивает в страницу свой скрипт-щит
   с тем же id (fdWidgetShield) и каждые 15 секунд добавляет в него
   ещё один слой текста — отсюда «бесконечное двоение». Виджет теперь
   распознаёт самозванца (щит с нашим id без нашей метки data-fd-notice)
   и мгновенно его снимает: и при рендере, и сторожем, и сразу при старте.
   FIX: если экран объявления пропал, хотя сервер всё ещё говорит,
   что оно активно, — виджет сам мягко перерисовывает его через 8 секунд,
   без перезагрузки гостя.
   FIX: крестик закрывает и музыку уведомления — она не играет в фоне.
   NEW: музыка сайта ставится на паузу, пока сайт закрыт тёмным экраном
   или видео на весь экран, и сама возвращается, когда сайт открыт снова.
   NEW: страховка — если смена не применилась за 8 секунд, виджет сам
   один раз перезагружает страницу гостя. Если гость закрыл баннер
   крестиком — страница не перезагружается до новой публикации.
   FIX: ID гостя создаётся даже если хранилище браузера заблокировано.
   NEW: постоянная кнопка звука 🔊 — включается, когда играет музыка
   уведомления. Музыка уведомления стартует после первого касания гостя.
   Гео-данные запрашиваются на русском языке (lang=ru). */
(function () {
  var base = '';
  try { base = new URL(document.currentScript.src).origin; } catch (e) {}

  /* ---------- Данные об устройстве ---------- */
  var ua = navigator.userAgent || '';
  function detectOS() {
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Mac OS X/i.test(ua)) return 'macOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return '—';
  }
  function osVersionLabel(os, pv) {
    var m = /^(\d+)\.(\d+)/.exec(String(pv || ''));
    if (!m) return '';
    var mj = +m[1], mn = +m[2];
    if (os === 'Windows') {
      if (mj < 10) return 'Windows 10';
      if (mj === 10) {
        var e10 = { 0: '2004', 1: '20H2', 2: '21H1', 3: '21H2', 4: '22H2' };
        return e10[mn] ? 'Windows 10 · ' + e10[mn] : 'Windows 10';
      }
      var w11 = { 13: '21H2', 14: '22H2', 15: '23H2', 16: '24H2', 17: '25H2' };
      return w11[mj] ? 'Windows 11 · ' + w11[mj] : 'Windows 11';
    }
    if (os === 'Android') {
      var av = { 12: '12', 13: '13', 14: '14', 15: '15', 16: '16' };
      return av[mj] ? 'Android ' + av[mj] : 'Android (версия ' + mj + ')';
    }
    if (os === 'macOS') {
      var mac = { 11: 'Big Sur', 12: 'Monterey', 13: 'Ventura', 14: 'Sonoma', 15: 'Sequoia', 26: 'Tahoe' };
      return mac[mj] ? 'macOS ' + mj + ' · ' + mac[mj] : 'macOS (версия ' + mj + ')';
    }
    return '';
  }
  var tzName = '';
  try { tzName = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  function tzLabel() {
    try {
      var off = -new Date().getTimezoneOffset();
      var sign = off >= 0 ? '+' : '-';
      var a = Math.abs(off);
      var h = Math.floor(a / 60), m = a % 60;
      return ' · пояс ' + (tzName || '?') + ' (UTC' + sign + h + (m ? ':' + (m < 10 ? '0' + m : m) : '') + ')';
    } catch (e) { return ''; }
  }
  var devBase = (navigator.userAgentData && navigator.userAgentData.mobile) ? 'Мобильный' : 'Компьютер';
  var devRealModel = '';
  function modelLabel() {
    var p = [devRealModel || devBase];
    try {
      if (navigator.hardwareConcurrency) p.push(navigator.hardwareConcurrency + ' ядер');
      if (navigator.deviceMemory) p.push('≈' + navigator.deviceMemory + ' ГБ ОЗУ');
    } catch (e) {}
    return p.join(' · ');
  }
  function detectBrowser() {
    var out = '';
    try {
      if (navigator.userAgentData && Array.isArray(navigator.userAgentData.brands)) {
        var skip = ['chromium', 'not a;brand', 'not_a_brand', 'not.brand', 'not?brand'];
        for (var i = 0; i < navigator.userAgentData.brands.length; i++) {
          var b = navigator.userAgentData.brands[i];
          if (skip.indexOf(b.brand.toLowerCase()) === -1) out = b.brand + ' ' + b.version;
        }
      }
    } catch (e) {}
    var marks = [
      ['YaBrowser', 'Yandex'],
      ['EdgiOS/', 'Edge'],
      ['EdgA/', 'Edge'],
      ['Edg/', 'Edge'],
      ['OPR/', 'Opera'],
      ['Opera Mobi', 'Opera'],
      ['SamsungBrowser', 'Samsung Internet'],
      ['MiuiBrowser', 'Mi Browser'],
      ['HeyTapBrowser', 'OPPO Browser'],
      ['HuaweiBrowser', 'Huawei Browser'],
      ['Brave', 'Brave'],
      ['Vivaldi', 'Vivaldi'],
      ['FxiOS', 'Firefox'],
      ['Firefox/', 'Firefox'],
      ['CriOS', 'Chrome'],
      ['Chrome/', 'Chrome'],
      ['Safari/', 'Safari']
    ];
    for (var j = 0; j < marks.length; j++) {
      if (ua.indexOf(marks[j][0]) !== -1) {
        out = marks[j][1];
        var m = ua.match(new RegExp(marks[j][0].replace('/', '\\/') + '\\s*\\/\\s*([0-9.]+)'));
        if (m) out = marks[j][1] + ' ' + m[1];
        break;
      }
    }
    if (!out && /iPhone|iPad|iPod/.test(ua)) out = 'Safari';
    return out || '—';
  }
  function ipRangeOf(ip) {
    var m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/.exec(String(ip || ''));
    return m ? m[1] + '.x' : '';
  }

  /* ---------- Сеть, вкладка, сенсор, ориентация ---------- */
  function netLabel() {
    try {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c || !c.effectiveType) return '—';
      var names = { 'slow-2g': 'очень медленный (2G)', '2g': '2G', '3g': '3G', '4g': '4G / быстрый' };
      var s = names[c.effectiveType] || c.effectiveType;
      if (c.downlink) s += ' · ≈' + c.downlink + ' Мбит/с';
      return s;
    } catch (e) { return '—'; }
  }
  function touchLabel() {
    return (navigator.maxTouchPoints > 0) ? 'Сенсорный экран' : 'Без сенсора (мышь)';
  }
  function orientLabel() {
    try {
      if (window.matchMedia('(orientation: landscape)').matches) {
        return (navigator.maxTouchPoints > 0) ? 'лежит боком (горизонтально)' : 'горизонтально';
      }
      return (navigator.maxTouchPoints > 0) ? 'стоит вертикально' : 'вертикально';
    } catch (e) { return '—'; }
  }
  function gpuLabel() {
    try {
      var g = getWebGLInfo();
      if (!g[1]) return '';
      return g[0] ? g[1] + ' · ' + g[0] : g[1];
    } catch (e) { return ''; }
  }
  function notifLabel() {
    try {
      if (!('Notification' in window)) return 'Уведомления: не поддерживаются';
      if (Notification.permission === 'granted') return 'Уведомления: разрешены';
      if (Notification.permission === 'denied') return 'Уведомления: запрещены';
      return 'Уведомления: не спрашивали';
    } catch (e) { return '—'; }
  }

  /* ---------- Компас и наклон телефона ---------- */
  var compassDeg = null;
  var tiltBeta = null, tiltGamma = null;
  var motionSamples = [], motionRms = 0;

  function dirName(d) {
    var names = ['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'];
    return names[Math.round((((d % 360) + 360) % 360) / 45) % 8];
  }
  function compassLabel() {
    if (compassDeg == null) return '';
    var d = Math.round(((compassDeg % 360) + 360) % 360);
    return 'смотрит на ' + dirName(d) + ' (' + d + '°)';
  }
  function tiltLabel() {
    if (tiltBeta == null) return '';
    var b = Math.abs(tiltBeta), g = Math.abs(tiltGamma);
    var st;
    if (b < 20 && g < 20) st = 'лежит плашмя';
    else if (b > 55 || g > 55) st = 'стоит вертикально';
    else st = 'наклонён';
    if (motionRms > 1.2) st += ' · движется (идёт/трясёт)';
    return st;
  }
  function onOrient(e) {
    var h = null;
    if (e.webkitCompassHeading != null && !isNaN(e.webkitCompassHeading)) {
      h = e.webkitCompassHeading;
    } else if (e.absolute === true && e.alpha != null) {
      h = 360 - e.alpha;
    }
    if (h != null) compassDeg = h;
    if (e.beta != null) tiltBeta = e.beta;
    if (e.gamma != null) tiltGamma = e.gamma;
  }
  function startSensors() {
    try { window.addEventListener('deviceorientationabsolute', onOrient, true); } catch (e) {}
    try { window.addEventListener('deviceorientation', onOrient, true); } catch (e) {}
    try {
      window.addEventListener('devicemotion', function (e) {
        var a = e.acceleration;
        if (a && (a.x != null || a.y != null || a.z != null)) {
          var mag = Math.sqrt((a.x || 0) * (a.x || 0) + (a.y || 0) * (a.y || 0) + (a.z || 0) * (a.z || 0));
          motionSamples.push(mag);
          if (motionSamples.length > 20) motionSamples.shift();
          var sum = 0;
          for (var i = 0; i < motionSamples.length; i++) sum += motionSamples[i] * motionSamples[i];
          motionRms = Math.sqrt(sum / motionSamples.length);
        }
      }, true);
    } catch (e) {}
  }
  function requestIosSensors() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        DeviceOrientationEvent.requestPermission().then(function (s) {
          if (s === 'granted') { startSensors(); sendSoon(); }
        }).catch(function () {});
        try {
          if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
            DeviceMotionEvent.requestPermission().catch(function () {});
          }
        } catch (err) {}
      }
    } catch (e) {}
  }
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
    document.addEventListener('touchend', requestIosSensors, { once: true });
  } else {
    startSensors();
  }

  var dev = {
    model: modelLabel(),
    os: detectOS(),
    browser: detectBrowser(),
    screen: screen.width + '×' + screen.height,
    lang: (navigator.language || '—') + tzLabel(),
    browserCountry: (navigator.language || '').split('-')[1] || '',
    langs: (navigator.languages || []).join(', ') || navigator.language || '—',
    adblock: 'Проверяем…',
    notifPerm: notifLabel(),
    battery: null,
    charging: false,
    net: netLabel(),
    tabActive: 'Вкладка активна',
    touch: touchLabel(),
    orient: orientLabel(),
    gpu: gpuLabel(),
    compass: '',
    tilt: '',
    vpn: false,
    vpnReason: '',
    webrtcLeak: '',
    ipRange: '',
    tzName: tzName,
    tzo: -new Date().getTimezoneOffset()
  };
  function checkAdblock() {
    try {
      if (!document.body) { document.addEventListener('DOMContentLoaded', checkAdblock); return; }
      var bait = document.createElement('div');
      bait.className = 'adsbox ad-banner ad-unit banner-ads textads pub_300x250';
      bait.setAttribute('id', 'ad-banner-test');
      bait.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:120px;height:30px;font-size:1px;';
      bait.innerHTML = '&nbsp;';
      document.body.appendChild(bait);
      setTimeout(function () {
        try {
          var hidden = bait.offsetHeight === 0 || bait.offsetParent === null;
          var cs = getComputedStyle(bait);
          if (cs.display === 'none' || cs.visibility === 'hidden') hidden = true;
          dev.adblock = hidden ? 'Обнаружен' : 'Не обнаружен';
          bait.remove();
          if (geo.ip) sendSoon();
        } catch (e) { dev.adblock = '—'; }
      }, 200);
    } catch (e) { dev.adblock = '—'; }
  }
  window.addEventListener('orientationchange', function () {
    dev.orient = orientLabel();
    setTimeout(function () { dev.orient = orientLabel(); sendSoon(); }, 300);
  });
  document.addEventListener('visibilitychange', function () {
    dev.tabActive = (document.visibilityState === 'visible') ? 'Вкладка активна' : 'Свернул сайт / ушёл';
    sendSoon();
  });
  try {
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) conn.addEventListener('change', function () { dev.net = netLabel(); sendSoon(); });
  } catch (e) {}
  try {
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(['model', 'architecture', 'bitness', 'platformVersion']).then(function (d) {
        if (d && d.model) { devRealModel = d.model; dev.model = modelLabel(); }
        if (d && (d.bitness || d.architecture || d.platformVersion)) {
          var parts = [detectOS()];
          if (d.bitness) parts.push(d.bitness + '-бит');
          if (d.architecture) {
            var arch = (d.architecture === 'x86' && d.bitness === '64') ? 'x86-64' : d.architecture;
            parts.push(arch);
          }
          if (d.platformVersion) {
            var vLabel = osVersionLabel(detectOS(), d.platformVersion);
            if (vLabel) parts.push(vLabel);
          }
          dev.os = parts.join(' · ');
        }
      }).catch(function () {});
    }
  } catch (e) {}
  try {
    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        function upd() { dev.battery = Math.round(b.level * 100); dev.charging = b.charging; }
        upd();
        b.addEventListener('levelchange', upd);
        b.addEventListener('chargingchange', upd);
      });
    }
  } catch (e) {}

  /* ---------- Отпечаток железа (видеокарта, экран, ядра, canvas) ---------- */
  function getWebGLInfo() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return ['', ''];
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (!ext) return ['', ''];
      return [
        String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || ''),
        String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      ];
    } catch (e) { return ['', '']; }
  }
  function makeFp() {
    var webgl = getWebGLInfo();
    var langs = (navigator.languages || []).join(',') || navigator.language || '';
    var parts = [
      ua,
      screen.width + 'x' + screen.height + 'x' + (screen.colorDepth || 24),
      langs,
      tzName,
      navigator.hardwareConcurrency || '',
      navigator.deviceMemory || '',
      (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '',
      navigator.maxTouchPoints || 0,
      webgl[0], webgl[1]
    ];
    try {
      var c = document.createElement('canvas'); c.width = 220; c.height = 50;
      var ctx = c.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '16px "Segoe UI", Arial';
      ctx.fillStyle = '#f60'; ctx.fillRect(0, 0, 100, 20);
      ctx.fillStyle = '#069'; ctx.fillText('fd-fp-✔✨', 2, 15);
      parts.push(c.toDataURL().slice(-80));
    } catch (e) {}
    var s = parts.join('|'), h1 = 0, h2 = 0;
    for (var i = 0; i < s.length; i++) {
      h1 = (h1 * 31 + s.charCodeAt(i)) >>> 0;
      h2 = (h2 * 33 + s.charCodeAt(i) * (i + 1)) >>> 0;
    }
    return 'FP-' + h1.toString(36).toUpperCase() + h2.toString(36).toUpperCase();
  }
  var fp = makeFp();

  /* ---------- Мягкий отпечаток: устойчивые признаки ---------- */
  var audioSig = '';
  try {
    var AudioCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (AudioCtx) {
      var actx = new AudioCtx(1, 5000, 44100);
      var osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 10000;
      var comp = actx.createDynamicsCompressor();
      comp.threshold.value = -50; comp.knee.value = 40;
      comp.ratio.value = 12; comp.attack.value = 0; comp.release.value = 0.25;
      osc.connect(comp); comp.connect(actx.destination);
      osc.start(0);
      actx.oncomplete = function (e) {
        try {
          var d = e.renderedBuffer.getChannelData(0);
          var sum = 0;
          for (var i = 4500; i < 5000; i++) sum += Math.abs(d[i]);
          audioSig = (sum / 500).toFixed(6);
        } catch (err) {}
      };
      actx.startRendering();
    }
  } catch (e) {}
  function softSignature() {
    try {
      var g = getWebGLInfo();
      var parts = [
        screen.width + 'x' + screen.height + 'x' + (screen.colorDepth || 24),
        window.devicePixelRatio || 1,
        navigator.hardwareConcurrency || '',
        navigator.deviceMemory || '',
        (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '',
        detectOS(),
        detectBrowser(),
        tzName,
        (navigator.languages || []).join(','),
        navigator.maxTouchPoints || 0,
        g[0], g[1],
        audioSig
      ];
      var s = parts.join('|'), h = 0;
      for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      return 'S-' + h.toString(36).toUpperCase();
    } catch (e) { return ''; }
  }
  setTimeout(function () { if (audioSig) sendSoon(); }, 300);

  /* ---------- ID гостя: localStorage + копия в cookie на год ---------- */
  /* Чтение хранилища защищено — у гостя с заблокированным хранилищем
     виджет не умолкает, а продолжает работать. */
  function setCookie(name, val) {
    try {
      var d = new Date(); d.setFullYear(d.getFullYear() + 1);
      document.cookie = name + '=' + val + '; expires=' + d.toUTCString() + '; path=/; SameSite=Lax';
    } catch (e) {}
  }
  function getCookie(name) {
    try {
      var m = new RegExp('(?:^|; )' + name + '=([^;]*)').exec(document.cookie || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }
  var vid = '';
  try { vid = localStorage.getItem('fd_visitor_id') || ''; } catch (e) {}
  vid = vid || getCookie('fd_vid');
  if (!vid) {
    vid = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  try { localStorage.setItem('fd_visitor_id', vid); } catch (e) {}
  setCookie('fd_vid', vid);
  var source = 'Прямой заход';
  try {
    var ref = document.referrer ? new URL(document.referrer).hostname : '';
    if (ref && ref !== location.hostname) source = ref;
    var utm = new URLSearchParams(location.search).get('utm_source');
    if (utm) source = utm;
  } catch (e) {}

  /* ---------- Текущий раздел сайта ---------- */
  var curPath = location.pathname + location.search + location.hash;
  var lastSend = 0;

  function setPath(p) {
    p = String(p || '').trim();
    if (p && p !== curPath) {
      curPath = p;
      sendSoon();
    }
  }
  window.addEventListener('hashchange', function () { setPath(location.pathname + location.search + location.hash); });
  window.addEventListener('popstate', function () { setPath(location.pathname + location.search + location.hash); });
  ['pushState', 'replaceState'].forEach(function (fn) {
    try {
      var orig = history[fn];
      history[fn] = function () {
        var r = orig.apply(this, arguments);
        setPath(location.pathname + location.search + location.hash);
        return r;
      };
    } catch (e) {}
  });

  function currentSection() {
    try {
      if (document.querySelector('.work-lightbox.show')) return 'Наши работы — просмотр фото';
      var mega = document.getElementById('fdMega');
      if (mega && mega.classList.contains('open')) return 'Меню — шторка товаров';
      var scr = document.getElementById('fdScreen');
      if (scr && scr.classList.contains('open')) {
        var tabs = [
          ['tabMenu', 'Меню'],
          ['tabWorks', 'Наши работы'],
          ['tabDelivery', 'Доставка'],
          ['tabContacts', 'Контакты']
        ];
        for (var i = 0; i < tabs.length; i++) {
          var t = document.getElementById(tabs[i][0]);
          if (t && t.classList.contains('active')) return tabs[i][1];
        }
        return 'Разделы сайта';
      }
    } catch (e) {}
    return 'Главная';
  }
  function watchSection() {
    var last = '';
    function check() {
      var s = currentSection();
      if (s !== last) {
        last = s;
        setPath('/' + s);
      }
    }
    if (document.readyState !== 'loading') check();
    else document.addEventListener('DOMContentLoaded', check);
    setInterval(check, 1500);
  }
  watchSection();

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest
      ? e.target.closest('[data-page],[data-section],[data-tab],a[href^="#"]')
      : null;
    if (!el) return;
    var p = el.getAttribute('data-page') || el.getAttribute('data-section') || el.getAttribute('data-tab') || (el.getAttribute('href') || '');
    if (p) setPath(p.charAt(0) === '/' ? p : '/' + p.replace(/^\/+/, ''));
  }, true);

  /* ---------- Интерес к фото: правый клик и долгое нажатие ---------- */
  var lastPhotoEvt = { key: '', t: 0 };

  function photoNameFrom(el) {
    try {
      var lb = document.querySelector('.work-lightbox.show');
      if (lb) {
        var ln = lb.querySelector('.work-lb-name');
        if (ln && ln.textContent) return ln.textContent.trim();
      }
      var card = el.closest ? el.closest('.work-card, .kdm-tile, .fd-prod') : null;
      if (card) {
        var cn = card.querySelector('.work-name, .kdm-name, .name');
        if (cn && cn.textContent) return cn.textContent.trim();
      }
      var img = (el && el.tagName === 'IMG') ? el : (el && el.querySelector ? el.querySelector('img') : null);
      if (img && img.alt) return img.alt.trim();
    } catch (e) {}
    return '';
  }

  function reportPhotoInterest(name, method) {
    name = name || 'фото с сайта';
    var now = Date.now();
    if (name === lastPhotoEvt.key && now - lastPhotoEvt.t < 10000) return;
    lastPhotoEvt = { key: name, t: now };
    var real = curPath;
    curPath = '/Фото: «' + name + '» — ' + method + ' (возможно сохранение)';
    lastSend = 0;
    sendSoon();
    setTimeout(function () {
      if (curPath.indexOf('/Фото:') === 0) {
        curPath = real;
        lastSend = 0;
        sendSoon();
      }
    }, 3000);
  }

  document.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (!t.closest('.work-card, .kdm-tile, .fd-prod, .work-lb-photo')) return;
    reportPhotoInterest(photoNameFrom(t), 'правый клик');
  }, true);

  var lpTimer = null, lpName = '', lpFired = false, lpX = 0, lpY = 0;
  document.addEventListener('touchstart', function (e) {
    try {
      var t = e.target;
      if (!t || !t.closest || t.tagName !== 'IMG') return;
      if (!t.closest('.work-card, .kdm-tile, .fd-prod, .work-lb-photo')) return;
      lpFired = false;
      lpName = photoNameFrom(t);
      lpX = e.touches[0].clientX;
      lpY = e.touches[0].clientY;
      clearTimeout(lpTimer);
      lpTimer = setTimeout(function () {
        lpFired = true;
        reportPhotoInterest(lpName, 'долгое нажатие');
      }, 550);
    } catch (err) {}
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    try {
      if (lpFired) return;
      if (e.touches && e.touches[0]) {
        var dx = Math.abs(e.touches[0].clientX - lpX);
        var dy = Math.abs(e.touches[0].clientY - lpY);
        if (dx > 10 || dy > 10) { clearTimeout(lpTimer); return; }
      }
      clearTimeout(lpTimer);
    } catch (err) {}
  }, { passive: true });
  ['touchend', 'touchcancel'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!lpFired) clearTimeout(lpTimer);
    }, { passive: true });
  });

  /* ---------- Гео и IP (на русском языке) ---------- */
  var geo = { city: '', region: '', ip: '', isp: '', lat: 0, lon: 0, utc: '' };
  var pingsStarted = false;

  function applyGeo(d) {
    if (!d) return;
    geo.city = d.city || '';
    geo.region = (d.region ? d.region + ', ' : '') + (d.country || d.country_name || '');
    geo.ip = d.ip || '';
    geo.isp = (d.connection && (d.connection.isp || d.connection.org)) || d.org || '';
    geo.lat = d.latitude || 0;
    geo.lon = d.longitude || 0;
    geo.utc = d.utc_offset || (d.timezone && d.timezone.id) || '';
    dev.ipRange = ipRangeOf(geo.ip);
  }
  function startPings() {
    if (pingsStarted) return;
    pingsStarted = true;
    send();
    setInterval(send, 30000);
  }

  /* ---------- Определение VPN (4 слоя) ---------- */
  function parseOffset(s) {
    if (!s) return null;
    var m = /^([+-])(\d{2}):?(\d{2})$/.exec(String(s).trim());
    if (m) { var v = (+m[2]) * 60 + (+m[3]); return m[1] === '-' ? -v : v; }
    return null;
  }
  var DC_KEYWORDS = ['vpn', 'proxy', 'hosting', 'data center', 'datacenter', 'colocation', 'dedicated',
    'nordvpn', 'expressvpn', 'surfshark', 'cyberghost', 'mullvad', 'proton', 'windscribe', 'torguard',
    'purevpn', 'ivacy', 'hidemy', 'private internet access', 'privado', 'zenmate', 'vyprvpn', 'ipvanish',
    'hola', 'outline', 'wireguard', 'openvpn', 'shadowsocks',
    'm247', 'datacamp', 'edis', 'ovh', 'hetzner', 'digitalocean', 'linode', 'vultr', 'contabo', 'leaseweb',
    'choopa', 'scaleway', 'gcore', 'selectel', 'ipxo', 'packethub', 'transip',
    'amazon', 'aws', 'google cloud', 'azure', 'microsoft corporation', 'oracle cloud', 'alibaba cloud',
    'hostinger', 'ionos', '1&1', 'veesp', 'flokinet', 'warp'];
  function ispDatacenter() {
    if (!geo.isp) return false;
    var s = String(geo.isp).toLowerCase();
    for (var i = 0; i < DC_KEYWORDS.length; i++) {
      if (s.indexOf(DC_KEYWORDS[i]) > -1) return true;
    }
    return false;
  }
  function detectVpn() {
    try {
      if (ispDatacenter()) { dev.vpnReason = 'IP принадлежит дата-центру/VPN-сервису (' + geo.isp + ')'; return true; }
      if (dev.tzName && geo.utc && geo.utc.indexOf('/') > -1 && dev.tzName !== geo.utc) { dev.vpnReason = 'Часовой пояс устройства не совпадает с поясом IP'; return true; }
      var ipOff = parseOffset(geo.utc);
      if (ipOff != null && Math.abs(ipOff - dev.tzo) >= 30) { dev.vpnReason = 'Смещение пояса устройства не совпадает с IP'; return true; }
      var ruCountries = ['RU', 'BY', 'KZ', 'UA', 'LV', 'LT', 'EE', 'MD', 'KG', 'UZ', 'AM', 'GE', 'AZ'];
      if (dev.browserCountry && geo.region) {
        var cm = geo.region.toUpperCase().match(/,\s*([A-ZА-ЯЁ]{2,})\s*$/);
        var cname = cm ? cm[1] : '';
        if (dev.browserCountry.toUpperCase() === 'RU' && cname && ruCountries.indexOf(cname) === -1) { dev.vpnReason = 'Язык браузера не совпадает со страной IP'; return true; }
      }
      if (dev.webrtcLeak && geo.ip && dev.webrtcLeak !== geo.ip) { dev.vpnReason = 'WebRTC показал реальный IP: ' + dev.webrtcLeak; return true; }
    } catch (e) {}
    return false;
  }

  /* ---------- WebRTC: утечка реального IP поверх VPN ---------- */
  function checkWebRTC() {
    try {
      if (typeof RTCPeerConnection === 'undefined') return;
      var pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('x');
      pc.onicecandidate = function (e) {
        if (!e.candidate) { try { pc.close(); } catch (err) {} return; }
        var cand = e.candidate.candidate || '';
        var m = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/.exec(cand || e.candidate.address || '');
        if (!m) return;
        var ip = m[1];
        if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.|0\.)/.test(ip)) return;
        if (!geo.ip || ip !== geo.ip) {
          if (dev.webrtcLeak !== ip) {
            dev.webrtcLeak = ip;
            dev.vpnReason = 'WebRTC показал реальный IP: ' + ip;
            sendSoon();
          }
        }
      };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () {});
      setTimeout(function () { try { pc.close(); } catch (e) {} }, 5000);
    } catch (e) {}
  }

  function send() {
    dev.vpn = detectVpn();
    if (!dev.vpn) dev.vpnReason = '';
    dev.model = modelLabel();
    dev.net = netLabel();
    dev.notifPerm = notifLabel();
    dev.tabActive = (document.visibilityState === 'visible') ? 'Вкладка активна' : 'Свернул сайт / ушёл';
    dev.orient = orientLabel();
    dev.compass = compassLabel();
    dev.tilt = tiltLabel();
    fetch(base + '/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({
        id: vid,
        source: source,
        curPath: curPath,
        fp: fp,
        soft: softSignature(),
        ipRange: dev.ipRange || ipRangeOf(geo.ip),
        webrtcRange: dev.webrtcLeak ? ipRangeOf(dev.webrtcLeak) : ''
      }, dev, geo))
    }).catch(function () {});
  }
  function sendSoon() {
    var n = Date.now();
    if (n - lastSend < 2000) return;
    lastSend = n;
    send();
  }

  fetch('https://ipwho.is/?lang=ru')
    .then(function (r) { return r.json(); })
    .then(function (d) { applyGeo(d && d.success !== false ? d : null); checkWebRTC(); startPings(); })
    .catch(function () {
      fetch('https://ipapi.co/json/')
        .then(function (r) { return r.json(); })
        .then(function (d) { applyGeo(d); checkWebRTC(); startPings(); })
        .catch(function () { checkWebRTC(); startPings(); });
    });

  checkAdblock();

  /* ---------- Показ уведомлений ---------- */
  var NCOLORS = {
    info:   ['#eff6ff', '#1d4ed8', '#3b82f6'],
    warn:   ['#fef9c3', '#854d0e', '#facc15'],
    danger: ['#fee2e2', '#b91c1c', '#ef4444']
  };
  var DISMISS_KEY = 'fd_notice_dismissed';
  var VDISMISS_KEY = 'fd_vnotice_dismissed';

  /* Демо-шторка по умолчанию УДАЛЕНА: если в админке ничего
     не опубликовано — у гостя не показывается ничего, только сайт. */
  var DEFAULT_NOTICE = { active: false };

  /* Все элементы уведомлений помечаются этим атрибутом, чтобы при смене
     объявления убрать их все разом. */
  var FD_TAG = 'data-fd-notice';

  /* Гость закрыл текущий баннер крестиком — сторож не перезагружает
     страницу до следующей публикации. */
  var noticeDismissed = false;

  /* Остановить и удалить музыку уведомления (используется при снятии
     и при закрытии крестиком). */
  function stopNoticeMusic() {
    try {
      if (window.__fdMusic) {
        window.__fdMusic.pause();
        window.__fdMusic.src = '';
        window.__fdMusic.remove();
        window.__fdMusic = null;
      }
    } catch (e) {}
    hideMusicBtn();
  }

  /* ---------- Пауза музыки сайта, пока сайт закрыт экраном ---------- */
  /* Пока сайт закрыт тёмным экраном или видео на весь экран, музыка
     самого сайта ставится на паузу. Когда сайт снова открыт — музыка
     возвращается сама, с того места, где остановилась. Музыка и видео
     самого виджета не трогаются. */
  var siteMediaPaused = [];
  function pauseSiteMedia() {
    try {
      var list = document.querySelectorAll('audio, video');
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (el.closest && el.closest('[data-fd-notice]')) continue; /* наше объявление */
        if (el === window.__fdMusic) continue; /* музыка уведомления */
        if (el.closest && el.closest('#fdSrvShield')) continue; /* экран объявления */
        if (el.paused) continue; /* и так не играла — не запоминаем */
        el.pause();
        siteMediaPaused.push(el);
      }
    } catch (e) {}
  }
  function resumeSiteMedia() {
    var list = siteMediaPaused;
    siteMediaPaused = [];
    for (var i = 0; i < list.length; i++) {
      try {
        if (!list[i].isConnected) continue;
        var pr = list[i].play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
  }

  /* ---------- Кнопка звука музыки: живёт постоянно ---------- */
  var musicMuted = false;
  var musicBtn = null;
  function ensureMusicBtn() {
    if (musicBtn || !document.body) return;
    musicBtn = document.createElement('button');
    musicBtn.type = 'button';
    musicBtn.setAttribute('aria-label', 'Включить или выключить музыку');
    musicBtn.textContent = '🔊';
    musicBtn.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147483646;width:44px;height:44px;border-radius:50%;border:0;background:rgba(20,20,20,.75);color:#fff;font-size:20px;line-height:44px;padding:0;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.35);display:none;';
    musicBtn.onclick = function () {
      musicMuted = !musicMuted;
      musicBtn.textContent = musicMuted ? '🔇' : '🔊';
      try { if (window.__fdMusic) window.__fdMusic.muted = musicMuted; } catch (e) {}
    };
    document.body.appendChild(musicBtn);
  }
  function showMusicBtn() { ensureMusicBtn(); if (musicBtn) musicBtn.style.display = 'block'; }
  function hideMusicBtn() { if (musicBtn) musicBtn.style.display = 'none'; }

  /* ---------- Полная уборка старого объявления ---------- */
  var fdGen = 0;
  function pauseAndRemove(el) {
    try {
      if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') {
        el.pause();
        el.removeAttribute('src');
        try { el.load(); } catch (e2) {}
      }
      var ms = el.querySelectorAll ? el.querySelectorAll('video, audio') : [];
      for (var k = 0; k < ms.length; k++) {
        try {
          ms[k].pause();
          ms[k].removeAttribute('src');
          try { ms[k].load(); } catch (e3) {}
        } catch (e2) {}
      }
    } catch (e) {}
    try { el.remove(); } catch (e) {}
  }
  function cleanupNotices() {
    fdGen++;
    stopNoticeMusic();
    try {
      var olds = document.querySelectorAll('[' + FD_TAG + '], #fdSrvVideoShield, #fdSrvShield, #fdWidgetShield');
      for (var i = 0; i < olds.length; i++) pauseAndRemove(olds[i]);
    } catch (e) {}
    try { document.body.style.paddingTop = ''; } catch (e) {}
  }
  function removeOldBlocks() {
    try {
      var olds = document.querySelectorAll('[' + FD_TAG + '], #fdSrvVideoShield, #fdSrvShield, #fdWidgetShield');
      for (var i = 0; i < olds.length; i++) pauseAndRemove(olds[i]);
    } catch (e) {}
  }

  /* ---------- Сторож серверного щита ---------- */
  /* Сервер тоже вшивает экран объявления в страницу — со стилем
     «заполнить», из-за чего картинка у гостя «растягивается».
     Виджет следит: если появился чужой щит без нашей метки, а свой
     уже на экране, — чужой мгновенно останавливается и удаляется. */
  function guardShields() {
    try {
      /* Внимание: сервер вшивает свой щит с тем же id fdWidgetShield
         и каждые 15 секунд доливает в него новый слой текста — отсюда
         «бесконечное двоение». Снимаем все щиты без нашей метки,
         включая самозванцев с нашим id. */
      var olds = document.querySelectorAll('#fdSrvShield:not([data-fd-notice]), #fdSrvVideoShield:not([data-fd-notice]), #fdWidgetShield:not([data-fd-notice])');
      for (var i = 0; i < olds.length; i++) pauseAndRemove(olds[i]);
    } catch (e) {}
  }
  try {
    new MutationObserver(guardShields).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
  setInterval(guardShields, 1500);
  /* Зачистка сразу при старте: снимаем самозванца и удаляем вшитый
     серверный скрипт-щит, не дожидаясь загрузки данных с сервера */
  guardShields();
  try {
    Array.prototype.forEach.call(document.scripts, function (s) {
      if ((s.textContent || '').indexOf('__FD_NOTICE_STATE') > -1) s.remove();
    });
  } catch (e) {}

 /* ---------- Музыка уведомления: стартует после первого касания гостя ---------- */
function startMusicIfAny(notice) {
  if (!notice || !notice.musicUrl) return;
  var myGen = fdGen;
  var started = false;
  function play() {
    if (started) return;
    started = true;
    if (myGen !== fdGen) return;
    try {
      /* Один общий звук на всю страницу: если аудио уже создано
         другим скриптом — используем его, а не плодим копии. */
      var a = window.fdMyAudio;
      if (!a) {
        a = new Audio();
        a.loop = true;
        a.preload = 'auto';
        window.fdMyAudio = a;
      }
      var url = base + notice.musicUrl;
      var absUrl = url;
      try { absUrl = new URL(url, location.href).href; } catch (e) {}
      if (!a.paused && a.src === absUrl) return; /* уже играет эта песня */
      a.pause();
      a.src = url;
      a.muted = musicMuted;
      a.volume = Math.max(0, Math.min(1, (notice.volume == null ? 35 : notice.volume) / 100));
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () {});
      window.__fdMusic = a;
      showMusicBtn();
    } catch (e) {}
  }
  if (document.body) {
    document.addEventListener('pointerdown', play, { once: true });
    document.addEventListener('touchstart', play, { once: true });
  }
}

  function renderShield(n) {
    /* Перед рисованием сносим старые экраны: наш и чужие серверные */
    removeOldBlocks();
    var expected = String(n.text || '');
    var b = document.createElement('div');
    b.setAttribute(FD_TAG, '1');
    b.id = 'fdWidgetShield';
    b.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:22px;white-space:pre-wrap;overflow:hidden;background:' + (n.bgColor || '#0f172a');
    var src = (n.bgImage && n.bgImage.charAt(0) === '/') ? base + n.bgImage : n.bgImage;
    var blur = null;
    var img = null;
    if (src) {
      img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.style.cssText = 'position:absolute;inset:0;margin:auto;z-index:1;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block';
      img.onload = function () {
        try {
          var portrait = img.naturalHeight > img.naturalWidth;
          var screenWide = window.innerWidth > window.innerHeight;
          if (portrait && screenWide) {
            blur = document.createElement('div');
            blur.style.cssText = 'position:absolute;inset:0;z-index:0;background:url("' + src + '") center/cover no-repeat;filter:blur(26px) brightness(.65);transform:scale(1.15)';
            b.insertBefore(blur, b.firstChild);
          }
        } catch (e) {}
      };
      b.appendChild(img);
    }
    var t = document.createElement('div');
    t.style.cssText = 'position:relative;z-index:2;max-width:90%;text-shadow:0 2px 8px rgba(0,0,0,.5)';
    t.textContent = expected;
    t.style.transform = 'translate(' + (n.posX || 0) + 'px,' + (n.posY || 0) + 'px)';
    b.appendChild(t);
    document.body.appendChild(b);
    /* Сторож чистоты: следит и за новыми элементами, и за самим
       текстом. Если чужой скрипт дописал копию в текстовый узел или
       подменил надпись — возвращаем ровно опубликованный текст. */
    try {
      new MutationObserver(function () {
        var keep = [t];
        if (img) keep.push(img);
        if (blur) keep.push(blur);
        for (var i = b.childNodes.length - 1; i >= 0; i--) {
          if (keep.indexOf(b.childNodes[i]) === -1) {
            try { b.removeChild(b.childNodes[i]); } catch (e) {}
          }
        }
        if (t.textContent !== expected) {
          try { t.textContent = expected; } catch (e) {}
        }
        while (t.childNodes.length > 1) {
          try { t.removeChild(t.lastChild); } catch (e) {}
        }
      }).observe(b, { childList: true, characterData: true, subtree: true });
    } catch (e) {}
  }

  /* ---------- Рендер объявления ---------- */
  function renderNotice(n) {
    if (!n || !n.active) return;

    /* ---------- ВИДЕО-УВЕДОМЛЕНИЕ ---------- */
    if (n.video && n.videoUrl && n.videoText) {
      try {
        var isFull = !!n.videoFull;
        var soundOn = !!n.videoSound;
        var myGen = fdGen;
        function addVideo() {
          removeOldBlocks();
          var b = document.createElement('div');
          b.setAttribute(FD_TAG, '1');
          if (isFull) b.id = 'fdSrvVideoShield';
          b.style.cssText = isFull
            ? 'position:fixed;inset:0;z-index:2147483647;background:#000;'
            : 'position:fixed;top:0;left:0;right:0;height:120px;z-index:2147483000;overflow:hidden;background:#000;';
          var v = document.createElement('video');
          v.src = base + n.videoUrl;
          v.autoplay = true; v.loop = true; v.playsInline = true;
          v.muted = !soundOn;
          v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
          /* Подхват: как только первый кадр прогрузился — видео стартует */
          v.addEventListener('loadeddata', function () {
            try { if (myGen === fdGen && v.paused) v.play().catch(function () {}); } catch (e) {}
          });
          var t = document.createElement('div');
          t.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 40px;text-align:center;pointer-events:none;';
          var span = document.createElement('span');
          span.textContent = n.videoText;
          span.style.cssText = 'color:#fff;font-family:sans-serif;font-size:' + (isFull ? '26px' : '15px') + ';font-weight:600;max-width:90%;white-space:pre-wrap;text-shadow:0 2px 8px rgba(0,0,0,.65);';
          span.style.transform = 'translate(' + (n.videoPosX || 0) + 'px,' + (n.videoPosY || 0) + 'px)';
          t.appendChild(span);

          if (soundOn) {
            var p = v.play();
            if (p && p.catch) {
              p.catch(function () {
                v.muted = true;
                var un = function () {
                  document.removeEventListener('pointerdown', un, true);
                  document.removeEventListener('touchstart', un, true);
                  document.removeEventListener('keydown', un, true);
                  if (myGen !== fdGen) return;
                  v.muted = false;
                  var pr = v.play();
                  if (pr && pr.catch) pr.catch(function () {});
                };
                document.addEventListener('pointerdown', un, true);
                document.addEventListener('touchstart', un, true);
                document.addEventListener('keydown', un, true);
              });
            }
          }

          if (!isFull) {
            var x = document.createElement('button');
            x.textContent = '✕';
            x.setAttribute('aria-label', 'Закрыть');
            x.style.cssText = 'position:absolute;right:8px;top:8px;z-index:6;background:rgba(0,0,0,.4);border:0;color:#fff;font-size:14px;cursor:pointer;border-radius:50%;width:28px;height:28px;';
            x.onclick = function () {
              noticeDismissed = true;
              pauseAndRemove(b);
              document.body.style.paddingTop = '';
              try { localStorage.setItem(VDISMISS_KEY, String(Date.now())); } catch (e) {}
            };
            b.appendChild(x);
          }
          b.appendChild(v);
          b.appendChild(t);
          document.body.appendChild(b);
          if (!isFull) document.body.style.paddingTop = '120px';
        }
        if (document.body) addVideo();
        else document.addEventListener('DOMContentLoaded', addVideo);
      } catch (e) {}
      return;
    }

    /* ---------- ФОТО-УВЕДОМЛЕНИЕ ---------- */
    if (!n.text) return;
    startMusicIfAny(n);
    if (n.closeSite) {
      if (document.body) renderShield(n);
      else document.addEventListener('DOMContentLoaded', function () { renderShield(n); });
      return;
    }
    var c = NCOLORS[n.color] || NCOLORS.info;
    function add() {
      removeOldBlocks();
      var b = document.createElement('div');
      b.setAttribute(FD_TAG, '1');
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;background:' + c[0] + ';color:' + c[1] + ';border-bottom:2px solid ' + c[2] + ';' +
        'padding:10px 44px 10px 16px;font-family:sans-serif;font-size:14px;font-weight:600;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.15);';
      var span = document.createElement('span');
      span.textContent = n.text;
      span.style.display = 'inline-block';
      span.style.transform = 'translate(' + (n.posX || 0) + 'px,' + (n.posY || 0) + 'px)';
      var x = document.createElement('button');
      x.textContent = '✕';
      x.setAttribute('aria-label', 'Закрыть');
      x.style.cssText = 'position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:0;color:' + c[1] + ';font-size:16px;cursor:pointer;';
      x.onclick = function () {
        noticeDismissed = true;
        pauseAndRemove(b);
        document.body.style.paddingTop = '';
        /* Крестик глушит и музыку уведомления — она не играет в фоне */
        stopNoticeMusic();
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
      };
      b.appendChild(x);
      b.insertBefore(span, x);
      document.body.appendChild(b);
      document.body.style.paddingTop = '42px';
    }
    if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  }

  /* ---------- Автосинхронизация: раз в 3 секунды ---------- */
  /* ЗАМЕНА В ЛЮБУЮ СТОРОНУ: если активны сразу фото и видео,
     показывается ТО, ЧТО ОПУБЛИКОВАНО ПОСЛЕДНИМ. Виджет запоминает
     содержимое каждого объявления и закрепляет выбор: объявление
     не откатывается на предыдущее через несколько опросов, пока ты
     не опубликуешь новое. Работает даже если сервер не хранит дату.
     МУЗЫКА САЙТА: пока сайт закрыт экраном — на паузе, сайт открыт
     снова — вернулась сама.
     СТРАХОВКА: если экран объявления пропал, хотя сервер всё ещё
     говорит, что оно активно, — виджет мягко перерисовывает его;
     не вышло — один раз перезагружает страницу гостя. Если гость
     закрыл баннер крестиком — страница не трогается. */
  /* Разклейка: если в тексте накопились копии («Текст Текст…»
     или «ТекстТекст») — оставляем ровно одну. */
  function dedupeText(s) {
    s = String(s == null ? '' : s);
    var prev;
    do {
      prev = s;
      s = s.replace(/^([\s\S]{1,500}?)\s*(?:\1\s*)+$/, '$1');
    } while (s !== prev);
    return s.trim();
  }
  var lastSig = null;
  var prevCovered = false;
  var LAST_P = 'fd_last_photo_sig';
  var LAST_V = 'fd_last_video_sig';
  var WINNER_KEY = 'fd_notice_winner';
  var WATCHDOG_MS = 8000;
  function readStr(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function toMs(t) {
    t = Number(t) || 0;
    if (t > 0 && t < 1e12) t = t * 1000; /* секунды -> миллисекунды */
    return t;
  }
  /* normalize возвращает то, что нужно показать сейчас, и заодно
     запоминает содержимое каждого объявления и закреплённый выбор,
     чтобы новое объявление не «откатывалось» на предыдущее. */
  function normalize(s) {
    s = s || {};
    var pn = (s.notice && s.notice.active) ? s.notice : null;
    var pv = (s.vnotice && s.vnotice.active) ? s.vnotice : null;
    var sigP = pn ? JSON.stringify([pn.text, pn.bgImage, pn.bgColor, pn.color, pn.closeSite, pn.posX, pn.posY, pn.musicUrl, pn.musicVolume, toMs(pn.publishedAt)]) : '';
    var sigV = pv ? JSON.stringify([pv.videoUrl, pv.text, pv.full, pv.sound, pv.posX, pv.posY, toMs(pv.publishedAt)]) : '';
    var prevP = readStr(LAST_P);
    var prevV = readStr(LAST_V);
    /* Изменилось содержимое с прошлого опроса? Пустая строка в памяти
       означает, что раньше этот тип был снят — появление считается
       изменением. */
    var changedP = !!pn && sigP !== prevP;
    var changedV = !!pv && sigV !== prevV;
    try {
      localStorage.setItem(LAST_P, sigP);
      localStorage.setItem(LAST_V, sigV);
    } catch (e) {}
    /* Выбираем победителя и закрепляем выбор */
    var winner = null; /* 'p' — фото, 'v' — видео */
    var stored = readStr(WINNER_KEY);
    if (pn && pv) {
      if (changedP && !changedV) winner = 'p';
      else if (changedV && !changedP) winner = 'v';
      else if (stored === 'p' || stored === 'v') winner = stored;
      else winner = (toMs(pv.publishedAt) >= toMs(pn.publishedAt)) ? 'v' : 'p';
      if (winner !== stored) { try { localStorage.setItem(WINNER_KEY, winner); } catch (e) {} }
    } else if (pn) {
      winner = 'p';
      if (stored !== 'p') { try { localStorage.setItem(WINNER_KEY, 'p'); } catch (e) {} }
    } else if (pv) {
      winner = 'v';
      if (stored !== 'v') { try { localStorage.setItem(WINNER_KEY, 'v'); } catch (e) {} }
    }
    if (winner === 'p') {
      return {
        active: true,
        text: dedupeText(pn.text), color: pn.color, closeSite: pn.closeSite,
        publishedAt: pn.publishedAt, bgColor: pn.bgColor, bgImage: pn.bgImage,
        posX: pn.posX, posY: pn.posY,
        musicUrl: pn.musicUrl, volume: pn.musicVolume
      };
    }
    if (winner === 'v') {
      return {
        active: true,
        video: true,
        videoUrl: pv.videoUrl,
        videoText: dedupeText(pv.text),
        videoFull: pv.full,
        videoSound: pv.sound,
        videoPosX: pv.posX,
        videoPosY: pv.posY,
        videoPublishedAt: pv.publishedAt
      };
    }
    return DEFAULT_NOTICE;
  }
  /* Принудительная перезагрузка — один раз на каждое новое объявление,
     чтобы не зациклиться: после перезагрузки та же сигнатура больше
     не вызывает повторный reload. */
  function forceReload(sig) {
    try {
      if (sessionStorage.getItem('fd_reload_sig') === sig) return;
      sessionStorage.setItem('fd_reload_sig', sig);
    } catch (e) {}
    try { location.reload(); } catch (e) {}
  }
  /* Проверка: на экране реально есть нужный блок? */
  function blockOnScreen(n) {
    if (n.video) return !!document.querySelector('[data-fd-notice] video, #fdSrvVideoShield video');
    if (n.closeSite) return !!document.getElementById('fdWidgetShield');
    return !!document.querySelector('[data-fd-notice]');
  }
  /* Сторож: через 8 секунд после смены проверяем, что на экране
     реально есть нужный блок. Пропал, хотя сервер всё ещё говорит,
     что объявление активно, — мягко перерисовываем; не вышло —
     перезагружаем страницу гостя один раз. Когда публиковать нечего,
     объявление не показывается вовсе или гость сам закрыл баннер —
     страница не трогается. */
  function armWatchdog(n, sig) {
    if (!n || !n.active) return;
    if (n.video && (!n.videoUrl || !n.videoText)) return; /* нечего показывать — не трогаем */
    if (!n.video && !n.closeSite && !n.text) return;
    setTimeout(function () {
      if (sig !== lastSig) return; /* уже применилось что-то новее */
      if (noticeDismissed) return; /* гость сам закрыл — не трогаем */
      if (blockOnScreen(n)) return;
      /* Экран пропал, хотя объявление всё ещё активно: возвращаем
         его без перезагрузки. */
      try {
        renderNotice(n);
      } catch (e) {
        forceReload(sig);
        return;
      }
      setTimeout(function () {
        if (sig !== lastSig) return;
        if (!blockOnScreen(n)) forceReload(sig);
      }, 2000);
    }, WATCHDOG_MS);
  }
  function checkNotice() {
    fetch(base + '/api/site')
      .then(function (r) { return r.json(); })
      .then(function (s) {
        var n = normalize(s);
        var sig = JSON.stringify(n);
        if (sig === lastSig) return;
        lastSig = sig;
        noticeDismissed = false;
        /* Музыка сайта глушится, только когда сайт реально закрыт:
           тёмный экран или видео на весь экран. Сайт снова открыт —
           музыка вернулась. */
        var covered = !!(n && n.active && (n.closeSite || (n.video && n.videoFull)));
        if (covered && !prevCovered) pauseSiteMedia();
        if (!covered && prevCovered) resumeSiteMedia();
        prevCovered = covered;
        cleanupNotices();
        try {
          renderNotice(n);
        } catch (e) {
          forceReload(sig);
          return;
        }
        armWatchdog(n, sig);
      })
      .catch(function () {});
  }
  checkNotice();
  setInterval(checkNotice, 3000);
})();
