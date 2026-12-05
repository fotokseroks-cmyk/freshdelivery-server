/* github-sync.js — сохранение настроек и медиа в репозиторий GitHub.
   Подключается из server-admin.js: const gh = require('./github-sync');
   Нужны переменные окружения (Render → Environment):
     GH_TOKEN  — токен GitHub с правом repo (ghp_...)
     GH_REPO   — «логин/имя-репозитория», например ivan/freshdelivery
     GH_BRANCH — необязательно, по умолчанию main
   Без них модуль спит, сервер работает как раньше (на память).
   NEW: элементы с флагом del: true удаляются из репозитория —
   так при каждой публикации старая версия медиа стирается навсегда. */
'use strict';
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.GH_TOKEN || '';
const REPO = process.env.GH_REPO || '';
const BRANCH = process.env.GH_BRANCH || 'main';
const API = 'https://api.github.com';

function ready() { return !!(TOKEN && REPO); }

function ghFetch(p, opts) {
  opts = opts || {};
  opts.headers = Object.assign({
    'Authorization': 'Bearer ' + TOKEN,
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'freshdelivery-server'
  }, opts.headers || {});
  return fetch(API + p, opts).then(r =>
    r.json().then(j => ({ ok: r.ok, status: r.status, json: j }))
  ).catch(e => ({ ok: false, status: 0, json: { message: e.message } }));
}

/* Очередь: коммиты идут строго по одному, чтобы не столкнуться
   на обновлении ветки. */
const pending = [];
let running = false;

function commitFiles(files, message) {
  if (!ready() || !files || !files.length) return;
  pending.push({ files, message });
  pump();
}
async function pump() {
  if (running) return;
  running = true;
  while (pending.length) {
    const job = pending.shift();
    try { await commitOnce(job.files, job.message); }
    catch (e) { console.error('[github-sync] ошибка коммита:', (e && e.message) || e); }
  }
  running = false;
}
async function commitOnce(files, message) {
  const ref = await ghFetch('/repos/' + REPO + '/git/ref/heads/' + BRANCH);
  if (!ref.ok) throw new Error('ветка не найдена: ' + (ref.json.message || BRANCH));
  const baseSha = ref.json.object.sha;
  const items = [];
  for (const f of files) {
    if (f.del) {
      /* Удаление файла: sha = null в дереве означает «файла больше нет» */
      items.push({ path: f.path, mode: '100644', type: 'blob', sha: null });
      continue;
    }
    const b = await ghFetch('/repos/' + REPO + '/git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: f.buf.toString('base64'), encoding: 'base64' })
    });
    if (!b.ok) throw new Error('blob: ' + (b.json.message || ''));
    items.push({ path: f.path, mode: '100644', type: 'blob', sha: b.json.sha });
  }
  const baseCommit = await ghFetch('/repos/' + REPO + '/git/commits/' + baseSha);
  if (!baseCommit.ok) throw new Error('commit: ' + (baseCommit.json.message || ''));
  const tree = await ghFetch('/repos/' + REPO + '/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseCommit.json.tree.sha, tree: items })
  });
  if (!tree.ok) throw new Error('tree: ' + (tree.json.message || ''));
  const commit = await ghFetch('/repos/' + REPO + '/git/commits', {
    method: 'POST',
    body: JSON.stringify({
      message: message || 'Обновление настроек',
      tree: tree.json.sha,
      parents: [baseSha]
    })
  });
  if (!commit.ok) throw new Error('commit: ' + (commit.json.message || ''));
  const upd = await ghFetch('/repos/' + REPO + '/git/refs/heads/' + BRANCH, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.json.sha, force: false })
  });
  if (!upd.ok) throw new Error('ref: ' + (upd.json.message || ''));
  console.log('[github-sync] сохранено в репозиторий: ' + (message || '') +
    ' (' + files.length + ' файл.)');
}

/* Восстановление после перезапуска: настройки, журнал гостей и медиа */
async function restoreFile(repoPath, localPath) {
  const r = await fetch('https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/' + repoPath,
    { headers: { 'Authorization': 'Bearer ' + TOKEN } });
  if (r.ok) {
    fs.mkdirSync(path.dirname(localPath), { recursive: true });
    fs.writeFileSync(localPath, Buffer.from(await r.arrayBuffer()));
    return true;
  }
  return false;
}
async function restoreOnBoot(dataDir) {
  if (!ready()) return;
  try {
    let n = 0;
    if (await restoreFile('data/site.json', path.join(dataDir, 'site.json'))) n++;
    if (await restoreFile('data/visitors.json', path.join(dataDir, 'visitors.json'))) n++;
    const tree = await ghFetch('/repos/' + REPO + '/git/trees/' + BRANCH + '?recursive=1');
    if (tree.ok) {
      const media = (tree.json.tree || []).filter(t =>
        t.type === 'blob' && t.path.indexOf('public/media/') === 0);
      for (const item of media) {
        const localPath = path.join(__dirname, item.path);
        if (fs.existsSync(localPath)) continue;
        fs.mkdirSync(path.dirname(localPath), { recursive: true });
        const raw = await fetch('https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/' + item.path,
          { headers: { 'Authorization': 'Bearer ' + TOKEN } });
        if (raw.ok) fs.writeFileSync(localPath, Buffer.from(await raw.arrayBuffer()));
      }
      if (media.length) console.log('[github-sync] восстановлено медиа-файлов: ' + media.length);
    }
    if (n) console.log('[github-sync] настройки восстановлены из репозитория');
  } catch (e) {
    console.error('[github-sync] восстановление:', (e && e.message) || e);
  }
}

module.exports = { ready, commitFiles, restoreOnBoot };
