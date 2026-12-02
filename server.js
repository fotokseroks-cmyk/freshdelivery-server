/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне. */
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

/* Статика: admin.html, notice-widget.js и сайт из public/ */
app.use(express.static(path.join(__dirname, 'public')));

/* Главная страница из корня, со вставкой виджета, если его нет в файле */
let INDEX = null;
function getIndex() {
  if (!INDEX) {
    let html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    if (!html.includes('notice-widget.js')) {
      html = html.replace('</body>', '<script src="' + BASE + '/notice-widget.js"></script></body>');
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
  console.log('Счётчик:   <script src="' + BASE + '/notice-widget.js"></script>');
});
