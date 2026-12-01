// ============================================================
// server.js — FreshDelivery v9
// Запуск: node server.js
// Админка: public/admin.html, трекер: public/track.js
// ============================================================
const express = require('express');
const http = require('http');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.set('trust proxy', true); // ВАЖНО: без этого Render отдаёт всем один служебный IP
app.use(express.json({ limit: '1mb' }));

const PORT = process.env.PORT || 3000;
const ADMIN_PASS = '892640';
const TOKEN = crypto.createHmac('sha256', 'freshdelivery-secret-v9').update(ADMIN_PASS).digest('hex');
const ONLINE_MS = 70 * 1000;          // «в сети» = подавал признаки жизни за последние 70 сек
const NEW_VISIT_MS = 30 * 60 * 1000;  // вернулся через 30+ минут = новый визит

// ---------------- CORS ----------------
app.use(function (req, res, next) {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  next();
});

// ---------------- база гостей (в памяти) ----------------
const visitors = {}; // vid -> запись

function realIP(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.ip || '';
}

function parseUA(ua) {
  ua = ua || '';
  let browser = 'Неизвестный браузер';
  if (/YaBrowser/.test(ua)) browser = 'Яндекс.Браузер';
  else if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR|Opera/.test(ua)) browser = 'Opera';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  let os = '—', model = '';
  if (/Android/.test(ua)) {
    os = 'Android';
    const m = /Android ([\d.]+)/.exec(ua);
    if (m) model = 'Android ' + m[1];
  } else if (/iPhone|iPad/.test(ua)) os = 'iOS';
  else if (/Windows/.test(ua)) os = 'Windows 10/11';
  else if (/Mac OS/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  return { os: os, browser: browser, model: model };
}

// гео-данные по IP (ip-api.com, бесплатно, без ключа)
function geoLookup(ip, cb) {
  const url = 'http://ip-api.com/json/' + encodeURIComponent(ip) +
    '?lang=ru&fields=status,country,city,lat,lon,proxy,hosting,isp';
  http.get(url, function (res) {
    let d = '';
    res.on('data', function (c) { d += c; });
    res.on('end', function () {
      try {
        const j = JSON.parse(d);
        if (j.status === 'success') {
          cb({ city: j.city, country: j.country, lat: j.lat, lon: j.lon,
               vpn: !!(j.proxy || j.hosting), isp: j.isp });
        } else cb(null);
      } catch (e) { cb(null); }
    });
  }).on('error', function () { cb(null); });
}

function applyGeo(v, ip) {
  geoLookup(ip, function (g) {
    if (!g) return;
    // не перетираем, если IP снова сменился, пока шел запрос
    if (v.ip !== ip) return;
    v.city = g.city; v.country = g.country; v.lat = g.lat; v.lon = g.lon;
    v.vpn = g.vpn; v.isp = g.isp;
  });
}

function sourceFrom(ref) {
  if (!ref) return 'Прямой заход';
  try { return new URL(ref).hostname || 'Прямой заход'; }
  catch (e) { return 'Прямой заход'; }
}

// ---------------- трекинг: визит ----------------
app.post('/api/track', function (req, res) {
  const b = req.body || {};
  const vid = b.vid;
  if (!vid) { res.json({ ok: false }); return; }

  const now = Date.now();
  const ip = realIP(req);
  const ua = parseUA(b.ua);
  let v = visitors[vid];

  if (!v) {
    // новый гость
    v = visitors[vid] = {
      vid: vid, fp: b.fp || vid,
      ip: ip, ipHistory: [],
      visits: 1, firstSeen: now, lastSeen: now,
      pages: [{ p: b.page || '/', t: now }],
      curPath: b.page || '/', curPathSince: now,
      screen: b.screen || '', lang: b.lang || '', tz: b.tz || '',
      city: null, country: null, lat: null, lon: null, vpn: false, isp: null,
      gps: null,
      acts: { clicks: 0, moves: 0, scrolls: 0 },
      model: ua.model, os: ua.os, browser: ua.browser
    };
    applyGeo(v, ip);
  } else {
    // тот же гость: новый визит, если вернулся после перерыва
    if (now - v.lastSeen > NEW_VISIT_MS) v.visits = (v.visits || 1) + 1;

    // IP сменился — сохраняем старый в историю и заново определяем город
    if (ip && v.ip !== ip) {
      if (v.ip) {
        v.ipHistory.push(v.ip);
        if (v.ipHistory.length > 20) v.ipHistory.shift();
      }
      v.ip = ip;
      v.city = null; v.lat = null; v.lon = null;
      applyGeo(v, ip);
    }

    v.lastSeen = now;
    if (b.page) {
      if (b.page !== v.curPath) { v.curPath = b.page; v.curPathSince = now; }
      const last = v.pages[v.pages.length - 1];
      if (!last || last.p !== b.page) {
        v.pages.push({ p: b.page, t: now });
        if (v.pages.length > 100) v.pages.shift();
      }
    }
  }

  res.json({ ok: true });
});

// ---------------- трекинг: активность (клики/движения/скроллы) ----------------
// track.js шлёт это без vid, поэтому привязываемся по IP
app.post('/api/act', function (req, res) {
  const b = req.body || {};
  const ip = realIP(req);
  const now = Date.now();
  Object.values(visitors).forEach(function (v) {
    if (v.ip === ip && now - v.lastSeen < ONLINE_MS * 10) {
      v.acts = { clicks: b.clicks || 0, moves: b.moves || 0, scrolls: b.scrolls || 0 };
      v.lastSeen = now;
    }
  });
  res.json({ ok: true });
});

// ---------------- трекинг: GPS гостя (если разрешил) ----------------
app.post('/api/geo', function (req, res) {
  const b = req.body || {};
  const ip = realIP(req);
  if (typeof b.lat !== 'number' || typeof b.lon !== 'number') { res.json({ ok: false }); return; }
  const now = Date.now();
  let best = null;
  Object.values(visitors).forEach(function (v) {
    if (v.ip === ip && (!best || v.lastSeen > best.lastSeen)) best = v;
  });
  if (best) best.gps = { lat: b.lat, lon: b.lon, acc: b.acc || null };
  res.json({ ok: true });
});

// ---------------- админ-эндпоинты ----------------
app.post('/api/login', function (req, res) {
  if ((req.body || {}).pass === ADMIN_PASS) res.json({ ok: true, token: TOKEN });
  else res.status(401).json({ ok: false, error: 'unauthorized' });
});

function requireToken(req, res) {
  if (req.headers['x-admin-token'] !== TOKEN) {
    res.status(401).json({ error: 'unauthorized' });
    return false;
  }
  return true;
}

app.get('/api/visitors', function (req, res) {
  if (!requireToken(req, res)) return;
  const now = Date.now();
  const list = Object.values(visitors).map(function (v) {
    v.online = (now - v.lastSeen) < ONLINE_MS;
    return v;
  });
  res.json({
    visitors: list,
    total: list.length,
    onlineCount: list.filter(function (v) { return v.online; }).length
  });
});

// ---------------- уведомления ----------------
let notify = { enabled: false, full: false, color: 'info', text: '' };

app.get('/api/notify', function (req, res) { res.json(notify); });

app.post('/api/notify', function (req, res) {
  if (!requireToken(req, res)) return;
  const b = req.body || {};
  notify = {
    enabled: !!b.enabled,
    full: !!b.full,
    color: ['info', 'warn', 'danger'].indexOf(b.color) >= 0 ? b.color : 'info',
    text: String(b.text || '').slice(0, 500)
  };
  res.json({ ok: true });
});

// ---------------- трекер (если файла public/track.js нет) ----------------
const TRACK_JS = [
  '(function(){',
  'var S=(function(){var s=document.currentScript;return s&&s.src?new URL(s.src).origin:"";})();',
  'function post(p,d){var b=JSON.stringify(d);try{navigator.sendBeacon(S+p,new Blob([b],{type:"application/json"}));}catch(e){fetch(S+p,{method:"POST",headers:{"Content-Type":"application/json"},body:b,keepalive:true}).catch(function(){});}}',
  'var vid=null;',
  'try{vid=localStorage.getItem("vid");if(!vid){vid="v"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);localStorage.setItem("vid",vid);}}catch(e){vid="v"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}',
  'var n=navigator,sc=screen;',
  'function send(){post("/api/track",{vid:vid,ua:n.userAgent,lang:n.language,tz:new Date().getTimezoneOffset(),screen:sc.width+"x"+sc.height,page:location.pathname,ref:document.referrer});}',
  'send();setInterval(send,10000);',
  'var acts={clicks:0,moves:0,scrolls:0};',
  'document.addEventListener("click",function(){acts.clicks++;});',
  'document.addEventListener("mousemove",function(){acts.moves++;});',
  'window.addEventListener("scroll",function(){acts.scrolls++;});',
  'setInterval(function(){if(acts.clicks||acts.moves||acts.scrolls){post("/api/act",acts);acts={clicks:0,moves:0,scrolls:0};}},10000);',
  'if(n.geolocation){n.geolocation.getCurrentPosition(function(p){post("/api/geo",{lat:+p.coords.latitude.toFixed(5),lon:+p.coords.longitude.toFixed(5),acc:Math.round(p.coords.accuracy)});},function(){});}',
  '})();'
].join('\n');

app.get('/track.js', function (req, res) {
  res.type('application/javascript');
  res.send(TRACK_JS);
});

// ---------------- статика и запуск ----------------
app.get('/', function (req, res) { res.send('FreshDelivery API работает'); });
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, function () {
  console.log('FreshDelivery server запущен на порту ' + PORT);
});
