/* server-admin.js — подключение: в файле server.js добавьте строку
     require('./server-admin')(app);
   (после создания app и до app.listen). */
'use strict';
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// — Определение оператора и типа сети для гостей админки (пункт 22) —
const { enrichGuests, enrichIpMap } = require('./operator-enrich');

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
// Сколько хранить связку «тот же человек» по диапазону IP (для VPN-пулов)
const RANGE_LINK_WINDOW = 24 * 60 * 60 * 1000;
// Токены живут в памяти: после перезапуска сервера нужно войти заново
const sessions = new Set();

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !sessions.has(token)) return res.status(401).json({ error: 'unauthorized' });
  next();
}

// Проверка пароля из заголовка x-admin-pass (для классической админки)
function adminOk(req) {
  return (req.headers['x-admin-pass'] || '') === ADMIN_PASSWORD;
}
function num(v) { const n = Number(v); return (v === undefined || v === null || v === '' || isNaN(n)) ? null : n; }
function sec(t) { return Math.round((t || 0) / 1000); }

/* ---------- Усиленная проверка VPN по IP (база дата-центров и прокси) ---------- */
// Гость не может отключить или обмануть эту проверку — она работает на сервере
const vpnCache = new Map(); // ip -> { vpn, note, ts }

function checkIpVpn(ip, callback) {
  if (!ip || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|f[cd])/.test(ip)) {
    return callback(false, '', '');
  }
  const cached = vpnCache.get(ip);
  if (cached && Date.now() - cached.ts < 6 * 3600 * 1000) {
    return callback(cached.vpn, cached.note, cached.tz || '');
  }
  const url = 'http://ip-api.com/json/' + encodeURIComponent(ip) + '?fields=status,message,proxy,hosting,isp,timezone';
  fetch(url).then(r => r.json()).then(d => {
    const ok = d && d.status === 'success';
    const vpn = !!(ok && (d.proxy === true || d.hosting === true));
    const note = ok ? (d.hosting ? 'IP из дата-центра (характерно для VPN)' : (d.proxy ? 'IP отмечен как прокси/VPN' : '')) : 'нет данных';
    vpnCache.set(ip, { vpn, note, tz: ok ? (d.timezone || '') : '', ts: Date.now() });
    callback(vpn, note, ok ? (d.timezone || '') : '');
  }).catch(() => callback(false, '', ''));
}

/* ---------- Опознавание «тот же человек» ---------- */
// Порядок: 1) точный id (или любой из ранее виденных id этого человека)
//          2) точный отпечаток железа (fp)
//          3) мягкий отпечаток (soft) — устойчивые признаки железа,
//             когда точный fp «поплыл» (анти-трекер, VPN-расширение)
//          4) диапазон IP (VPN-пул) за сутки
function findGuest(visitors, b) {
  let v = visitors.find(x => x.id === b.id || (x.ids && x.ids.indexOf(String(b.id)) !== -1));
  if (v) return { v, matchedBy: 'id' };
  if (b.fp) {
    v = visitors.find(x => x.fp && x.fp === b.fp);
    if (v) return { v, matchedBy: 'fp' };
  }
  // Мягкий отпечаток: тот же экран, ядра, ОЗУ, GPU, ОС, браузер, пояс,
  // языки и аудио-сигнатура. Меняется только при реальной смене железа
  // или смене браузера/языка системы. Совпал при другом fp — вероятно,
  // это тот же гость, а не два разных человека.
  if (b.soft) {
    v = visitors.find(x => x.soft && x.soft === b.soft);
    if (v) return { v, matchedBy: 'soft' };
  }
  if (b.ipRange) {
    const limit = Date.now() - RANGE_LINK_WINDOW;
    v = visitors.find(x => x.ipRange && x.ipRange === b.ipRange && (x.lastSeen || 0) > limit);
    if (v) return { v, matchedBy: 'ipRange' };
  }
  return null;
}

module.exports = function attachAdmin(app) {
  app.use(express.json());

  // Разрешаем запросы с любого домена (сайт на Netlify, сервер отдельно).
  // Для безопасности можно заменить '*' на 'https://freshdeli-very.netlify.app'
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-pass');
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

    // Реальный IP соединения (за прокси Render ставит его в x-forwarded-for)
    const clientIp = req.headers['x-forwarded-for']
      ? String(req.headers['x-forwarded-for']).split(',')[0].trim()
      : (req.socket && req.socket.remoteAddress) || '';

    let v = null;
    let matchedBy = 'new';
    const found = findGuest(visitors, b);
    if (found) {
      v = found.v;
      matchedBy = found.matchedBy;
      // Запоминаем все ID этого человека (localStorage мог смениться — инкогнито, чистка)
      v.ids = v.ids || [];
      if (v.ids.indexOf(String(b.id)) === -1) v.ids.push(String(b.id));
      if (matchedBy !== 'id') {
        // Опознали не по id: подстраиваем основной id под текущий браузер гостя
        v.prevIds = v.prevIds || [];
        if (v.prevIds.indexOf(v.id) === -1) v.prevIds.push(v.id);
        v.id = String(b.id);
        v.identVia = matchedBy; // как опознали: fp, soft (вероятно тот же) или ipRange
      }
      if (now - (v.lastSeen || 0) > SESSION_GAP) {
        v.visits = (v.visits || 1) + 1; // вернулся после долгого отсутствия — новый визит
      }
    } else {
      v = { id: String(b.id), ids: [String(b.id)], visits: 1, firstSeen: now, pages: [] };
      visitors.push(v);
    }

    // История IP-адресов гостя (последние 10)
    if (clientIp) {
      v.ips = v.ips || [];
      if (v.ips.indexOf(clientIp) === -1) {
        v.ips.push(clientIp);
        if (v.ips.length > 10) v.ips = v.ips.slice(-10);
      }
      // Журнал подключений с временем: новая запись — когда IP сменился
      v.ipLog = v.ipLog || [];
      if (!v.ipLog.length || v.ipLog[v.ipLog.length - 1].ip !== clientIp) {
        v.ipLog.push({ t: now, ip: clientIp });
        if (v.ipLog.length > 50) v.ipLog = v.ipLog.slice(-50);
      }
    }

    const prevPath = v.curPath;
    // Приём полей от виджета. NEW: langs, adblock, notifPerm, battery, charging,
    // compass (компас телефона, Android), tilt (наклон/поведение телефона).
    // NEW: soft — мягкий отпечаток для опознания при «плавающем» точном fp
    const fields = ['source','city','region','ip','isp','lat','lon','model','os','browser','screen','lang',
      'battery','charging','curPath','fp','soft','ipRange','webrtcLeak','webrtcRange','vpn','vpnReason','tzName','tzo','browserCountry',
      'net','tabActive','touch','orient','gpu','langs','adblock','notifPerm','compass','tilt'];
    fields.forEach(f => { if (b[f] !== undefined && b[f] !== null && b[f] !== '') v[f] = b[f]; });
    v.lastSeen = now;
    if (b.curPath && b.curPath !== prevPath) {
      v.pages = v.pages || [];
      v.pages.push({ t: now, path: String(b.curPath) });
      if (v.pages.length > 50) v.pages = v.pages.slice(-50);
    }

    // Финальное VPN-решение: серверная проверка + сигналы виджета
    checkIpVpn(clientIp, (vpnByIp, note, ipTz) => {
      let reason = b.vpnReason || '';
      let isVpn = vpnByIp || !!b.vpn;
      if (vpnByIp && !reason) reason = note;
      // Серверная сверка часовых поясов: пояс устройства (от виджета) против пояса IP
      if (!isVpn && b.tzName && ipTz && b.tzName !== ipTz) {
        isVpn = true;
        reason = 'Часовой пояс устройства (' + b.tzName + ') не совпадает с поясом IP (' + ipTz + ')';
      }
      v.vpn = isVpn;
      v.vpnReason = isVpn ? reason : '';
      v.connectionIp = clientIp || v.connectionIp || '';
      // Расхождение: IP гео-сервиса и IP соединения разные (раздельный VPN-туннель)
      if (b.ip && clientIp && b.ip !== clientIp) {
        v.ipMismatch = true;
        if (!isVpn) { v.vpn = true; v.vpnReason = 'IP виджета и IP соединения не совпадают'; }
      }

      if (visitors.length > 5000) visitors.splice(0, visitors.length - 5000); // не растём бесконечно
      writeJSON(VISITORS_FILE, visitors);
      res.json({ ok: true, ident: matchedBy, vpn: isVpn });
    });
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

  /* ---------- АДМИНСКИЕ ЭНДПОИНТЫ (токен) ---------- */

  app.post('/api/admin/login', (req, res) => {
    if (req.body && req.body.password === ADMIN_PASSWORD) {
      const token = crypto.randomBytes(24).toString('hex');
      sessions.add(token);
      return res.json({ ok: true, token });
    }
    res.status(401).json({ error: 'Неверный пароль' });
  });

  // Полный список гостей
  app.get('/api/admin/visitors', requireAdmin, (req, res) => {
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();
    res.json(visitors.map(v => {
      const o = {};
      ['id','ids','prevIds','identVia','source','city','region','ip','connectionIp','isp','lat','lon','model','os','browser','screen','lang',
       'battery','charging','curPath','fp','soft','ipRange','webrtcLeak','webrtcRange','vpn','vpnReason','tzName','tzo','pages','visits','ips','firstSeen','lastSeen',
       'net','tabActive','touch','orient','gpu','langs','adblock','notifPerm','compass','tilt','ipLog']
        .forEach(f => { if (v[f] !== undefined) o[f] = v[f]; });
      o.online = now - (v.lastSeen || 0) < ONLINE_WINDOW;
      return o;
    }));
  });

  // Краткая статистика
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

  /* ---------- АДМИНСКИЕ ЭНДПОИНТЫ (классика: x-admin-pass) ---------- */

  // Данные для админки: stats + cities + guests
  app.get('/api/admin/data', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();
    const cities = {}, sources = {};
    visitors.forEach(v => {
      const c = v.city || 'Не определён';
      const s = v.source || 'Прямой заход';
      cities[c] = (cities[c] || 0) + 1;
      sources[s] = (sources[s] || 0) + 1;
    });
    const guests = visitors.map(v => ({
      vid: v.id,
      fp: String(v.fp || v.id || '').slice(0, 6),
      // Полный точный и мягкий отпечатки + способ опознания:
      // identVia = 'fp' (точно) / 'soft' (вероятно тот же гость) / 'ipRange' (VPN-пул)
      fpFull: v.fp || '',
      soft: v.soft || '',
      identVia: v.identVia || '',
      idsCount: (v.ids || []).length,
      model: v.model || 'Устройство не определено',
      online: now - (v.lastSeen || 0) < ONLINE_WINDOW,
      city: v.city || 'Не определён',
      country: v.region || '',
      os: v.os || '—',
      browser: v.browser || '—',
      source: v.source || 'Прямой заход',
      visits: v.visits || 1,
      ipsCount: (v.ips || []).length,
      lastPath: v.curPath || '/',
      ip: v.ip || '',
      connectionIp: v.connectionIp || '',
      vpn: !!v.vpn,
      vpnReason: v.vpnReason || '',
      webrtcLeak: v.webrtcLeak || '',
      ipRange: v.ipRange || '',
      isp: v.isp || '',
      screen: v.screen || '',
      lang: v.lang || '',
      tzName: v.tzName || '',
      lat: num(v.lat),
      lon: num(v.lon),
      firstSeen: sec(v.firstSeen),
      lastSeen: sec(v.lastSeen),
      pages: (v.pages || []).map(p => ({ p: p.path, t: sec(p.t) })),
      // NEW: сеть, вкладка, сенсор, ориентация, видеокарта, языки,
      // блокировщик, разрешения, батарея, компас и наклон
      net: v.net || '',
      tabActive: v.tabActive || '',
      touch: v.touch || '',
      orient: v.orient || '',
      gpu: v.gpu || '',
      langs: v.langs || '',
      adblock: v.adblock || '',
      notifPerm: v.notifPerm || '',
      battery: v.battery === undefined ? null : v.battery,
      charging: !!v.charging,
      compass: v.compass || '',
      tilt: v.tilt || '',
      // Оператор и тип сети (заполняется operator-enrich.js по IP)
      operator: '',
      netType: '',
      confidence: '',
      // История подключений: время + IP (свежие в конце, админка развернёт)
      ipLog: (v.ipLog || []).slice(-30).map(r => ({ t: sec(r.t), ip: r.ip }))
    }));
    // Собираем все IP из истории всех гостей и обогащаем их разом
    const histIps = [];
    guests.forEach(g => (g.ipLog || []).forEach(r => {
      if (r.ip && histIps.indexOf(r.ip) === -1) histIps.push(r.ip);
    }));
    enrichGuests(guests)
      .catch(() => {})
      .then(() => enrichIpMap(histIps).catch(() => new Map()))
      .then(map => {
        guests.forEach(g => (g.ipLog || []).forEach(r => {
          const e = map && map.get(r.ip);
          if (e) { r.operator = e.operator || ''; r.netType = e.netType || ''; r.confidence = e.confidence || ''; }
        }));
        res.json({
          stats: {
            total: guests.length,
            online: guests.filter(g => g.online).length,
            sources: Object.keys(sources).length
          },
          cities: Object.keys(cities).map(name => ({ name, count: cities[name] })),
          guests
        });
      });
  });

  // Уведомление: чтение
  app.get('/api/admin/notify_get', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    res.json({ active: !!n.active, text: n.text || '', color: n.color || 'info', full: !!site.closeSite, ts: sec(n.publishedAt) });
  });

  // Уведомление: публикация
  app.post('/api/admin/notify_set', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const b = req.body || {};
    const site = readJSON(SITE_FILE, {});
    site.notice = { active: true, text: String(b.text || ''), color: b.color || 'info', closeSite: !!b.full, publishedAt: Date.now() };
    site.closeSite = !!b.full;
    writeJSON(SITE_FILE, site);
    res.json({ ok: true });
  });

  // Уведомление: снятие
  app.post('/api/admin/notify_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    site.notice = { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 };
    site.closeSite = false;
    writeJSON(SITE_FILE, site);
    res.json({ ok: true });
  });

  // Уведомление через токен (новая админка), на всякий случай оставлено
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
    const site = readJSON(SITE_FILE, { notice: { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 } });
    site.notice = { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 };
    site.closeSite = false;
    writeJSON(SITE_FILE, site);
    res.json({ ok: true });
  });
};
