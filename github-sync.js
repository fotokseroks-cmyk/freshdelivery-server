/* github-sync.js — зашивание настроек сайта и рекламы в репозиторий GitHub.
   Вызывается из server-admin.js: любая публикация через админку становится
   коммитом в репозиторий, а значит — живёт вечно (сон и перезапуски не стирают).

   Переменные окружения (Render → Environment → Add Environment Variable):
     GH_TOKEN  — Personal access token (classic) с правом repo
     GH_REPO   — владелец/репозиторий, например fotokseroks-cmyk/freshdelivery-server
     GH_BRANCH — ветка, обычно main (можно не указывать)
   Если GH_TOKEN или GH_REPO не заданы — зашивание выключено,
   сайт работает как раньше (настройки только до ближайшего перезапуска). */

'use strict';

const fs = require('fs');
const path = require('path');

const GH = {
  token: process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '',
  repo: process.env.GH_REPO || '',
  branch: process.env.GH_BRANCH || 'main',
  api: 'https://api.github.com'
};

function ready() {
  return !!(GH.token && GH.repo);
}

function ghReq(method, url, body) {
  return fetch(url, {
    method: method,
    headers: {
      'Authorization': 'Bearer ' + GH.token,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'freshdelivery-server',
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      return { ok: r.ok, status: r.status, j: j };
    });
  });
}

/* Очередь: коммиты идут строго по одному, чтобы не перетирать друг друга */
let chain = Promise.resolve();
function queued(fn) {
  chain = chain.then(fn).catch(function (e) {
    console.error('[github-sync] ошибка:', e.message);
    return false;
  });
  return chain;
}

/* Зашить файлы одним коммитом.
   files: [{ path: 'public/media/x.mp4', buf: Buffer }]
   Использует Git Data API (blob -> tree -> commit -> ref), поэтому
   свободно берёт файлы до 100 МБ, включая видео. */
function commitFiles(files, message) {
  if (!ready() || !files || !files.length) return Promise.resolve(false);
  return queued(async function () {
    const ref = await ghReq('GET', GH.api + '/repos/' + GH.repo + '/git/ref/heads/' + GH.branch);
    if (!ref.ok || !ref.j || !ref.j.object) throw new Error('не удалось прочитать ветку ' + GH.branch + ' (HTTP ' + ref.status + ')');
    const baseSha = ref.j.object.sha;

    const c0 = await ghReq('GET', GH.api + '/repos/' + GH.repo + '/git/commits/' + baseSha);
    if (!c0.ok || !c0.j || !c0.j.tree) throw new Error('не удалось прочитать коммит (HTTP ' + c0.status + ')');
    const baseTree = c0.j.tree.sha;

    const tree = [];
    for (const f of files) {
      const b = await ghReq('POST', GH.api + '/repos/' + GH.repo + '/git/blobs', {
        content: f.buf.toString('base64'),
        encoding: 'base64'
      });
      if (!b.ok || !b.j || !b.j.sha) throw new Error('не удалось создать blob для ' + f.path + ' (HTTP ' + b.status + ')');
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: b.j.sha });
    }

    const t = await ghReq('POST', GH.api + '/repos/' + GH.repo + '/git/trees', { base_tree: baseTree, tree: tree });
    if (!t.ok || !t.j || !t.j.sha) throw new Error('не удалось создать дерево файлов (HTTP ' + t.status + ')');

    const c = await ghReq('POST', GH.api + '/repos/' + GH.repo + '/git/commits', {
      message: message || 'Обновление с сайта',
      tree: t.j.sha,
      parents: [baseSha]
    });
    if (!c.ok || !c.j || !c.j.sha) throw new Error('не удалось создать коммит (HTTP ' + c.status + ')');

    const u = await ghReq('PATCH', GH.api + '/repos/' + GH.repo + '/git/refs/heads/' + GH.branch, {
      sha: c.j.sha,
      force: false
    });
    if (!u.ok) throw new Error('не удалось обновить ветку (HTTP ' + u.status + ')');

    console.log('[github-sync] зашито в репозиторий: ' + files.map(function (f) { return f.path; }).join(', '));
    return true;
  });
}

function commitFile(filePath, buf, message) {
  return commitFiles([{ path: filePath, buf: buf }], message);
}

/* Восстановление настроек после пересоздания диска (деплой, пробуждение):
   если data/site.json на диске нет — скачиваем его из репозитория. */
function restoreOnBoot(dataDir) {
  if (!ready()) return;
  const file = path.join(dataDir, 'site.json');
  if (fs.existsSync(file)) return;
  fetch('https://raw.githubusercontent.com/' + GH.repo + '/' + GH.branch + '/data/site.json', {
    headers: { 'User-Agent': 'freshdelivery-server' }
  }).then(function (r) {
    return r.ok ? r.text() : '';
  }).then(function (txt) {
    if (!txt) return;
    try { JSON.parse(txt); } catch (e) { return; }
    try {
      fs.writeFileSync(file, txt);
      console.log('[github-sync] настройки сайта восстановлены из репозитория');
    } catch (e) {}
  }).catch(function () {});
}

module.exports = { ready: ready, commitFile: commitFile, commitFiles: commitFiles, restoreOnBoot: restoreOnBoot };
