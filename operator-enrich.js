// operator-enrich.js — определение оператора и типа сети по IP гостей.
// Без ключей и зависимостей. Кэш в памяти на 24 часа.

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
  const hit = OPERATORS.find(([re]) => re.test(s));
  return hit ? hit[1] : null;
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

async function enrichGuests(guests) {
  const now = Date.now();
  const need = [];
  for (const g of guests) {
    const ip = String(g.ip || '').trim();
    if (!ip) continue;
    const c = cache.get(ip);
    if (c && now - c.ts < TTL) {
      g.operator = c.operator; g.netType = c.netType; g.confidence = c.confidence;
      continue;
    }
    need.push({ g, ip });
  }
  if (!need.length) return;

  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    try {
      const rows = await lookup(chunk.map(c => c.ip));
      rows.forEach((r, idx) => {
        const { g, ip } = chunk[idx];
        const op = recognize(r.isp || r.org);
        let netType = 'unknown';
        if (r.hosting || r.proxy) netType = 'vpn';
        else if (op) netType = MOBILE_HINT.test((r.isp || '') + ' ' + (r.org || '')) ? 'mobile' : 'fixed';
        g.operator = op;
        g.netType = netType;
        g.confidence = op ? 'high' : 'low';
        cache.set(ip, { operator: op, netType, confidence: g.confidence, ts: Date.now() });
      });
    } catch (e) { /* сервис недоступен — покажем «не определён» */ }
  }
}

module.exports = { enrichGuests };
