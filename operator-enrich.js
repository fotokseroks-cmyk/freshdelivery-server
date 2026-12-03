// operator-enrich.js — определение оператора и типа сети по IP гостей.
// Без ключей и зависимостей. Кэш в памяти на 24 часа.
'use strict';

const OPERATORS = [
  [/(mts|мтс)/i, 'МТС'],
  [/(megafon|мегафон)/i, 'МегаФон'],
  [/(beeline|билайн|vimpelcom)/i, 'Билайн'],
  [/(tele2|теле2|t2 mobile)/i, 'Теле2'],
  [/(yota|skartel|скартел)/i, 'Yota'],
  [/(rostelecom|ростелеком)/i, 'Ростелеком'],
  [/(motiv|мотив)/i, 'Мотив'],
  [/(tinkoff|тинькофф)/i, 'Тинькофф Мобайл'],
  [/(sbermob|сбер-?мобайл)/i, 'СберМобайл'],
];

const MOBILE_HINT = /(mobile|мобил|lte|4g|5g|cgnat|nat[-_ ]?pool|gprs)/i;
const cache = new Map(); // ip -> { operator, netType, confidence, ts }
const TTL = 24 * 3600 * 1000;

function recognize(isp) {
  const s = String(isp || '');
  const hit = OPERATORS.find(function (e) { return e[0].test(s); });
  return hit ? hit[1] : null;
}

// Классификация одного ответа ip-api
function classify(r) {
  const op = recognize(r.isp || r.org);
  let netType = 'unknown';
  if (r.hosting || r.proxy) netType = 'vpn';
  else if (op) netType = MOBILE_HINT.test((r.isp || '') + ' ' + (r.org || '')) ? 'mobile' : 'fixed';
  const confidence = (op || netType === 'vpn') ? 'high' : 'low';
  return { operator: op || '', netType: netType, confidence: confidence };
}

async function lookup(ips) {
  // ip-api batch: до 100 IP одним запросом, бесплатно и без ключа
  const res = await fetch('http://ip-api.com/batch?fields=query,isp,org,proxy,hosting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ips),
  });
  if (!res.ok) throw new Error('ip-api ' + res.status);
  return res.json();
}

// Возвращает Map: ip -> { operator, netType, confidence } по любому списку IP
async function enrichIpMap(ips) {
  const map = new Map();
  if (!ips || !ips.length) return map;
  const now = Date.now();
  const need = [];
  ips.forEach(function (ipRaw) {
    const ip = String(ipRaw || '').trim();
    if (!ip) return;
    const c = cache.get(ip);
    if (c && now - c.ts < TTL) { map.set(ip, c); return; }
    need.push(ip);
  });
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    try {
      const rows = await lookup(chunk);
      rows.forEach(function (r) {
        if (!r || !r.query) return;
        const info = classify(r);
        const rec = { operator: info.operator, netType: info.netType, confidence: info.confidence, ts: Date.now() };
        cache.set(r.query, rec);
        map.set(r.query, rec);
      });
    } catch (e) { /* сервис недоступен — вернём что есть */ }
  }
  return map;
}

// Заполняет поля operator/netType/confidence у текущего подключения каждого гостя
async function enrichGuests(guests) {
  const ips = [];
  guests.forEach(function (g) {
    const ip = String(g.connectionIp || g.ip || '').trim();
    if (ip) ips.push(ip);
  });
  const map = await enrichIpMap(ips);
  guests.forEach(function (g) {
    const ip = String(g.connectionIp || g.ip || '').trim();
    const e = map.get(ip);
    if (e) { g.operator = e.operator; g.netType = e.netType; g.confidence = e.confidence; }
  });
}

module.exports = { enrichGuests, enrichIpMap };
