/* freshdelivery-server — версия на Express.
   Файлы: sw.js (сторож), server-admin.js (API), public/ (admin.html, notice-widget.js), index.html.
   v6.8: проверка публикации по внутреннему адресу (память 0,5 сек —
   снятие публикации подхватывается сразу);
   заглушка сама опрашивает сервер каждые 1,5 сек и перезагружается,
   когда публикация снята — сайт открывается за 2–4 секунды;
   ссылки на виджет подняты до v=7, чтобы браузеры взяли новый виджет.
   Ручной запасной вариант (не обязателен):
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=open  — открыть сайт всегда,
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=close — закрыть всегда,
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=auto  — вернуть авто-режим. */
'use strict';
const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BASE = 'https://freshdelivery-server.onrender.com';

app.disable('x-powered-by');

/* ==================== СЕРВЕРНЫЙ ЩИТ ==================== */

/* Впиши сюда свой НОВЫЙ админ-пароль (старый использовать нельзя) */
const ADMIN_PASS = '892640';

const STATUS_FILE = path.join(__dirname, 'data', 'site-status.json');

function manualMode() {
  try {
    const s = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8'));
    if (s.manual === 'open') return 'open';
    if (s.manual === 'close') return 'close';
  } catch (e) {}
  return null;
}

function setManual(m) {
  fs.mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
  let s = {};
  try { s = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')) || {}; } catch (e) {}
  s.manual = m || null;
  s.at = new Date().toISOString();
  fs.writeFileSync(STATUS_FILE, JSON.stringify(s));
}

const PROBE = { at: 0, active: false };

function published(j) {
  return !!(j && j.active === true && j.closeSite === true);
}

/* Спрашиваем состояние публикации у самих себя по внутреннему адресу —
   мгновенно и не зависит от внешней сети.
   Если ответа нет или он с ошибкой — считаем сайт ЗАКРЫТЫМ:
   заглушка вместо сайта, никогда не наоборот. */
function noticeActive(cb) {
  if (Date.now() - PROBE.at < 500) return cb(PROBE.active);
  var done = false;
  function finish(v) {
    if (done) return;
    done = true;
    PROBE.active = v;
    PROBE.at = Date.now();
    cb(v);
  }
  if (typeof fetch !== 'function') return finish(true);
  var ctl = null;
  try { ctl = new AbortController(); } catch (e) {}
  var t = setTimeout(function () {
    try { if (ctl) ctl.abort(); } catch (e) {}
    finish(true); /* нет ответа — закрываем */
  }, 2500);
  var url = 'http://127.0.0.1:' + PORT + '/api/notice';
  fetch(url, ctl ? { signal: ctl.signal } : {})
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { clearTimeout(t); finish(j ? published(j) : true); })
    .catch(function () { clearTimeout(t); finish(true); });
}

const MAINT_HTML = '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>FreshDelivery</title>' +
  '<style>body{margin:0;min-height:100vh;background:#0d1117;' +
  'font-family:Arial,sans-serif}</style></head>' +
  '<body><script src="' + BASE + '/notice-widget.js?v=7"></script>' +
  '<script>(function(){' +
  'function chk(){' +
  'fetch("' + BASE + '/api/notice",{cache:"no-store"})' +
  '.then(function(r){return r.json()})' +
  '.then(function(j){' +
  'var closedNow=(j.active&&j.closeSite)||(j.video&&j.videoUrl);' +
  'if(!closedNow){' +
  'var last=0;try{last=Number(sessionStorage.getItem("fd_stub_reload_at")||0)}catch(e){}' +
  'var now=Date.now();' +
  'if(now-last>5000){' +
  'try{sessionStorage.setItem("fd_stub_reload_at",String(now))}catch(e){}' +
  'location.reload()}' +
  '}' +
  '})' +
  '.catch(function(){});' +
  '}' +
  'setInterval(chk,1500);' +
  '})();<\/script></body></html>';

function closedResponse(req, res, next) {
  const p = req.path;
  if (p === '/health' || p === '/notice-widget.js' || p === '/sw.js' || p === '/api/notice' ||
      p.startsWith('/admin') || p.startsWith('/api/admin') ||
      p.startsWith('/uploads') || p.startsWith('/media')) return next();
  res.set('Cache-Control', 'no-store');
  res.status(503).type('html').send(MAINT_HTML);
}

app.use(function shield(req, res, next) {
  const manual = manualMode();
  if (manual === 'open') { res.set('Cache-Control', 'no-store'); return next(); }
  if (manual === 'close') return closedResponse(req, res, next);
  noticeActive(function (active) {
    if (active) closedResponse(req, res, next);
    else { res.set('Cache-Control', 'no-store'); next(); }
  });
});

app.get('/api/admin/site-shield', (req, res) => {
  if (req.query.pass !== ADMIN_PASS) return res.status(403).send('Неверный пароль');
  if (req.query.mode === 'close') {
    setManual('close');
    return res.type('html').send('Сайт закрыт принудительно (mode=close)');
  }
  if (req.query.mode === 'open') {
    setManual('open');
    return res.type('html').send('Сайт открыт принудительно (mode=open)');
  }
  if (req.query.mode === 'auto') {
    setManual(null);
    return res.type('html').send('Авто-режим: щит следует за публикацией');
  }
  const m = manualMode();
  return res.type('html').send('Режим: ' + (m === 'open' ? 'открыт принудительно' :
    m === 'close' ? 'закрыт принудительно' : 'авто (щит следует за публикацией)'));
});

/* ==================== конец щита ==================== */

/* Сторож-щит: service worker, живущий в браузере гостя */
app.get('/sw.js', (req, res) => {
  res.set('Content-Type', 'application/javascript');
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'sw.js'));
});

/* Все маршруты /api/track, /api/notice, /api/admin/* — из server-admin.js */
require('./server-admin')(app);

app.get('/health', (req, res) => res.json({ ok: true }));

/* Статика: admin.html, notice-widget.js и медиа из public/ */
app.use(express.static(path.join(__dirname, 'public')));

/* Мгновенный «тёмный старт»: если в памяти браузера стоит флаг
   закрытия, содержимое сайта прячется до первого кадра */
const DARK = '<script>(function(){try{if(localStorage.getItem("fd_closed")==="1"){var st=document.createElement("style");st.id="fdInstDark";st.textContent="html{background:#0d1117!important}body>*:not([id^=fdWidget]):not(#fdSrvShield):not(#fdSrvVideoShield){visibility:hidden!important}";document.head.appendChild(st)}}catch(e){}})();<\/script>';

let INDEX = null;
function getIndex() {
  if (!INDEX) {
    let html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, function (m) {
      return /__FD_NOTICE_STATE|fd_notice_v1|fdMyAudio/.test(m) ? '' : m;
    });
    html = html.replace(/(notice-widget\.js)(\?v=\d+)?/g, '$1?v=7');
    if (!html.includes('notice-widget.js')) {
      html = html.replace('</body>', '<script src="' + BASE + '/notice-widget.js?v=7"></script></body>');
    }
    html = html.replace(/<head[^>]*>/i, function (m) { return m + DARK; });
    if (html.indexOf('fdInstDark') === -1) html = DARK + html;
    INDEX = html;
  }
  return INDEX;
}

app.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('html').send(getIndex());
});
app.get('/index.html', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('html').send(getIndex());
});

app.listen(PORT, () => {
  console.log('Сервер запущен');
  console.log('Админка:   ' + BASE + '/admin.html');
  console.log('Счётчик:   <script src="' + BASE + '/notice-widget.js?v=7"></script>');
});
