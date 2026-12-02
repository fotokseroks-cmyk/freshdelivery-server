/* server-admin.js — подключение: в файле server.js добавьте строку
     require('./server-admin')(app);
   (после создания app и до app.listen). */
'use strict';
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '892640'; // пароль из админки
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
const VISITORS_FILE = path.join(DATA_DIR, 'visitors.json');
const SITE_FILE = path.join(DATA_DIR, 'site.json');

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Сколько минут считать посетителя «в сети» с последнего пинга
const ONLINE_WINDOW = 2 * 60 * 1000;
// Если гость отсутствовал дольше 30 минут — новый заход считается новым визитом
const SESSION_GAP = 30 * 60 * 1000;
// Токены живут в памяти: после перезапуска сервера нужно войти заново
const sessions = new Set();

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !sessions.has(token)) return res.status(401).json({ error: 'unauthorized' });
  next();
}

module.exports = function attachAdmin(app) {
  app.use(express.json());

  // Разрешаем запросы с любого домена (сайт на Netlify, сервер отдельно).
  // Для безопасности можно заменить '*' на 'https://freshdeli-very.netlify.app'
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  /* ---------- ПУБЛИЧНЫЕ ЭНДПОИНТЫ (вызывает скрипт на сайте) ---------- */

  // Пинг посетителя: скрипт notice-widget.js шлёт его каждые 30 секунд
  app.post('/api/track', (req, res) => {
    const b = req.body || {};
    if (!b.id) return res.status(400).json({ error: 'no id' });
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();
    let v = visitors.find(x => x.id === b.id);
    if (!v) {
      v = { id: String(b.id), visits: 1, firstSeen: now, pages: [] };
      visitors.push(v);
    } else if (now - (v.lastSeen || 0) > SESSION_GAP) {
      v.visits = (v.visits || 1) + 1; // вернулся после долгого отсутствия — новый визит
    }
    const prevPath = v.curPath;
    const fields = ['source','city','region','ip','isp','lat','lon','model','os','browser','screen','lang','battery','charging','curPath'];
    fields.forEach(f => { if (b[f] !== undefined && b[f] !== null && b[f] !== '') v[f] = b[f]; });
    v.lastSeen = now;
    if (b.curPath && b.curPath !== prevPath) {
      v.pages = v.pages || [];
      v.pages.push({ t: now, path: String(b.curPath) });
      if (v.pages.length > 50) v.pages = v.pages.slice(-50);
    }
    if (visitors.length > 5000) visitors.splice(0, visitors.length - 5000); // не растём бесконечно
    writeJSON(VISITORS_FILE, visitors);
    res.json({ ok: true });
  });

  // Текущее уведомление и статус закрытия сайта
  app.get('/api/notice', (req, res) => {
    const site = readJSON(SITE_FILE, { notice: { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 } });
    const n = site.notice || {};
    res.json({
      active: !!n.active,
      text: n.text || '',
      color: n.color || 'info',
      closeSite: !!site.closeSite,
      publishedAt: n.publishedAt || 0
    });
  });

  /* ---------- АДМИНСКИЕ ЭНДПОИНТЫ (вызывает admin.html) ---------- */

  app.post('/api/admin/login', (req, res) => {
    if (req.body && req.body.password === ADMIN_PASSWORD) {
      const token = crypto.randomBytes(24).toString('hex');
      sessions.add(token);
      return res.json({ ok: true, token });
    }
    res.status(401).json({ error: 'Неверный пароль' });
  });

  // Полный список гостей — им живёт вкладка «Посетители»
  app.get('/api/admin/visitors', requireAdmin, (req, res) => {
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();
    res.json(visitors.map(v => {
      const o = {};
      ['id','source','city','region','ip','isp','lat','lon','model','os','browser','screen','lang','battery','charging','curPath','pages','visits','firstSeen','lastSeen'].forEach(f => { if (v[f] !== undefined) o[f] = v[f]; });
      o.online = now - (v.lastSeen || 0) < ONLINE_WINDOW;
      return o;
    }));
  });

  // Краткая статистика (на будущее)
  app.get('/api/admin/stats', requireAdmin, (req, res) => {
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();
    const online = visitors.filter(v => now - (v.lastSeen || 0) < ONLINE_WINDOW);
    const cities = {}, sources = {};
    let total = 0;
    for (const v of visitors) {
      total += v.visits || 1;
      const c = v.city || 'Не определён';
      const s = v.source || 'Прямой заход';
      cities[c] = (cities[c] || 0) + 1;
      sources[s] = (sources[s] || 0) + 1;
    }
    res.json({ total, online: online.length, sources: Object.keys(sources).length, cities });
  });

  app.get('/api/admin/notice', requireAdmin, (req, res) => {
    const site = readJSON(SITE_FILE, { notice: { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 } });
    const n = site.notice || {};
    res.json({ active: !!n.active, text: n.text || '', color: n.color || 'info', closeSite: !!site.closeSite, publishedAt: n.publishedAt || 0 });
  });

  app.post('/api/admin/notice', requireAdmin, (req, res) => {
    const { text = '', color = 'info', closeSite = false } = req.body || {};
    const site = readJSON(SITE_FILE, {});
    site.notice = { active: true, text: String(text), color, closeSite: !!closeSite, publishedAt: Date.now() };
    site.closeSite = !!closeSite;
    writeJSON(SITE_FILE, site);
    res.json({ ok: true });
  });

  app.delete('/api/admin/notice', requireAdmin, (req, res) => {
    const site = readJSON(SITE_FILE, {});
    site.notice = { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 };
    site.closeSite = false;
    writeJSON(SITE_FILE, site);
    res.json({ ok: true });
  });
};
