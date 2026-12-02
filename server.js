/* freshdelivery-server — версия на Express.
   Файлы: server-admin.js (API), public/ (admin.html, notice-widget.js), index.html в корне. */
'use strict';
const express = require('express');
const path = require('path');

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

/* Главная страница лежит в корне репозитория */
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.listen(PORT, () => {
  console.log('Сервер запущен');
  console.log('Админка:   ' + BASE + '/admin.html');
  console.log('Счётчик:   <script src="' + BASE + '/notice-widget.js"></script>');
});
