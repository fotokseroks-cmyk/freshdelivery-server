/* server-admin.js — подключение: в файле server.js добавьте строку
     require('./server-admin')(app);
   (после создания app и до app.listen).

   NEW: зашивание навсегда. Публикация рекламы (картинка, музыка, видео,
   текст уведомления) и любые настройки сайта теперь коммитятся сервером
   в репозиторий GitHub — значит, переживают засыпание и любые
   перезапуски сервера. Для работы нужны переменные окружения
   (Render → Environment): GH_TOKEN, GH_REPO и, при желании, GH_BRANCH.
   Без них зашивание выключено и всё работает как раньше.
   NEW: при каждой публикации нового медиа старый файл мгновенно
   заменяется на диске и удаляется из репозитория — на сервере всегда
   ровно одна актуальная версия (jpg, png, mp3 и т.д.), гости видят
   новую картинку сразу, без деплоя.
   FIX: пустое поле в контактах записывается пустым — стёртые данные
   больше не «воскресают» при сохранении.
   FIX: /api/site теперь отдаёт блоки notice и vnotice — виджет на
   сайте видит состояние объявлений и умеет менять картинка <-> видео.
   NEW: журнал гостей раз в 10 минут бэкапится в репозиторий.
   FIX: видео-щиту добавлен id="fdSrvVideoText" на текстовый слой —
   виджет снимает его вместе со щитом после удаления объявления.
   FIX v2: щит вшивается в КОРНЕВОЙ index.html (единый файл сайта),
   а перед вшиванием страница чистится: старый сниппет скрытия
   вырезается, версия виджета принудительно ?v=5. */
'use strict';
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// — Зашивание в GitHub: публикация = коммит в репозиторий —
const gh = require('./github-sync');

// — Определение оператора и типа сети для гостей админки (пункт 22) —
const { enrichGuests, enrichIpMap } = require('./operator-enrich');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '892640'; // пароль из админки
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
const VISITORS_FILE = path.join(DATA_DIR, 'visitors.json');
const SITE_FILE = path.join(DATA_DIR, 'site.json');
const BG_FILE = path.join(DATA_DIR, 'bg-upload.bin');     // загруженная картинка фона
const AUDIO_FILE = path.join(DATA_DIR, 'bg-audio.bin');   // загруженная музыка
const VIDEO_FILE = path.join(DATA_DIR, 'bg-video.bin');   // загруженное видео

// Сколько дней хранить логи посетителей — потом удаляются автоматически
const RETENTION_DAYS = 30;

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Расширение файла по MIME-типу — для зашивания медиа в репозиторий
const EXT_MAP = {
  image: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' },
  audio: { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'aac' },
  video: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov', 'video/x-m4v': 'm4v' }
};
function extOf(mime) {
  for (const kind in EXT_MAP) if (EXT_MAP[kind][mime]) return EXT_MAP[kind][mime];
  return '';
}

// Сохранение настроек: на диск (мгновенно) + коммит в GitHub (навсегда).
// extraFiles — медиафайлы, которые коммитятся тем же коммитом.
function saveSite(site, message, extraFiles) {
  writeJSON(SITE_FILE, site);
  if (gh.ready()) {
    const files = [{ path: 'data/site.json', buf: Buffer.from(JSON.stringify(site, null, 2)) }]
      .concat(extraFiles || []);
    gh.commitFiles(files, message || 'Настройки сайта');
  }
}

const ONLINE_WINDOW = 2 * 60 * 1000;
const SESSION_GAP = 30 * 60 * 1000;
const RANGE_LINK_WINDOW = 24 * 60 * 60 * 1000;
const sessions = new Set();

// Автоочистка логов старше RETENTION_DAYS дней: при старте и раз в час
function cleanupOldGuests() {
  try {
    const limit = Date.now() - RETENTION_DAYS * 24 * 3600 * 1000;
    const visitors = readJSON(VISITORS_FILE, []);
    const kept = visitors.filter(v => (v.lastSeen || v.firstSeen || 0) > limit);
    if (kept.length !== visitors.length) {
      writeJSON(VISITORS_FILE, kept);
      console.log('[cleanup] удалено гостей: ' + (visitors.length - kept.length) +
        ', осталось: ' + kept.length + ' (срок хранения: ' + RETENTION_DAYS + ' дн.)');
    }
  } catch (e) {
    console.error('[cleanup] ошибка:', e.message);
  }
}

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !sessions.has(token)) return res.status(401).json({ error: 'unauthorized' });
  next();
}
function adminOk(req) {
  return (req.headers['x-admin-pass'] || '') === ADMIN_PASSWORD;
}
function num(v) { const n = Number(v); return (v === undefined || v === null || v === '' || isNaN(n)) ? null : n; }
function sec(t) { return Math.round((t || 0) / 1000); }

/* ---------- Проверка VPN по IP ---------- */
const vpnCache = new Map();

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
function findGuest(visitors, b) {
  let v = visitors.find(x => x.id === b.id || (x.ids && x.ids.indexOf(String(b.id)) !== -1));
  if (v) return { v, matchedBy: 'id' };
  if (b.fp) {
    v = visitors.find(x => x.fp && x.fp === b.fp);
    if (v) return { v, matchedBy: 'fp' };
  }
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
  cleanupOldGuests();
  setInterval(cleanupOldGuests, 60 * 60 * 1000);

  if (gh.ready()) {
    // После пересоздания диска (деплой, сон) вернуть настройки из репозитория
    gh.restoreOnBoot(DATA_DIR);
  } else {
    console.log('[github-sync] зашивание выключено: задайте GH_TOKEN и GH_REPO в Render -> Environment');
  }

  // Лимит 40 МБ — чтобы прошла картинка фона, музыка и видео в base64
  app.use(express.json({ limit: '40mb' }));

  /* ---------- СЕРВЕРНЫЙ ЩИТ ----------
     Впечатывает экран закрытия (фото или видео на весь экран) прямо в HTML ДО отправки гостю.
     Закрытый сайт виден мгновенно, без мелькания и без ожидания. */
  const PUBLIC_DIR = path.join(__dirname, 'public');
  // FIX v2: единый index.html — в корне репозитория, а не в public/
  const INDEX_FILE = path.join(__dirname, 'index.html');
  let indexHtmlCache = null, indexCacheStamp = 0;
  const SHIELD_COLORS = { info: '#2563eb', warn: '#d97706', danger: '#dc2626' };

  /* FIX v2: перед вшиванием щита страница чистится:
     1) вырезается старый сниппет со скрытием (__FD_NOTICE_STATE), если он
        где-то остался — именно он давал чёрный экран вместо щита;
     2) версия виджета принудительно ?v=5 — гости всегда получают свежий. */
  function readIndexClean() {
    let html = fs.readFileSync(INDEX_FILE, 'utf8');
    /* Вырезаем ТОЛЬКО целые блоки <script>...</script>, внутри которых
       есть маркеры старого кода уведомлений. Функция-проверщик не даёт
       регулярке «съесть» соседние скрипты страницы. */
    html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, function (m) {
      return /__FD_NOTICE_STATE|fd_notice_v1|fdMyAudio/.test(m) ? '' : m;
    });
    html = html.replace(/(notice-widget\.js)(\?v=\d+)?/g, '$1?v=5');
    return html;
  }

  /* Мгновенное обновление медиа на диске + список старых версий
     для удаления из репозитория. buf === null — только удалить
     старые файлы (используется при снятии публикации). */
  function pushMedia(ext, prefix, buf) {
    const mdir = path.join(PUBLIC_DIR, 'media');
    try { fs.mkdirSync(mdir, { recursive: true }); } catch (e) {}
    const stale = [];
    try {
      fs.readdirSync(mdir).forEach(function (f) {
        if (f.indexOf(prefix + '.') === 0 && f !== prefix + '.' + ext) {
          try { fs.unlinkSync(path.join(mdir, f)); } catch (e) {}
          stale.push({ path: 'public/media/' + f, del: true });
        }
      });
    } catch (e) {}
    if (buf) {
      try { fs.writeFileSync(path.join(mdir, prefix + '.' + ext), buf); } catch (e) {}
    }
    return stale;
  }

  function escShield(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function buildShieldPayload(n) {
    const bg = n.bgImage
      ? 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + n.bgImage + '") center/cover no-repeat'
      : (n.bgColor || SHIELD_COLORS[n.color] || SHIELD_COLORS.info);
    const div = '<div id="fdSrvShield" style="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:22px;white-space:pre-wrap;background:' + bg + '">' + escShield(n.text || '') + '</div>';
    const state = '<scr' + 'ipt>window.__FD_NOTICE_STATE=' + JSON.stringify({
      active: true, text: n.text || '', color: n.color || 'info', closeSite: true,
      bgColor: n.bgColor || '', bgImage: n.bgImage || '',
      posX: n.posX || 0, posY: n.posY || 0
    }).replace(/</g, '\u003c') + ';</scr' + 'ipt>';
    return div + state;
  }
  /* Видео-щит: видео на весь экран + текст поверх.
     Звук: если v.sound выключен — видео всегда беззвучное.
     Если включён — браузер может сдержать автозапуск со звуком,
     тогда звук включится после первого касания гостя.
     FIX: текстовому слою присвоен id="fdSrvVideoText", чтобы виджет
     мог снять его вместе со щитом после удаления объявления. */
  function buildVideoShield(v) {
    const vid = '<video id="fdSrvVideoShield" src="' + v.videoUrl + '" autoplay muted loop playsinline style="position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:2147483646;background:#000"></video>'
      + (v.sound ? '<scr' + 'ipt>var __fdU=function(){var v=document.getElementById("fdSrvVideoShield");if(v&&!v.__fdSnd){v.__fdSnd=1;v.muted=false;v.play().catch(function(){})}};["click","touchstart","keydown"].forEach(function(e){document.addEventListener(e,__fdU,{once:true})});</scr' + 'ipt>' : '');
    const txt = '<div id="fdSrvVideoText" style="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden">'
      + '<span style="color:#fff;font-family:Arial,sans-serif;font-size:22px;font-weight:600;text-align:center;white-space:pre-wrap;text-shadow:0 2px 8px rgba(0,0,0,.65);transform:translate(' + (v.posX || 0) + 'px,' + (v.posY || 0) + 'px);max-width:85%">' + escShield(v.text || '') + '</span>'
      + '</div>';
    const state = '<scr' + 'ipt>window.__FD_NOTICE_STATE=' + JSON.stringify({
      active: true, text: v.text || '', color: v.color || 'info', closeSite: true,
      video: true, videoUrl: v.videoUrl || '', videoFull: true,
      bgColor: v.bgColor || '', posX: v.posX || 0, posY: v.posY || 0
    }).replace(/</g, '\u003c') + ';</scr' + 'ipt>';
    return vid + txt + state;
  }
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path !== '/' && req.path !== '/index.html') return next();
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    const v = site.vnotice || {};
    /* Приоритет: активное видео на весь экран → затем фото-щит → иначе обычная страница */
    if (v.active && v.videoUrl && v.full !== false) {
      try {
        if (!indexHtmlCache || Date.now() - indexCacheStamp > 10000) {
          indexHtmlCache = readIndexClean();
          indexCacheStamp = Date.now();
        }
        let html = indexHtmlCache;
        const payload = buildVideoShield(v);
        const headIdx = html.indexOf('<head>');
        html = (headIdx !== -1)
          ? html.slice(0, headIdx + 6) + payload + html.slice(headIdx + 6)
          : payload + html;
        res.set('Content-Type', 'text/html; charset=utf-8');
        res.set('Cache-Control', 'no-store');
        return res.send(html);
      } catch (e) { return next(); }
    }
    if (!(n.active && site.closeSite)) return next();
    try {
      if (!indexHtmlCache || Date.now() - indexCacheStamp > 10000) {
        indexHtmlCache = readIndexClean();
        indexCacheStamp = Date.now();
      }
      let html = indexHtmlCache;
      const payload = buildShieldPayload(n);
      const headIdx = html.indexOf('<head>');
      html = (headIdx !== -1)
        ? html.slice(0, headIdx + 6) + payload + html.slice(headIdx + 6)
        : payload + html;
      res.set('Content-Type', 'text/html; charset=utf-8');
      res.set('Cache-Control', 'no-store');
      res.send(html);
    } catch (e) {
      next();
    }
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-pass');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  /* ---------- ПУБЛИЧНЫЕ ЭНДПОИНТЫ ---------- */

  app.post('/api/track', (req, res) => {
    const b = req.body || {};
    if (!b.id) return res.status(400).json({ error: 'no id' });
    const visitors = readJSON(VISITORS_FILE, []);
    const now = Date.now();

    const clientIp = req.headers['x-forwarded-for']
      ? String(req.headers['x-forwarded-for']).split(',')[0].trim()
      : (req.socket && req.socket.remoteAddress) || '';

    let v = null;
    let matchedBy = 'new';
    const found = findGuest(visitors, b);
    if (found) {
      v = found.v;
      matchedBy = found.matchedBy;
      v.ids = v.ids || [];
      if (v.ids.indexOf(String(b.id)) === -1) v.ids.push(String(b.id));
      if (matchedBy !== 'id') {
        v.prevIds = v.prevIds || [];
        if (v.prevIds.indexOf(v.id) === -1) v.prevIds.push(v.id);
        v.id = String(b.id);
        v.identVia = matchedBy;
      }
      if (now - (v.lastSeen || 0) > SESSION_GAP) {
        v.visits = (v.visits || 1) + 1;
      }
    } else {
      v = { id: String(b.id), ids: [String(b.id)], visits: 1, firstSeen: now, pages: [] };
      visitors.push(v);
    }

    if (clientIp) {
      v.ips = v.ips || [];
      if (v.ips.indexOf(clientIp) === -1) {
        v.ips.push(clientIp);
        if (v.ips.length > 10) v.ips = v.ips.slice(-10);
      }
      v.ipLog = v.ipLog || [];
      if (!v.ipLog.length || v.ipLog[v.ipLog.length - 1].ip !== clientIp) {
        v.ipLog.push({ t: now, ip: clientIp });
        if (v.ipLog.length > 50) v.ipLog = v.ipLog.slice(-50);
      }
    }

    const prevPath = v.curPath;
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

    checkIpVpn(clientIp, (vpnByIp, note, ipTz) => {
      let reason = b.vpnReason || '';
      let isVpn = vpnByIp || !!b.vpn;
      if (vpnByIp && !reason) reason = note;
      if (!isVpn && b.tzName && ipTz && b.tzName !== ipTz) {
        isVpn = true;
        reason = 'Часовой пояс устройства (' + b.tzName + ') не совпадает с поясом IP (' + ipTz + ')';
      }
      v.vpn = isVpn;
      v.vpnReason = isVpn ? reason : '';
      v.connectionIp = clientIp || v.connectionIp || '';
      if (b.ip && clientIp && b.ip !== clientIp) {
        v.ipMismatch = true;
        if (!isVpn) { v.vpn = true; v.vpnReason = 'IP виджета и IP соединения не совпадают'; }
      }

      if (visitors.length > 5000) visitors.splice(0, visitors.length - 5000);
      writeJSON(VISITORS_FILE, visitors);
      res.json({ ok: true, ident: matchedBy, vpn: isVpn });
    });
  });

  // Текущее уведомление + фон (цвет/картинка) + музыка + видео — для сайта
  app.get('/api/notice', (req, res) => {
    const site = readJSON(SITE_FILE, { notice: { active: false, text: '', color: 'info', closeSite: false, publishedAt: 0 } });
    const n = site.notice || {};
    const v = site.vnotice || {};
    res.json({
      active: !!n.active,
      text: n.text || '',
      color: n.color || 'info',
      closeSite: !!site.closeSite,
      publishedAt: n.publishedAt || 0,
      bgColor: n.bgColor || '',
      bgImage: n.bgImage || '',
      posX: (n.posX == null ? 0 : n.posX),
      posY: (n.posY == null ? 0 : n.posY),
      music: !!n.musicUrl,
      musicUrl: n.musicUrl || '',
      musicTitle: n.musicTitle || '',
      volume: (n.musicVolume == null ? 35 : n.musicVolume),
      video: !!v.active,
      videoUrl: v.videoUrl || '',
      videoTitle: v.videoTitle || '',
      videoText: v.text || '',
      videoColor: v.color || 'info',
      videoBgColor: v.bgColor || '',
      videoFull: (v.full !== false),
      videoSound: !!v.sound,
      videoPosX: (v.posX == null ? 0 : v.posX),
      videoPosY: (v.posY == null ? 0 : v.posY),
      videoPublishedAt: v.publishedAt || 0
    });
  });

  // Картинка фона (публичная): отдаём загруженный файл.
  app.get('/bg-image', (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    if (!n.bgImage) return res.status(404).end();
    try {
      const buf = fs.readFileSync(BG_FILE);
      res.set('Content-Type', site.bgMime || 'image/jpeg');
      res.set('Cache-Control', 'no-store');
      res.send(buf);
    } catch (e) {
      res.status(404).end();
    }
  });

  // Музыка (публичная): отдаём загруженный трек
  app.get('/site-music', (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    if (!n.musicUrl) return res.status(404).end();
    try {
      const buf = fs.readFileSync(AUDIO_FILE);
      res.set('Content-Type', site.audioMime || 'audio/mpeg');
      res.set('Cache-Control', 'no-store');
      res.send(buf);
    } catch (e) {
      res.status(404).end();
    }
  });

  // Видео (публичное): отдаём загруженный ролик
  app.get('/site-video', (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const v = site.vnotice || {};
    if (!v.videoUrl) return res.status(404).end();
    try {
      const buf = fs.readFileSync(VIDEO_FILE);
      res.set('Content-Type', site.videoMime || 'video/mp4');
      res.set('Cache-Control', 'no-store');
      res.send(buf);
    } catch (e) {
      res.status(404).end();
    }
  });

  // Контакты, цены И состояние объявлений — для сайта гостей.
  app.get('/api/site', (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    const v = site.vnotice || {};
    res.json({
      contacts: site.contacts || {},
      prices: site.prices || {},
      items: site.items || [],
      ts: site.siteTs || 0,
      notice: {
        active: !!n.active,
        text: n.text || '',
        color: n.color || 'info',
        closeSite: !!site.closeSite,
        publishedAt: n.publishedAt || 0,
        bgColor: n.bgColor || '',
        bgImage: n.bgImage || '',
        posX: (n.posX == null ? 0 : n.posX),
        posY: (n.posY == null ? 0 : n.posY),
        musicUrl: n.musicUrl || '',
        musicTitle: n.musicTitle || '',
        musicVolume: (n.musicVolume == null ? 35 : n.musicVolume)
      },
      vnotice: {
        active: !!v.active,
        text: v.text || '',
        color: v.color || 'info',
        bgColor: v.bgColor || '',
        full: (v.full !== false),
        sound: !!v.sound,
        posX: (v.posX == null ? 0 : v.posX),
        posY: (v.posY == null ? 0 : v.posY),
        videoUrl: v.videoUrl || '',
        videoTitle: v.videoTitle || '',
        publishedAt: v.publishedAt || 0
      }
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
      operator: '',
      netType: '',
      confidence: '',
      ipLog: (v.ipLog || []).slice(-30).map(r => ({ t: sec(r.t), ip: r.ip }))
    }));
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
          retentionDays: RETENTION_DAYS,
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

  // Принудительная очистка всех гостей (кнопка в админке)
  app.post('/api/admin/clear_all', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    try {
      writeJSON(VISITORS_FILE, []);
      console.log('[cleanup] ручная очистка: все гости удалены');
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ ok: false, err: e.message });
    }
  });

  // Загрузка картинки фона (base64 из админки, макс 8 МБ).
  // Новая картинка мгновенно ложится на диск, старые версии (любых
  // расширений) удаляются и с диска, и из репозитория.
  app.post('/api/admin/upload_bg', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const d = String((req.body || {}).data || '');
    const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(d);
    if (!m) return res.status(400).json({ error: 'Это не картинка' });
    const mime = m[1];
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mime)) return res.status(400).json({ error: 'Только JPEG, PNG, WEBP или GIF' });
    let buf;
    try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return res.status(400).json({ error: 'Повреждённые данные' }); }
    if (buf.length > 8 * 1024 * 1024) return res.status(400).json({ error: 'Слишком большая картинка (макс 8 МБ)' });
    try {
      fs.writeFileSync(BG_FILE, buf);
      const ext = extOf(mime) || 'jpg';
      const stale = pushMedia(ext, 'notify-image', buf);
      const site = readJSON(SITE_FILE, {});
      site.notice = site.notice || {};
      site.notice.bgImage = '/media/notify-image.' + ext + '?v=' + Date.now();
      site.bgMime = mime;
      saveSite(site, 'Реклама: зашита картинка фона',
        [{ path: 'public/media/notify-image.' + ext, buf: buf }].concat(stale));
      res.json({ ok: true, bgImage: site.notice.bgImage });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Убрать картинку фона: старые версии удаляются и из репозитория
  app.post('/api/admin/upload_bg_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    try {
      const stale = pushMedia('', 'notify-image', null);
      const site = readJSON(SITE_FILE, {});
      site.notice = site.notice || {};
      site.notice.bgImage = '';
      if (fs.existsSync(BG_FILE)) { try { fs.unlinkSync(BG_FILE); } catch (e) {} }
      saveSite(site, 'Реклама: картинка фона снята', stale);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Загрузка музыки (base64 из админки, макс 12 МБ) — с зашиванием в репозиторий
  app.post('/api/admin/upload_music', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const body = req.body || {};
    const d = String(body.data || '');
    const m = /^data:(audio\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(d);
    if (!m) return res.status(400).json({ error: 'Это не аудиофайл' });
    const mime = m[1];
    if (!/^audio\/(mpeg|mp3|ogg|wav|x-m4a|m4a|aac)$/.test(mime)) return res.status(400).json({ error: 'Только MP3, OGG, WAV или M4A' });
    let buf;
    try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return res.status(400).json({ error: 'Повреждённые данные' }); }
    if (buf.length > 12 * 1024 * 1024) return res.status(400).json({ error: 'Файл слишком большой (макс 12 МБ)' });
    try {
      fs.writeFileSync(AUDIO_FILE, buf);
      const ext = extOf(mime) || 'mp3';
      const stale = pushMedia(ext, 'notify-music', buf);
      const site = readJSON(SITE_FILE, {});
      site.notice = site.notice || {};
      site.notice.musicUrl = '/media/notify-music.' + ext + '?v=' + Date.now();
      site.notice.musicTitle = String(body.name || 'Музыка').slice(0, 60);
      site.audioMime = mime;
      saveSite(site, 'Реклама: зашита музыка уведомления',
        [{ path: 'public/media/notify-music.' + ext, buf: buf }].concat(stale));
      res.json({ ok: true, musicUrl: site.notice.musicUrl });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Убрать музыку: старые версии удаляются и из репозитория
  app.post('/api/admin/music_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    try {
      const stale = pushMedia('', 'notify-music', null);
      const site = readJSON(SITE_FILE, {});
      site.notice = site.notice || {};
      site.notice.musicUrl = '';
      site.notice.musicTitle = '';
      if (fs.existsSync(AUDIO_FILE)) { try { fs.unlinkSync(AUDIO_FILE); } catch (e) {} }
      saveSite(site, 'Реклама: музыка снята', stale);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Громкость музыки (0–100)
  app.post('/api/admin/music_set', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const v = Math.max(0, Math.min(100, Number((req.body || {}).volume) || 0));
    const site = readJSON(SITE_FILE, {});
    site.notice = site.notice || {};
    site.notice.musicVolume = v;
    saveSite(site, 'Реклама: громкость музыки');
    res.json({ ok: true, volume: v });
  });

  // Уведомление: чтение
  app.get('/api/admin/notify_get', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    res.json({
      active: !!n.active, text: n.text || '', color: n.color || 'info',
      full: !!site.closeSite, ts: sec(n.publishedAt),
      bgColor: n.bgColor || '', bgImage: n.bgImage || '',
      posX: (n.posX == null ? 0 : n.posX),
      posY: (n.posY == null ? 0 : n.posY),
      musicUrl: n.musicUrl || '', musicTitle: n.musicTitle || '',
      volume: (n.musicVolume == null ? 35 : n.musicVolume)
    });
  });

  // Уведомление: публикация (текст, цвет фона, картинка, громкость музыки, позиция).
  app.post('/api/admin/notify_set', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const b = req.body || {};
    const site = readJSON(SITE_FILE, {});
    const prev = site.notice || {};
    site.notice = {
      active: true,
      text: String(b.text || ''),
      color: b.color || 'info',
      closeSite: !!b.full,
      publishedAt: Date.now(),
      bgColor: (b.bgColor !== undefined) ? String(b.bgColor || '') : (prev.bgColor || ''),
      bgImage: (b.bgImage !== undefined) ? String(b.bgImage || '') : (prev.bgImage || ''),
      posX: (b.posX !== undefined) ? (Number(b.posX) || 0) : (prev.posX || 0),
      posY: (b.posY !== undefined) ? (Number(b.posY) || 0) : (prev.posY || 0),
      musicVolume: (b.volume !== undefined)
        ? Math.max(0, Math.min(100, Number(b.volume) || 0))
        : (prev.musicVolume == null ? 35 : prev.musicVolume),
      musicUrl: prev.musicUrl || '',
      musicTitle: prev.musicTitle || ''
    };
    site.closeSite = !!b.full;
    saveSite(site, 'Реклама: опубликовано уведомление');
    res.json({ ok: true });
  });

  // Уведомление: снятие (настройки фона и музыки сохраняем на будущее).
  app.post('/api/admin/notify_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    const prev = site.notice || {};
    site.notice = {
      active: false, text: '', color: 'info', closeSite: false, publishedAt: 0,
      bgColor: prev.bgColor || '', bgImage: prev.bgImage || '',
      posX: prev.posX || 0, posY: prev.posY || 0,
      musicVolume: (prev.musicVolume == null ? 35 : prev.musicVolume),
      musicUrl: prev.musicUrl || '', musicTitle: prev.musicTitle || ''
    };
    site.closeSite = false;
    saveSite(site, 'Реклама: уведомление снято');
    res.json({ ok: true });
  });

  /* ---------- ВИДЕО УВЕДОМЛЕНИЕ ---------- */

  // Загрузка видео (base64 из админки, макс 30 МБ).
  app.post('/api/admin/upload_video', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const body = req.body || {};
    const d = String(body.data || '');
    const m = /^data:(video\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(d);
    if (!m) return res.status(400).json({ error: 'Это не видеофайл' });
    const mime = m[1];
    if (!/^video\/(mp4|webm|ogg|quicktime|x-m4v)$/.test(mime)) return res.status(400).json({ error: 'Только MP4, WEBM, OGG или MOV' });
    let buf;
    try { buf = Buffer.from(m[2], 'base64'); } catch (e) { return res.status(400).json({ error: 'Повреждённые данные' }); }
    if (buf.length > 30 * 1024 * 1024) return res.status(400).json({ error: 'Видео слишком большое (макс 30 МБ)' });
    try {
      fs.writeFileSync(VIDEO_FILE, buf);
      const ext = extOf(mime) || 'mp4';
      const stale = pushMedia(ext, 'notify-video', buf);
      const site = readJSON(SITE_FILE, {});
      site.vnotice = site.vnotice || {};
      site.vnotice.videoUrl = '/media/notify-video.' + ext + '?v=' + Date.now();
      site.vnotice.videoTitle = String(body.name || 'Видео').slice(0, 60);
      site.videoMime = mime;
      saveSite(site, 'Реклама: зашито видео уведомления',
        [{ path: 'public/media/notify-video.' + ext, buf: buf }].concat(stale));
      res.json({ ok: true, videoUrl: site.vnotice.videoUrl });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Убрать видео: старые версии удаляются и из репозитория
  app.post('/api/admin/upload_video_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    try {
      const stale = pushMedia('', 'notify-video', null);
      const site = readJSON(SITE_FILE, {});
      site.vnotice = site.vnotice || {};
      site.vnotice.videoUrl = '';
      site.vnotice.videoTitle = '';
      if (fs.existsSync(VIDEO_FILE)) { try { fs.unlinkSync(VIDEO_FILE); } catch (e) {} }
      saveSite(site, 'Реклама: видео удалено', stale);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // Видео-уведомление: чтение
  app.get('/api/admin/vnotify_get', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    const v = site.vnotice || {};
    res.json({
      active: !!v.active, text: v.text || '', color: v.color || 'info',
      bgColor: v.bgColor || '',
      full: (v.full !== false),
      sound: !!v.sound,
      posX: (v.posX == null ? 0 : v.posX),
      posY: (v.posY == null ? 0 : v.posY),
      video: !!v.videoUrl, videoUrl: v.videoUrl || '', videoTitle: v.videoTitle || '',
      ts: sec(v.publishedAt)
    });
  });

  // Видео-уведомление: публикация — зашивается в репозиторий навсегда
  app.post('/api/admin/vnotify_set', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const b = req.body || {};
    const site = readJSON(SITE_FILE, {});
    const prev = site.vnotice || {};
    if (!prev.videoUrl) return res.status(400).json({ error: 'Сначала загрузите видео' });
    site.vnotice = {
      active: true,
      text: String(b.text || ''),
      color: b.color || 'info',
      bgColor: (b.bgColor !== undefined) ? String(b.bgColor || '') : (prev.bgColor || ''),
      full: (b.full !== undefined) ? !!b.full : (prev.full !== false),
      sound: (b.sound !== undefined) ? !!b.sound : !!prev.sound,
      posX: (b.posX !== undefined) ? (Number(b.posX) || 0) : (prev.posX || 0),
      posY: (b.posY !== undefined) ? (Number(b.posY) || 0) : (prev.posY || 0),
      videoUrl: prev.videoUrl,
      videoTitle: prev.videoTitle || '',
      publishedAt: Date.now()
    };
    saveSite(site, 'Реклама: опубликовано видео-уведомление');
    res.json({ ok: true });
  });

  // Видео-уведомление: снятие (само видео сохраняем на будущее) — зашивается навсегда
  app.post('/api/admin/vnotify_clear', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    const prev = site.vnotice || {};
    site.vnotice = {
      active: false, text: '', color: 'info', bgColor: prev.bgColor || '',
      full: (prev.full !== false),
      sound: !!prev.sound,
      posX: prev.posX || 0, posY: prev.posY || 0,
      videoUrl: prev.videoUrl || '', videoTitle: prev.videoTitle || '',
      publishedAt: 0
    };
    saveSite(site, 'Реклама: видео-уведомление снято');
    res.json({ ok: true });
  });

  /* ---------- РЕДАКТИРОВАНИЕ САЙТА: контакты и цены ---------- */

  // Чтение текущих контактов и цен
  app.get('/api/admin/site_get', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const site = readJSON(SITE_FILE, {});
    res.json({
      contacts: site.contacts || {},
      prices: site.prices || {},
      items: site.items || [],
      ts: sec(site.siteTs || 0)
    });
  });

  // Сохранение контактов и цен — зашивается в репозиторий навсегда.
  // FIX: пустое поле = админ намеренно стёр данные, записываем пустоту,
  // а не старое значение. Не пришедшее поле (undefined) = оставить старое.
  app.post('/api/admin/site_set', (req, res) => {
    if (!adminOk(req)) return res.status(401).json({ error: 'unauthorized' });
    const b = req.body || {};
    const site = readJSON(SITE_FILE, {});
    const contacts = b.contacts || {};
    const prices = b.prices || {};
    const items = Array.isArray(b.items) ? b.items : [];
    const prevC = site.contacts || {};
    const take = (v, max, old) => (v !== undefined ? String(v).slice(0, max) : String(old || ''));
    site.contacts = {
      phone: take(contacts.phone, 60, prevC.phone),
      whatsapp: take(contacts.whatsapp, 60, prevC.whatsapp),
      telegram: take(contacts.telegram, 120, prevC.telegram),
      email: take(contacts.email, 120, prevC.email),
      address: take(contacts.address, 200, prevC.address),
      hours: take(contacts.hours, 120, prevC.hours)
    };
    const prevP = site.prices || {};
    const numOr = (v, old) => {
      if (v === undefined || v === null || v === '') return (Number(old) || 0);
      const n = Number(v);
      return isNaN(n) ? (Number(old) || 0) : Math.max(0, n);
    };
    site.prices = {
      delivery: numOr(prices.delivery, prevP.delivery),
      minOrder: numOr(prices.minOrder, prevP.minOrder),
      freeFrom: numOr(prices.freeFrom, prevP.freeFrom)
    };
    site.items = Array.isArray(items)
      ? items.slice(0, 200).map(it => ({
          name: String((it && it.name) || '').slice(0, 120),
          price: Math.max(0, Number((it && it.price) || 0))
        })).filter(it => it.name)
      : (site.items || []);
    site.siteTs = Date.now();
    saveSite(site, 'Сайт: контакты, цены и меню');
    res.json({ ok: true });
  });

  // Уведомление через токен (совместимость)
  app.get('/api/admin/notice', requireAdmin, (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const n = site.notice || {};
    res.json({
      active: !!n.active, text: n.text || '', color: n.color || 'info',
      closeSite: !!site.closeSite, publishedAt: n.publishedAt || 0,
      bgColor: n.bgColor || '', bgImage: n.bgImage || '',
      posX: (n.posX == null ? 0 : n.posX),
      posY: (n.posY == null ? 0 : n.posY),
      musicUrl: n.musicUrl || '', musicTitle: n.musicTitle || '',
      volume: (n.musicVolume == null ? 35 : n.musicVolume)
    });
  });

  app.post('/api/admin/notice', requireAdmin, (req, res) => {
    const b = req.body || {};
    const site = readJSON(SITE_FILE, {});
    const prev = site.notice || {};
    site.notice = {
      active: true, text: String(b.text || ''), color: b.color || 'info',
      closeSite: !!b.closeSite, publishedAt: Date.now(),
      bgColor: (b.bgColor !== undefined) ? String(b.bgColor || '') : (prev.bgColor || ''),
      bgImage: (b.bgImage !== undefined) ? String(b.bgImage || '') : (prev.bgImage || ''),
      posX: (b.posX !== undefined) ? (Number(b.posX) || 0) : (prev.posX || 0),
      posY: (b.posY !== undefined) ? (Number(b.posY) || 0) : (prev.posY || 0),
      musicVolume: (b.volume !== undefined)
        ? Math.max(0, Math.min(100, Number(b.volume) || 0))
        : (prev.musicVolume == null ? 35 : prev.musicVolume),
      musicUrl: prev.musicUrl || '', musicTitle: prev.musicTitle || ''
    };
    site.closeSite = !!b.closeSite;
    saveSite(site, 'Реклама: опубликовано уведомление');
    res.json({ ok: true });
  });

  app.delete('/api/admin/notice', requireAdmin, (req, res) => {
    const site = readJSON(SITE_FILE, {});
    const prev = site.notice || {};
    site.notice = {
      active: false, text: '', color: 'info', closeSite: false, publishedAt: 0,
      bgColor: prev.bgColor || '', bgImage: prev.bgImage || '',
      posX: prev.posX || 0, posY: prev.posY || 0,
      musicVolume: (prev.musicVolume == null ? 35 : prev.musicVolume),
      musicUrl: prev.musicUrl || '', musicTitle: prev.musicTitle || ''
    };
    site.closeSite = false;
    saveSite(site, 'Реклама: уведомление снято');
    res.json({ ok: true });
  });

  /* Бэкап журнала гостей в репозиторий: раз в 10 минут, если файл менялся */
  let lastVisSig = '';
  setInterval(function () {
    if (!gh.ready()) return;
    try {
      const st = fs.statSync(VISITORS_FILE);
      const sig = st.size + ':' + st.mtimeMs;
      if (sig !== lastVisSig) {
        lastVisSig = sig;
        gh.commitFiles(
          [{ path: 'data/visitors.json', buf: fs.readFileSync(VISITORS_FILE) }],
          'Бэкап: журнал посетителей'
        );
      }
    } catch (e) {}
  }, 10 * 60 * 1000);
};
