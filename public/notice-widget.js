/* notice-widget.js — вставьте на страницы сайта:
     <script src="https://АДРЕС-ВАШЕГО-СЕРВЕРА/notice-widget.js"></script>
   Скрипт показывает уведомление (или тёмный экран при полном закрытии)
   и передаёт в админку данные о посетителях: устройство, город, IP,
   провайдер, батарея, страницы и т.д. */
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
  function detectBrowser() {
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\//.test(ua)) return 'Opera';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\//.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return '—';
  }
  var dev = {
    model: (navigator.userAgentData && navigator.userAgentData.mobile) ? 'Мобильный' : 'Компьютер',
    os: detectOS(),
    browser: detectBrowser(),
    screen: screen.width + '×' + screen.height,
    lang: navigator.language || '—',
    battery: 0,
    charging: false,
    vpn: false
  };
  // Реальная модель телефона (Android Chrome отдаёт её сам)
  try {
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      navigator.userAgentData.getHighEntropyValues(['model']).then(function (d) {
        if (d && d.model) dev.model = d.model;
      }).catch(function () {});
    }
  } catch (e) {}
  // Заряд батареи (Chrome/Android; в iOS браузер не отдаёт — останется 0)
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

  /* ---------- ID гостя и источник ---------- */
  var vid = localStorage.getItem('fd_visitor_id');
  if (!vid) {
    vid = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { localStorage.setItem('fd_visitor_id', vid); } catch (e) {}
  }
  var source = 'Прямой заход';
  try {
    var ref = document.referrer ? new URL(document.referrer).hostname : '';
    if (ref && ref !== location.hostname) source = ref;
    var utm = new URLSearchParams(location.search).get('utm_source');
    if (utm) source = utm;
  } catch (e) {}

  /* ---------- Гео и IP (бесплатный сервис, без ключей) ---------- */
  var geo = { city: '', region: '', ip: '', isp: '', lat: 0, lon: 0 };
  var pingTimer = null, pingsStarted = false;

  function send() {
    fetch(base + '/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ id: vid, source: source, curPath: location.pathname + location.search }, dev, geo))
    }).catch(function () {});
  }
  function startPings() {
    if (pingsStarted) return;
    pingsStarted = true;
    send();
    pingTimer = setInterval(send, 30000); // пинг каждые 30 секунд — гость числится «в сети»
  }

  fetch('https://ipapi.co/json/')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d) {
        geo.city = d.city || '';
        geo.region = (d.region ? d.region + ', ' : '') + (d.country_name || '');
        geo.ip = d.ip || '';
        geo.isp = d.org || '';
        geo.lat = d.latitude || 0;
        geo.lon = d.longitude || 0;
      }
      startPings();
    })
    .catch(startPings);

  /* ---------- Показ уведомлений ---------- */
  var NCOLORS = {
    info:   ['#eff6ff', '#1d4ed8', '#3b82f6'],
    warn:   ['#fef9c3', '#854d0e', '#facc15'],
    danger: ['#fee2e2', '#b91c1c', '#ef4444']
  };
  var DISMISS_KEY = 'fd_notice_dismissed';
  fetch(base + '/api/notice')
    .then(function (r) { return r.json(); })
    .then(function (n) {
      if (!n || !n.active || !n.text) return;
      if (n.closeSite) {
        // Полное закрытие: тёмный экран на весь экран без кнопки закрыть
        var o = document.createElement('div');
        o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.93);color:#fff;z-index:2147483000;' +
          'display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:sans-serif;';
        var inner = document.createElement('div');
        inner.style.cssText = 'font-size:22px;font-weight:600;max-width:480px;line-height:1.4;';
        inner.textContent = n.text;
        o.appendChild(inner);
        (document.body || document.documentElement).appendChild(o);
      } else {
        // Обычная полоса сверху с выбранной в админке цветовой схемой
        var c = NCOLORS[n.color] || NCOLORS.info;
        var dismissed = 0;
        try { dismissed = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10); } catch (e) {}
        if (dismissed >= (n.publishedAt || 0)) return;
        function add() {
          var b = document.createElement('div');
          b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;background:' + c[0] + ';color:' + c[1] + ';border-bottom:2px solid ' + c[2] + ';' +
            'padding:10px 44px 10px 16px;font-family:sans-serif;font-size:14px;font-weight:600;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.15);';
          var span = document.createElement('span');
          span.textContent = n.text;
          var x = document.createElement('button');
          x.textContent = '✕';
          x.setAttribute('aria-label', 'Закрыть');
          x.style.cssText = 'position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:0;color:' + c[1] + ';font-size:16px;cursor:pointer;';
          x.onclick = function () {
            b.remove();
            document.body.style.paddingTop = '';
            try { localStorage.setItem(DISMISS_KEY, String(n.publishedAt || Date.now())); } catch (e) {}
          };
          b.appendChild(x);
          b.insertBefore(span, x);
          document.body.appendChild(b);
          document.body.style.paddingTop = '42px';
        }
        if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
      }
    })
    .catch(function () {});
})();
