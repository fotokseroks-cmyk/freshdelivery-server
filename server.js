/*
 * freshdelivery-server — сервер трекинга посетителей и админки.
 * Запуск:  node server.js
 * Админка: http://адрес-сервера:3000/admin.html
 * Счётчик для сайта: <script src="http://адрес-сервера:3000/track.js"></script>
 * Зависимостей нет — npm install не нужен, только Node.js 18+.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const PASSWORD = '892640'; // ← СМЕНИТЕ ПАРОЛЬ на свой (после смены перезапустите сервер)
const PUBLIC_DIR = path.join(__dirname, 'public');
const DB_FILE = path.join(__dirname, 'db.json');

const ONLINE_SEC = 90;    // «в сети» = активность за последние 90 секунд
const SESSION_GAP = 1800; // пауза больше 30 минут = новый визит
const GEO_TTL = 86400;    // кэш гео-данных на сутки
const PING_MIN_GAP = 8;   // защита от спама: не чаще раза в 8 секунд

/* ---------- База: файл db.json ---------- */
let db = { visitors: {}, notify: null, geo: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) {}
let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (e) {}
  }, 1500);
}

/* ---------- Вспомогательное ---------- */
function refSource(ref) {
  if (!ref) return 'Прямой переход';
  let h = '';
  try { h = new URL(ref).hostname; } catch (e) { return 'Прямой переход'; }
  h = h.toLowerCase().replace(/^www\./, '');
  if (h.includes('google')) return 'Google';
  if (h.includes('yandex') || h.includes('ya.ru')) return 'Яндекс';
  if (h.includes('vk.com') || h.includes('vkontakte')) return 'ВКонтакте';
  if (h.includes('t.me') || h.includes('telegram')) return 'Telegram';
  if (h.includes('mail.ru')) return 'Mail.ru';
  if (h.includes('instagram')) return 'Instagram';
  return h ? 'С ' + h : 'Прямой переход';
}

function parseUA(ua) {
  ua = String(ua || '');
  let os = 'Неизвестно', osv = '';
  const a = ua.match(/Android\s+([\d.]+)/i);
  const w = ua.match(/Windows NT ([\d.]+)/i);
  const m = ua.match(/Mac OS X\s*([\d_]+)/i);
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (a) { os = 'Android'; osv = a[1]; }
  else if (w) { os = 'Windows'; osv = ({ '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' })[w[1]] || ''; }
  else if (m) { os = 'macOS'; osv = m[1].replace(/_/g, '.'); }
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Неизвестно';
  const list = [
    [/YaBrowser\/([\d.]+)/, 'Яндекс.Браузер '],
    [/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Edge '],
    [/OPR\/([\d.]+)/, 'Opera '],
    [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet '],
    [/Firefox\/([\d.]+)/, 'Firefox '],
    [/Chrome\/([\d.]+)/, 'Chrome ']
  ];
  for (const item of list) {
    const mm = ua.match(item[0]);
    if (mm) { browser = item[1] + mm[1].split('.')[0]; break; }
  }
  if (browser === 'Неизвестно') {
    const sv = ua.match(/Version\/([\d.]+).*Safari/);
    if (sv) browser = 'Safari ' + sv[1];
    else if (/Safari\//.test(ua)) browser = 'Safari';
  }

  let model = '';
  if (os === 'Android' && /\(([^)]+)\)/.test(ua)) {
    const parts = ua.match(/\(([^)]+)\)/)[1].split(';').map(s => s.trim());
    const i = parts.findIndex(p => /^android/i.test(p));
    if (i >= 0) {
      for (let j = i + 1; j < parts.length; j++) {
        const t = parts[j];
        if (/^[a-z]{2}(-[a-z]{2})?$/i.test(t)) continue;
        if (/^(wv|build)/i.test(t)) continue;
        model = t; break;
      }
    }
    if (model === 'K') model = '';
  }
  if (!model) {
    if (os === 'iPhone' || os === 'iPad') model = os;
    else if (os === 'Android') model = 'Android-устройство';
    else if (os === 'Windows') model = 'Компьютер';
    else if (os === 'macOS') model = 'Mac';
    else if (os === 'ChromeOS') model = 'Chromebook';
    else if (os === 'Linux') model = 'Компьютер';
    else model = 'Устройство';
  }
  return { os: os + (osv ? ' ' + osv : ''), browser, model };
}

function realIP(req) {
  const xf = req.headers['x-forwarded-for'];
  let ip = (xf ? String(xf).split(',')[0].trim() : '') || req.socket.remoteAddress || '';
  if (ip.indexOf('::ffff:') === 0) ip = ip.slice(7);
  return ip;
}
function isPrivate(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip.indexOf('127.') === 0) return true;
  if (ip.indexOf('192.168.') === 0 || ip.indexOf('10.') === 0) return true;
  if (ip.indexOf('172.') === 0) {
    const n = parseInt(ip.split('.')[1], 10);
    if (n >= 16 && n <= 31) return true;
  }
  return false;
}

function fpOf(vid) {
  let h = 5381;
  const s = String(vid);
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
}

/* ---------- Гео по IP (ip-api.com, кэш на сутки) ---------- */
function geoLookup(ip, cb) {
  const c = db.geo[ip];
  if (c && Date.now() / 1000 - c.ts < GEO_TTL) return cb(c);
  const url = 'http://ip-api.com/json/' + encodeURIComponent(ip) +
    '?lang=ru&fields=status,country,city,lat,lon,proxy,hosting,isp';
  fetch(url).then(r => r.json()).then(j => {
    let g = null;
    if (j && j.status === 'success') {
      g = { country: j.country || '', city: j.city || '', lat: j.lat, lon: j.lon,
            vpn: !!(j.proxy || j.hosting), isp: j.isp || '', ts: Math.floor(Date.now() / 1000) };
    } else {
      g = { country: '', city: '', lat: null, lon: null, vpn: false, isp: '', ts: Math.floor(Date.now() / 1000) };
    }
    db.geo[ip] = g; save();
    cb(g);
  }).catch(() => cb(null));
}
function applyGeo(v) {
  if (isPrivate(v.ip)) return;
  geoLookup(v.ip, g => {
    const cur = db.visitors[v.vid];
    if (!cur || cur.ip !== v.ip) return; // IP сменился, пока шёл запрос — не перезаписываем
    if (g) {
      cur.country = g.country; cur.city = g.city;
      cur.lat = g.lat; cur.lon = g.lon; cur.vpn = g.vpn; cur.isp = g.isp;
      save();
    }
  });
}

/* ---------- Приём сигналов гостей ---------- */
let pingCounter = 0;
function handlePing(d, req, res) {
  const vid = String(d.v || '').replace(/[^a-z0-9]/g, '').slice(0, 64);
  if (!vid) { res.writeHead(400); return res.end(); }
  const now = Math.floor(Date.now() / 1000);
  const isLeave = d.ev === 'leave';
  const v = db.visitors[vid];
  if (!isLeave && v && now - (v.lastSeen || 0) < PING_MIN_GAP) {
    res.writeHead(204); return res.end();
  }
  const ip = realIP(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 300);
  const screen = (String(d.w || '') + '\u00d7' + String(d.h || '')).slice(0, 20);
  const lang = String(d.lang || '').slice(0, 20);
  const p = (String(d.path || '/').slice(0, 300)) || '/';
  const source = refSource(String(d.ref || ''));

  if (!v) {
    db.visitors[vid] = {
      vid, firstSeen: now, lastSeen: now, visits: 1,
      ip, ua, screen, lang, source, lastPath: p,
      country: '', city: '', lat: null, lon: null, vpn: false, isp: '',
      pages: [{ p: p, t: now, s: source }]
    };
    applyGeo(db.visitors[vid]);
  } else if (!isLeave && now - v.lastSeen > SESSION_GAP) {
    v.visits = (v.visits || 1) + 1;
    v.lastSeen = now; v.ip = ip; v.ua = ua; v.screen = screen; v.lang = lang;
    v.source = source; v.lastPath = p;
    v.pages = [{ p: p, t: now, s: source }].concat(v.pages || []).slice(0, 40);
    applyGeo(v);
  } else {
    v.lastSeen = now; v.ip = ip; v.ua = ua; v.screen = screen; v.lang = lang; v.lastPath = p;
    const pages = v.pages || [];
    if (!pages.length || pages[0].p !== p) {
      pages.unshift({ p: p, t: now, s: source });
      if (pages.length > 40) pages.length = 40;
      if (source && source !== 'Прямой переход') v.source = source;
    } else {
      pages[0].t = now;
    }
    v.pages = pages;
  }

  if (++pingCounter % 500 === 0) {
    const cutoff = now - 180 * 86400;
    for (const k of Object.keys(db.visitors)) {
      if (db.visitors[k].lastSeen < cutoff) delete db.visitors[k];
    }
    for (const k of Object.keys(db.geo)) {
      if (now - db.geo[k].ts > 30 * 86400) delete db.geo[k];
    }
  }
  save();
  res.writeHead(204); res.end();
}

/* ---------- Данные для админки ---------- */
function adminData() {
  const now = Math.floor(Date.now() / 1000);
  let geoBudget = 5;
  for (const vid of Object.keys(db.visitors)) {
    const v = db.visitors[vid];
    if (!v.city && v.ip && !isPrivate(v.ip) && geoBudget > 0) { geoBudget--; applyGeo(v); }
  }
  const sources = new Set();
  const guests = [];
  for (const vid of Object.keys(db.visitors)) {
    const v = db.visitors[vid];
    const u = parseUA(v.ua);
    if (v.source) sources.add(v.source);
    guests.push({
      vid: v.vid, fp: fpOf(v.vid), online: now - (v.lastSeen || 0) <= ONLINE_SEC,
      model: u.model, os: u.os, browser: u.browser,
      ip: v.ip || '', city: v.city || 'Неизвестно', country: v.country || '',
      lat: (v.lat == null ? null : v.lat), lon: (v.lon == null ? null : v.lon), vpn: !!v.vpn,
      screen: v.screen || '', lang: v.lang || '',
      source: v.source || 'Прямой переход', visits: v.visits || 1,
      firstSeen: v.firstSeen || 0, lastSeen: v.lastSeen || 0,
      lastPath: v.lastPath || '/',
      pages: (v.pages || []).slice(0, 15).map(x => ({ p: x.p, t: x.t }))
    });
  }
  guests.sort((a, b) => b.lastSeen - a.lastSeen);
  const cmap = new Map();
  for (const g of guests) {
    const key = g.city || 'Неизвестно';
    if (!cmap.has(key)) cmap.set(key, { name: key, count: 0, guests: [] });
    const c = cmap.get(key);
    c.count++;
    c.guests.push({ vid: g.vid, fp: g.fp, model: g.model, os: g.os, online: g.online, lastSeen: g.lastSeen, lastPath: g.lastPath, ip: g.ip });
  }
  const cities = Array.from(cmap.values()).sort((a, b) => b.count - a.count);
  return {
    now: now,
    stats: { total: guests.length, online: guests.filter(g => g.online).length, sources: sources.size },
    cities: cities,
    guests: guests
  };
}

/* ---------- HTTP-обвязка ---------- */
function setCORS(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-admin-pass');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}
function sendJSON(res, obj, status) {
  res.writeHead(status || 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req, cb) {
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
  req.on('end', () => cb(body));
}
function send204(res) { res.writeHead(204); res.end(); }

/* ---------- JS-счётчик для сайта ---------- */
const TRACK_JS = `(function(){
  var base = __BASE__;
  var vid = null;
  try { vid = localStorage.getItem('fd_vid'); } catch (e) {}
  if (!vid || vid.length < 8) {
    vid = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem('fd_vid', vid); } catch (e) {}
  }
  function send(ev) {
    var d = { v: vid, ev: ev, path: location.pathname + location.search,
      ref: document.referrer || '', w: screen.width, h: screen.height,
      lang: String(navigator.language || '').slice(0, 20) };
    try { fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(d), keepalive: true, credentials: 'omit' }); } catch (e) {}
  }
  send('visit');
  var lastPath = location.pathname + location.search;
  setInterval(function () { send('ping'); }, 10000);
  setInterval(function () {
    var p = location.pathname + location.search;
    if (p !== lastPath) { lastPath = p; send('page'); }
  }, 2000);
  window.addEventListener('beforeunload', function () { send('leave'); });

  var COLORS = { info: '#2563eb', warn: '#d97706', danger: '#dc2626' };
  var nHash = null;
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function applyNotify(n) {
    if (!n || typeof n !== 'object') return;
    var hash = JSON.stringify([n.text, n.color, n.full]);
    if (hash === nHash) return;
    nHash = hash;
    var bar = document.getElementById('fd-notify');
    var full = document.getElementById('fd-fullscreen');
    if (bar) bar.remove();
    if (full) full.remove();
    document.body.style.paddingTop = '';
    document.documentElement.style.overflow = '';
    if (!n.text) return;
    if (n.full) {
      var f = document.createElement('div');
      f.id = 'fd-fullscreen';
      f.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0b1220;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:system-ui,-apple-system,Arial,sans-serif;';
      f.innerHTML = '<div style="max-width:560px"><div style="font-size:42px;margin-bottom:14px">\\uD83D\\uDEE1\\uFE0F</div><div style="font-size:20px;font-weight:600;line-height:1.45;white-space:pre-wrap">' + esc(n.text) + '</div></div>';
      document.documentElement.style.overflow = 'hidden';
      document.body.appendChild(f);
    } else {
      var b = document.createElement('div');
      b.id = 'fd-notify';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483646;background:' + (COLORS[n.color] || COLORS.info) +
        ';color:#fff;padding:10px 16px;text-align:center;font:14px/1.4 system-ui,-apple-system,Arial,sans-serif;white-space:pre-wrap;';
      b.textContent = n.text;
      document.body.appendChild(b);
      document.body.style.paddingTop = b.offsetHeight + 'px';
    }
  }
  function poll() {
    fetch(base + '?notify=1', { credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(applyNotify)
      .catch(function () {});
  }
  poll();
  setInterval(poll, 30000);
});`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

function serveStatic(pathname, res) {
  let p = (pathname === '/' ? '/index.html' : pathname);
  p = path.normalize(p).replace(/^(\.\.[\/\\])+/, '');
  const file = path.join(PUBLIC_DIR, p);
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Не найдено');
    }
    const headers = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' };
    if (p === '/admin.html') headers['X-Robots-Tag'] = 'noindex, nofollow';
    res.writeHead(200, headers);
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  const pathname = u.pathname;
  setCORS(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  /* --- счётчик для сайта по /track.js --- */
  if (pathname === '/track.js' && req.method === 'GET') {
    const host = req.headers.host || ('localhost:' + PORT);
    const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
    const base = proto + '://' + host + '/api/track';
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(TRACK_JS.replace('__BASE__', JSON.stringify(base)));
  }

  /* --- трекинг --- */
  if (pathname === '/api/track') {
    if (u.searchParams.get('notify')) {
      const n = db.notify;
      return sendJSON(res, n ? { text: n.text, color: n.color, full: n.full } : { text: '' });
    }
    if (req.method === 'GET') {
      const host = req.headers.host || ('localhost:' + PORT);
      const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
      const base = proto + '://' + host + '/api/track';
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(TRACK_JS.replace('__BASE__', JSON.stringify(base)));
    }
    if (req.method === 'POST') {
      return readBody(req, body => {
        let d = {};
        try { d = JSON.parse(body); } catch (e) {}
        return handlePing(d, req, res);
      });
    }
    res.writeHead(405); return res.end();
  }

  /* --- API админки (нужен заголовок x-admin-pass) --- */
  if (pathname.indexOf('/api/admin/') === 0) {
    if (req.headers['x-admin-pass'] !== PASSWORD) return sendJSON(res, { err: 'unauthorized' }, 401);
    if (pathname === '/api/admin/data' && req.method === 'GET') return sendJSON(res, adminData());
    if (pathname === '/api/admin/notify_get' && req.method === 'GET') {
      return sendJSON(res, db.notify || { text: '', color: 'info', full: 0, ts: 0 });
    }
    if (pathname === '/api/admin/notify_set' && req.method === 'POST') {
      return readBody(req, body => {
        let d = {};
        try { d = JSON.parse(body); } catch (e) {}
        const text = String(d.text || '').trim().slice(0, 300);
        if (!text) return sendJSON(res, { ok: false, err: 'Пустой текст' });
        const color = ['info', 'warn', 'danger'].indexOf(d.color) >= 0 ? d.color : 'info';
        db.notify = { text: text, color: color, full: d.full ? 1 : 0, ts: Math.floor(Date.now() / 1000) };
        save();
        return sendJSON(res, { ok: true });
      });
    }
    if (pathname === '/api/admin/notify_clear' && req.method === 'POST') {
      db.notify = null; save();
      return sendJSON(res, { ok: true });
    }
    return sendJSON(res, { err: 'unknown api' }, 404);
  }

  /* --- статика из public --- */
  serveStatic(pathname, res);
});

server.listen(PORT, () => {
  console.log('Сервер запущен: http://localhost:' + PORT);
  console.log('Админка:         http://localhost:' + PORT + '/admin.html');
  console.log('Счётчик:         <script src="http://адрес-сервера:' + PORT + '/track.js"></script>');
});
