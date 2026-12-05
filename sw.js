/* sw.js — «сторож» щита. Живёт в браузере гостя и закрывает сайт
   мгновенно, ещё до того, как сервер успеет ответить.
   - хранит последнее состояние публикации (/api/notice);
   - если публикация активна с галочкой «Полностью закрыть сайт» —
     мгновенно отдаёт заглушку с виджетом;
   - параллельно обновляет состояние: как только публикация снята,
     заглушка сама перезагружает страницу и сайт открывается. */
'use strict';

var BASE = 'https://freshdelivery-server.onrender.com';
var STATE_URL = BASE + '/api/notice';
var STATE_CACHE = 'fd-shield-state-v1';

var SHIELD_HTML = '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<title>FreshDelivery</title>' +
  '<style>html,body{margin:0;height:100%;background:#0d1117;overflow:hidden}</style></head><body>' +
  '<script src="' + BASE + '/notice-widget.js?v=6"></script>' +
  '<script>setInterval(function(){fetch("' + BASE + '/api/notice",{cache:"no-store"})' +
  '.then(function(r){return r.ok?r.json():null})' +
  '.then(function(j){if(!(j&&j.active&&j.closeSite))location.reload()})' +
  '.catch(function(){})},10000);<\/script></body></html>';

function shieldResponse() {
  return new Response(SHIELD_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function saveState(j) {
  return caches.open(STATE_CACHE).then(function (c) {
    return c.put(STATE_URL, new Response(JSON.stringify(j || {})));
  }).catch(function () {});
}

function readState() {
  return caches.open(STATE_CACHE).then(function (c) {
    return c.match(STATE_URL).then(function (r) { return r ? r.json() : null; });
  }).catch(function () { return null; });
}

function refreshState() {
  return fetch(STATE_URL, { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { return saveState(j || { active: false }); })
    .catch(function () {});
}

self.addEventListener('install', function () { self.skipWaiting(); });

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  var p = '';
  try { p = (new URL(req.url)).pathname || '/'; } catch (err) {}
  if (p.indexOf('/admin') === 0 || p.indexOf('/api/') === 0 ||
      p === '/sw.js' || p === '/notice-widget.js' ||
      p.indexOf('/media/') === 0 || p.indexOf('/uploads/') === 0) return;
  e.respondWith(
    readState().then(function (j) {
      var closed = !!(j && j.active === true && j.closeSite === true);
      refreshState();
      return closed ? shieldResponse() : fetch(req);
    }).catch(function () { return fetch(req); })
  );
});
