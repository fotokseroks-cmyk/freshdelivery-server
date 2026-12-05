/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне.
   v3: добавлен СЕРВЕРНЫЙ щит. Когда сайт закрыт, сервер вообще не отдаёт
   index.html и файлы сайта — гость при любом обновлении (включая Ctrl+F5)
   видит только страницу «Сайт на профилактике». Админка остаётся доступной.
   Управление щитом: /api/admin/site-shield?pass=ПАРОЛЬ&mode=close|open|status
   Для постоянного закрытия (переживает перезапуск) поставь в Render
   переменную окружения SITE_CLOSED=1. */
'use strict';
const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BASE = 'https://freshdelivery-server.onrender.com';

app.disable('x-powered-by');

/* ==================== СЕРВЕРНЫЙ ЩИТ ==================== */

/* Впиши сюда свой админ-пароль (как в админ-панели) */
const ADMIN_PASS = 'ВПИШИ_СВОЙ_АДМИН_ПАРОЛЬ';

const STATUS_FILE = path.join(__dirname, 'data', 'site-status.json');

function siteClosed() {
  /* Переменная окружения главнее файла: SITE_CLOSED=1 — закрыт всегда,
     SITE_CLOSED=0 — открыт всегда. Иначе смотрим файл. */
  if (process.env.SITE_CLOSED === '1') return true;
  if (process.env.SITE_CLOSED === '0') return false;
  try {
    return JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')).closed === true;
  } catch (e) {
    return false; /* файла нет — сайт считается открытым */
  }
}

function setSiteClosed(v) {
  fs.mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ closed: !!v, at: new Date().toISOString() }));
}

const MAINT_HTML = '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>FreshDelivery — на профилактике</title>' +
  '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
  'background:#0d1117;color:#e6edf3;font-family:Arial,sans-serif}' +
  '.msg{text-align:center}.msg h1{font-size:22px;font-weight:normal;margin:0}</style></head>' +
  '<body><div class="msg"><h1>Сайт на профилактике</h1></div></body></html>';

/* Щит работает ДО всех остальных маршрутов: закрытый сайт не отдаётся
   никому, кроме админки и служебных адресов. */
app.use(function shield(req, res, next) {
  if (!siteClosed()) {
    /* открытый сайт тоже не кэшируем — старая версия не застрянет в браузере */
    if (req.path === '/' || req.path === '/index.html') res.set('Cache-Control', 'no-store');
    return next();
  }
  const p = req.path;
  if (p === '/health' || p.startsWith('/admin') || p.startsWith('/api/admin')) return next();
  res.set('Cache-Control', 'no-store');
  res.status(503).type('html').send(MAINT_HTML);
});

/* Управление щитом из браузера (используй только для себя) */
app.get('/api/admin/site-shield', (req, res) => {
  if (req.query.pass !== ADMIN_PASS) return res.status(403).send('Неверный пароль');
  if (req.query.mode === 'close') {
    setSiteClosed(true);
    return res.type('html').send('Щит ВКЛЮЧЁН — сайт закрыт. Чтобы открыть: тот же адрес с mode=open');
  }
  if (req.query.mode === 'open') {
    setSiteClosed(false);
    return res.type('html').send('Щит ВЫКЛЮЧЕН — сайт открыт');
  }
  return res.type('html').send('Щит сейчас: ' + (siteClosed() ? 'ВКЛЮЧЁН (сайт закрыт)' : 'ВЫКЛЮЧЕН (сайт открыт)'));
});

/* ==================== конец щита ==================== */

/* Все маршруты /api/track, /api/notice, /api/admin/* — из server-admin.js */
require('./server-admin')(app);

/* Здоровье для проверки */
app.get('/health', (req, res) => res.json({ ok: true }));

/* Статика: admin.html, notice-widget.js и медиа из public/ */
app.use(express.static(path.join(__dirname, 'public')));

/* Главная страница из корня: чистим сниппет, выставляем ?v=5,
   вставляем виджет, если его нет в файле */
let INDEX = null;
function getIndex() {
  if (!INDEX) {
    let html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, function (m) {
      return /__FD_NOTICE_STATE|fd_notice_v1|fdMyAudio/.test(m) ? '' : m;
    });
    html = html.replace(/(notice-widget\.js)(\?v=\d+)?/g, '$1?v=5');
    if (!html.includes('notice-widget.js')) {
      html = html.replace('</body>', '<script src="' + BASE + '/notice-widget.js?v=5"></script></body>');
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
  console.log('Счётчик:   <script src="' + BASE + '/notice-widget.js?v=5"></script>');
});
