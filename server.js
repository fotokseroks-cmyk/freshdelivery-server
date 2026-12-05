/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне.
   v5: серверный щит закрыт по умолчанию. Когда закрыт, сервер НЕ отдаёт
   index.html и файлы сайта, но отдаёт тёмную страницу с виджетом —
   гости видят публикацию из админки (фото, музыка, текст),
   а сам сайт полностью скрыт, в исходном коде его нет.
   Открыть сайт: /api/admin/site-shield?pass=ПАРОЛЬ&mode=open
   Переменная окружения SITE_CLOSED главнее всего: 1 — закрыт всегда,
   0 — открыт всегда. */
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

function siteClosed() {
  /* Переменная окружения главнее файла: SITE_CLOSED=1 — закрыт всегда,
     SITE_CLOSED=0 — открыт всегда. */
  if (process.env.SITE_CLOSED === '1') return true;
  if (process.env.SITE_CLOSED === '0') return false;
  try {
    const v = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')).closed;
    return v === false ? false : true;
  } catch (e) {
    return true; /* файла нет — сайт ЗАКРЫТ по умолчанию */
  }
}

function setSiteClosed(v) {
  fs.mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ closed: !!v, at: new Date().toISOString() }));
}

/* Тёмная страница-заглушка с виджетом: на ней работает публикация
   из админки (фото, музыка, текст), а сайт скрыт за ней */
const MAINT_HTML = '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>FreshDelivery</title>' +
  '<style>body{margin:0;min-height:100vh;background:#0d1117;' +
  'font-family:Arial,sans-serif}</style></head>' +
  '<body><script src="' + BASE + '/notice-widget.js?v=5"></script></body></html>';

/* Щит работает ДО всех остальных маршрутов: закрытый сайт не отдаётся
   никому, кроме админки, служебных адресов и самого виджета с публикацией. */
app.use(function shield(req, res, next) {
  if (!siteClosed()) {
    /* открытый сайт тоже не кэшируем — старая версия не застрянет в браузере */
    if (req.path === '/' || req.path === '/index.html') res.set('Cache-Control', 'no-store');
    return next();
  }
  const p = req.path;
  if (p === '/health' || p === '/notice-widget.js' || p === '/api/notice' ||
      p.startsWith('/admin') || p.startsWith('/api/admin') ||
      p.startsWith('/uploads') || p.startsWith('/media')) return next();
  res.set('Cache-Control', 'no-store');
  res.status(503).type('html').send(MAINT_HTML);
});

/* Управление щитом (для себя): mode=open — открыть сайт, mode=close — закрыть,
   без mode — показать текущий статус. Без верного пароля не работает. */
app.get('/api/admin/site-shield', (req, res) => {
  if (req.query.pass !== ADMIN_PASS) return res.status(403).send('Неверный пароль');
  if (req.query.mode === 'close') {
    setSiteClosed(true);
    return res.type('html').send('Щит ВКЛЮЧЁН — сайт закрыт (на заглушке работает публикация)');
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
