/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне.
   v6: щит и публикация — единое целое:
   - «Опубликовать» в админке → сайт скрыт, гости видят тёмный экран
     с обложкой, музыкой и текстом;
   - «Снять публикацию» → тёмный экран исчезает, сайт снова открыт и работает.
   Ручной запасной вариант (не обязателен):
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=open  — открыть сайт всегда,
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=close — закрыть всегда,
   .../api/admin/site-shield?pass=ПАРОЛЬ&mode=auto  — вернуть авто-режим (за публикацией). */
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

/* Ручной режим (mode=open / mode=close), если задан — он главнее авто-режима */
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

/* Авто-режим: щит следует за публикацией. Состояние узнаём у того же
   API, который слушает виджет. Результат кэшим на 3 секунды. */
const PROBE = { at: 0, active: false };

function published(j) {
  if (!j || typeof j !== 'object') return false;
  if (j.notice === null || j.data === null || j.item === null) return false;
  if (j.active === false || j.published === false) return false;
  const IGNORE = { ok: 1, status: 1, success: 1, error: 1, message: 1, ts: 1, time: 1, at: 1, volume: 1 };
  for (const k in j) {
    if (IGNORE[k]) continue;
    const v = j[k];
    if (v === true) return true;
    if (typeof v === 'string' && v.trim()) return true;
    if (Array.isArray(v) && v.length) return true;
    if (v && typeof v === 'object' && Object.keys(v).length) return true;
  }
  return false;
}

function noticeActive(cb) {
  if (Date.now() - PROBE.at < 3000) return cb(PROBE.active);
  fetch(BASE + '/api/notice')
    .then(r => (r.ok ? r.json() : null))
    .then(j => { PROBE.active = published(j); PROBE.at = Date.now(); cb(PROBE.active); })
    .catch(() => { PROBE.active = false; PROBE.at = Date.now(); cb(false); });
}

/* Тёмная страница-заглушка с виджетом */
const MAINT_HTML = '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>FreshDelivery</title>' +
  '<style>body{margin:0;min-height:100vh;background:#0d1117;' +
  'font-family:Arial,sans-serif}</style></head>' +
  '<body><script src="' + BASE + '/notice-widget.js?v=6"></script></body></html>';

function closedResponse(req, res, next) {
  const p = req.path;
  if (p === '/health' || p === '/notice-widget.js' || p === '/api/notice' ||
      p.startsWith('/admin') || p.startsWith('/api/admin') ||
      p.startsWith('/uploads') || p.startsWith('/media')) return next();
  res.set('Cache-Control', 'no-store');
  res.status(503).type('html').send(MAINT_HTML);
}

/* Щит работает ДО всех остальных маршрутов */
app.use(function shield(req, res, next) {
  const manual = manualMode();
  if (manual === 'open') { res.set('Cache-Control', 'no-store'); return next(); }
  if (manual === 'close') return closedResponse(req, res, next);
  noticeActive(function (active) {
    if (active) closedResponse(req, res, next);
    else { res.set('Cache-Control', 'no-store'); next(); }
  });
});

/* Ручной переключатель (запасной, без него всё работает само) */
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

/* Все маршруты /api/track, /api/notice, /api/admin/* — из server-admin.js */
require('./server-admin')(app);

/* Здоровье для проверки */
app.get('/health', (req, res) => res.json({ ok: true }));

/* Статика: admin.html, notice-widget.js и медиа из public/ */
app.use(express.static(path.join(__dirname, 'public')));

/* Главная страница из корня: чистим сниппет, выставляем ?v=6,
   вставляем виджет, если его нет в файле */
let INDEX = null;
function getIndex() {
  if (!INDEX) {
    let html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, function (m) {
      return /__FD_NOTICE_STATE|fd_notice_v1|fdMyAudio/.test(m) ? '' : m;
    });
    html = html.replace(/(notice-widget\.js)(\?v=\d+)?/g, '$1?v=6');
    if (!html.includes('notice-widget.js')) {
      html = html.replace('</body>', '<script src="' + BASE + '/notice-widget.js?v=6"></script></body>');
    }
    INDEX = html;
  }
  return INDEX;
}

app.get('/', (req, res) => res.type('html').send(getIndex()));
app.get('/index.html', (req, res) => res.type('html').send(getIndex()));

app.listen(PORT, () => {
  console.log('Сервер запущен');
  console.log('Админка:   ' + BASE + '/admin.html');
  console.log('Счётчик:   <script src="' + BASE + '/notice-widget.js?v=6"></script>');
});
