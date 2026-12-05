/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне.
   FIX v2: index.html теперь один — в корне репозитория. Папочная копия
   (public/index.html) больше не участвует и её можно удалить.
   FIX v2: перед отправкой гостю сервер сам вырезает старый сниппет
   скрытия (__FD_NOTICE_STATE), если он где-то остался, и выставляет
   свежую версию виджета ?v=5. Правки в index.html больше не могут
   навредить странице. */
'use strict';
const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BASE = 'https://freshdelivery-server.onrender.com';

app.disable('x-powered-by');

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
    /* Вырезаем ТОЛЬКО целые блоки <script>...</script>, внутри которых
       есть маркеры старого кода уведомлений. Функция-проверщик не даёт
       регулярке «съесть» соседние скрипты страницы. */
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
