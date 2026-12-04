<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Админка — Посетители</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Segoe UI',system-ui,Arial,sans-serif;background:#eef3fa;color:#1e293b}
/* ---------- ВХОД ---------- */
#login{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:10;background:#eef3fa}
.login-card{background:#fff;border-radius:22px;box-shadow:0 18px 50px rgba(30,64,175,.14);padding:38px 40px;width:360px;text-align:center}
.shield{width:64px;height:64px;margin:0 auto 14px;border-radius:18px;background:linear-gradient(135deg,#60a5fa,#3b82f6);display:flex;align-items:center;justify-content:center;font-size:30px}
.login-card h1{font-size:22px;margin-bottom:6px}
.login-card .sub{color:#64748b;font-size:13px;margin-bottom:20px}
#pass{width:100%;padding:14px;font-size:15px;border:1.5px solid #dbe4f0;border-radius:12px;outline:none;transition:border .2s}
#pass:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.15)}
#loginBtn{width:100%;margin-top:14px;padding:12px;border:0;border-radius:12px;background:linear-gradient(135deg,#3b82f6,#2563eb);color:#fff;font-size:15px;font-weight:600;cursor:pointer}
.msg{margin-top:14px;font-size:13px;min-height:18px;color:#64748b}
.msg.err{color:#ef4444}
/* ---------- ОБОЛОЧКА ---------- */
#app{display:none}
header{display:flex;justify-content:space-between;align-items:center;background:#fff;padding:10px 18px;box-shadow:0 2px 10px rgba(15,23,42,.06);position:sticky;top:0;z-index:50}
.hl{display:flex;gap:14px;align-items:center}
.hl h1{font-size:17px;color:#1d4ed8}
.tab{padding:8px 20px;border-radius:10px;border:1.5px solid #e2e8f0;background:#fff;color:#334155;font-size:14px;font-weight:600;cursor:pointer}
.tab.active{background:#2563eb;border-color:#2563eb;color:#fff}
.logoutBtn{padding:8px 18px;border:1.5px solid #e2e8f0;background:#fff;border-radius:10px;cursor:pointer;font-size:13px;color:#334155}
main{display:grid;grid-template-columns:250px 1fr 460px;height:calc(100vh - 52px)}
/* ---------- ЛЕВАЯ КОЛОНКА ---------- */
aside{background:#f8fafc;padding:16px 14px;overflow-y:auto;border-right:1px solid #e2e8f0}
.stat-card{display:flex;justify-content:space-between;align-items:center;background:#e8edfb;border-radius:12px;padding:14px 16px;margin-bottom:10px;font-size:14px;color:#334155}
.stat-card b{font-size:17px;color:#0f172a}
.sec-title{margin:16px 2px 8px;font-size:12px;font-weight:700;letter-spacing:.5px;color:#64748b}
.city-item{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:10px;cursor:pointer;font-size:13.5px}
.city-item:hover{background:#e2e8f0}
.city-item.sel{background:#e8edfb}
.city-item .num{width:22px;height:22px;border-radius:50%;background:#2563eb;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.city-item .nm{color:#2563eb;font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.city-item .cnt{min-width:30px;height:22px;border-radius:11px;background:#2563eb;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 8px}
/* ---------- КАРТА ---------- */
#map{height:100%}
.pulse-wrap{position:relative;width:36px;height:36px}
.pulse-ring{position:absolute;left:3px;top:3px;width:30px;height:30px;border-radius:50%;background:rgba(225,29,72,.45);animation:pulse22 1.8s ease-out infinite}
.pulse-dot{position:absolute;left:11px;top:11px;width:14px;height:14px;border-radius:50%;background:#e11d48;border:2px solid #fff;box-shadow:0 1px 4px rgba(15,23,42,.35)}
@keyframes pulse22{0%{transform:scale(.6);opacity:.8}100%{transform:scale(2.6);opacity:0}}
/* ---------- ПРАВАЯ ПАНЕЛЬ ---------- */
.rpanel{background:#f8fafc;border-left:1px solid #e2e8f0;overflow-y:auto;padding:14px}
.rp-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.rp-head h2{font-size:18px;color:#2563eb}
.rp-close{border:0;background:#fff;border-radius:10px;width:34px;height:34px;font-size:17px;cursor:pointer;color:#334155;box-shadow:0 1px 4px rgba(15,23,42,.08)}
.block{background:#e8edfb;border-radius:14px;padding:14px 16px;margin-bottom:14px}
.block>.b-title{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:700;color:#1d4ed8;margin-bottom:10px}
.vrow{display:flex;justify-content:space-between;gap:10px;padding:6px 0;font-size:13.5px;border-bottom:1px solid #dbe4f0}
.vrow:last-child{border-bottom:0}
.vrow .dev{color:#1e293b}
.vrow .dev small{color:#64748b;font-size:11.5px;margin-left:6px}
.vrow .vc{color:#2563eb;font-weight:700;white-space:nowrap}
.gcard{background:#e8edfb;border-radius:14px;padding:14px 16px;margin-bottom:14px}
.gcard h3{font-size:15.5px;margin-bottom:10px;color:#0f172a}
.grow{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid #dbe4f0;font-size:13.5px}
.grow:last-child{border-bottom:0}
.grow .gi{width:26px;height:26px;border-radius:50%;background:#2563eb;color:#fff;font-size:12.5px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.grow .gl{width:160px;color:#334155;flex-shrink:0;font-weight:600}
.grow .gv{flex:1;color:#0f172a;word-break:break-word}
.grow .note{color:#64748b;font-size:12.5px;margin-top:4px}
.badge{display:inline-block;border-radius:9px;padding:3px 10px;font-size:12px;font-weight:700}
.badge.ok{background:#dcfce7;color:#15803d}
.badge.off{background:#e2e8f0;color:#64748b}
.badge.vpn{background:#dcfce7;color:#15803d}
.badge.warn{background:#fef9c3;color:#854d0e}
.doton{display:inline-block;width:9px;height:9px;border-radius:50%;background:#22c55e;margin-right:6px}
.bbar{height:8px;border-radius:5px;background:#cbd5e1;margin-top:6px;max-width:220px;overflow:hidden}
.bbar i{display:block;height:100%;border-radius:5px;background:#2563eb}
.pages li{font-size:12.5px;padding:3px 0;border-bottom:1px dashed #dbe4f0;list-style:none;word-break:break-all;display:flex;justify-content:space-between;gap:8px}
.pages li span:last-child{color:#64748b;white-space:nowrap}
.empty{color:#64748b;padding:20px 6px;font-size:13.5px}
.ipcard22{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:6px 9px;margin-top:6px;font-size:11.5px;color:#1e293b;line-height:1.7}
.ipcard22 .iprow22{display:flex;justify-content:space-between;align-items:baseline;gap:8px;white-space:nowrap}
.ipcard22 .iprow22 .ipv22{overflow:hidden;text-overflow:ellipsis}
.ipk22{color:#64748b;flex-shrink:0}
/* ---------- УВЕДОМЛЕНИЯ ---------- */
.notify-wrap{padding:24px;max-width:680px;overflow-y:auto;height:calc(100vh - 52px)}
.notify-wrap h2{font-size:18px;margin-bottom:14px}
#ntext{width:100%;height:110px;padding:12px;border:1.5px solid #dbe4f0;border-radius:12px;font-size:14px;resize:vertical;outline:none;font-family:inherit}
#ntext:focus{border-color:#3b82f6}
#vtext{width:100%;height:110px;padding:12px;border:1.5px solid #dbe4f0;border-radius:12px;font-size:14px;resize:vertical;outline:none;font-family:inherit}
#vtext:focus{border-color:#3b82f6}
.tpl-block{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px;margin-bottom:12px}
.tpl-title{font-size:13px;color:#64748b;margin-bottom:8px}
.tpl-row{display:flex;flex-wrap:wrap;gap:8px}
.tpl-btn{padding:8px 12px;border:1.5px solid #dbe4f0;background:#f8fafc;border-radius:10px;font-size:13px;cursor:pointer;color:#334155}
.tpl-btn:hover{border-color:#3b82f6;color:#2563eb}
.n-opt{margin-top:12px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:14px}
.n-colors{display:flex;gap:8px}
.cbtn{width:34px;height:34px;border-radius:10px;border:2px solid transparent;cursor:pointer}
.cbtn.sel{border-color:#1e293b}
.vcbtn{width:34px;height:34px;border-radius:10px;border:2px solid transparent;cursor:pointer}
.vcbtn.sel{border-color:#1e293b}
.custom-color{display:flex;align-items:center;gap:6px}
.custom-color input[type=color]{width:34px;height:34px;border:1.5px solid #dbe4f0;border-radius:10px;padding:2px;background:#fff;cursor:pointer}
.n-media{margin-top:16px;display:grid;gap:12px;grid-template-columns:1fr 1fr}
@media(max-width:700px){.n-media{grid-template-columns:1fr}}
.n-media-block{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px}
.n-media-title{font-weight:700;font-size:14px;margin-bottom:10px;color:#0f172a}
.n-media-block .btn{padding:9px 14px;font-size:13px;margin-right:8px;margin-top:4px}
.n-musinfo{font-size:13px;color:#334155;margin-top:10px}
.n-vol{margin-top:10px;font-size:13px;display:flex;align-items:center;gap:8px}
.n-vol input[type=range]{flex:1;max-width:220px}
.note-sm{font-size:12px;color:#64748b;margin-top:8px;line-height:1.5}
.bg-prev{margin-top:10px}
.bg-prev img{max-width:100%;max-height:120px;border-radius:10px;border:1px solid #e2e8f0}
.n-actions{margin-top:16px;display:flex;gap:10px}
.btn{padding:11px 22px;border:0;border-radius:12px;font-size:14px;font-weight:600;cursor:pointer}
.btn-go{background:linear-gradient(135deg,#3b82f6,#2563eb);color:#fff}
.btn-stop{background:#fff;border:1.5px solid #e2e8f0;color:#334155}
.n-status{margin-top:12px;font-size:13px;color:#64748b}
/* ---------- ПРЕДПРОСМОТР (общий для фото и видео) ---------- */
.pv-wrap{padding:16px 0}
.preview-browser{max-width:560px;margin:0 auto;border-radius:12px 12px 0 0;overflow:hidden;border:1px solid #dbe4f0;border-bottom:0}
.pv-bar{display:flex;align-items:center;gap:6px;background:#e2e8f0;padding:7px 10px}
.pv-dot{width:10px;height:10px;border-radius:50%}
.pv-url{flex:1;background:#fff;border-radius:7px;font-size:11.5px;color:#64748b;padding:4px 10px}
.preview-box{position:relative;height:300px;background:#0f172a;overflow:hidden;display:flex;align-items:center;justify-content:center}
.preview-box img.pv-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none}
.pv-overlay{position:absolute;inset:0;background:rgba(15,23,42,.55);display:none;z-index:1}
.pv-text{position:relative;z-index:2;color:#fff;font-size:20px;font-weight:600;text-align:center;max-width:85%;padding:10px;text-shadow:0 2px 8px rgba(0,0,0,.5);white-space:pre-wrap}
.pv-empty{color:#94a3b8;font-size:13px;z-index:1;text-align:center}
.pv-caption{text-align:center;font-size:12px;color:#64748b;margin-top:6px}
.pv-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;display:none}
.pv-controls{display:flex;gap:18px;flex-wrap:wrap;margin-top:14px;font-size:13px;color:#334155;align-items:center}
.pv-controls label{display:flex;align-items:center;gap:8px}
.pv-controls input[type=range]{width:120px}
.pv-reset-row{margin-top:10px}
.pv-reset{padding:6px 12px;border:1.5px solid #dbe4f0;background:#f8fafc;border-radius:9px;font-size:12.5px;cursor:pointer;color:#334155}
</style>
</head>
<body>

<div id="login">
  <div class="login-card">
    <div class="shield">🛡️</div>
    <h1>Админка</h1>
    <div class="sub">Введите пароль, чтобы продолжить</div>
    <input id="pass" type="password" placeholder="Пароль">
    <button id="loginBtn">Войти</button>
    <div class="msg" id="lmsg"></div>
  </div>
</div>

<div id="app">
<header>
  <div class="hl">
    <h1>Посетители — в сети</h1>
    <button class="tab active" data-tab="guests">Посетители</button>
    <button class="tab" data-tab="notify">Фото уведомление</button>
    <button class="tab" data-tab="vnotify">Видео уведомление</button>
  </div>
  <button class="logoutBtn" id="logoutBtn">Выйти</button>
</header>
<main id="mainGuests">
  <aside>
    <div class="stat-card">Всего гостей <b id="stTotal">0</b></div>
    <div class="stat-card">В сети сейчас <b id="stOnline">0</b></div>
    <div class="stat-card">С источников <b id="stSources">0</b></div>
    <div class="sec-title">ГОРОДА ПОСЕТИТЕЛЕЙ</div>
    <div id="cities"></div>
  </aside>
  <div id="map"></div>
  <div class="rpanel" id="rpanel"></div>
</main>

<div class="notify-wrap" id="notifyTab" style="display:none">
  <h2>Фото уведомление</h2>

  <div class="pv-wrap">
    <div class="preview-browser">
      <div class="pv-bar">
        <span class="pv-dot" style="background:#f87171"></span>
        <span class="pv-dot" style="background:#fbbf24"></span>
        <span class="pv-dot" style="background:#34d399"></span>
        <span class="pv-url">freshdelivery — как это увидит гость</span>
      </div>
      <div class="preview-box" id="pvBox">
        <img id="pvBgImg" class="pv-bg" alt="">
        <div id="pvOverlay" class="pv-overlay"></div>
        <div id="pvText" class="pv-text"></div>
        <div id="pvEmpty" class="pv-empty">Здесь появится предпросмотр фото уведомления —<br>так его увидят посетители сайта</div>
      </div>
    </div>
    <div class="pv-caption">Так фото уведомление будет выглядеть на экране посетителя</div>
    <div class="pv-controls">
      <label>↔ Влево / вправо <input type="range" id="posX" min="-200" max="200" value="0"><b id="posXVal">0</b></label>
      <label>↕ Вверх / вниз <input type="range" id="posY" min="-200" max="200" value="0"><b id="posYVal">0</b></label>
    </div>
    <div class="pv-reset-row">
      <button class="pv-reset" id="pvReset">Сбросить позицию</button>
    </div>
  </div>

  <div class="tpl-block">
    <div class="tpl-title">Шаблоны — нажмите, и текст подставится в поле</div>
    <div class="tpl-row" id="tplRow"></div>
  </div>
  <textarea id="ntext" placeholder="Текст уведомления для посетителей…"></textarea>
  <div class="n-opt">
    <b>Цвет фона (пока картинка не загружена):</b>
    <div class="n-colors">
      <button class="cbtn sel" data-c="info" style="background:#2563eb" title="Синий"></button>
      <button class="cbtn" data-c="warn" style="background:#d97706" title="Жёлтый"></button>
      <button class="cbtn" data-c="danger" style="background:#dc2626" title="Красный"></button>
    </div>
    <label class="custom-color">Свой цвет: <input type="color" id="nbgColor" value="#0f172a"></label>
    <label><input type="checkbox" id="nfull"> Полностью закрыть сайт (тёмный экран без закрытия)</label>
  </div>
  <div class="n-media">
    <div class="n-media-block">
      <div class="n-media-title">🖼 Фон тёмного экрана</div>
      <input type="file" id="bgFile" accept="image/*" style="display:none">
      <button class="btn btn-stop" id="bgBtn">Загрузить картинку фона</button>
      <button class="btn btn-stop" id="bgClear">Убрать картинку</button>
      <div class="bg-prev" id="bgPrev" style="display:none"><img id="bgImg" alt=""></div>
    </div>
    <div class="n-media-block">
      <div class="n-media-title">🎵 Фоновая музыка</div>
      <input type="file" id="musFile" accept="audio/*" style="display:none">
      <button class="btn btn-stop" id="musBtn">Загрузить музыку (MP3)</button>
      <button class="btn btn-stop" id="musClear">Убрать музыку</button>
      <div class="n-musinfo" id="musInfo">Музыка не загружена</div>
      <div class="n-vol">Громкость: <input type="range" id="nvol" min="0" max="100" value="35"> <b id="nvolVal">35%</b></div>
      <div class="note-sm">Браузеры не дают играть звук до первого касания сайта: музыка включится, когда гость впервые тапнет или кликнет по странице. Кнопок на сайте не будет — звук просто появится в фоне.</div>
    </div>
  </div>
  <div class="n-actions">
    <button class="btn btn-go" id="nSet">Опубликовать</button>
    <button class="btn btn-stop" id="nClear">Снять уведомление</button>
  </div>
  <div class="n-status" id="nStatus"></div>
</div>

<div class="notify-wrap" id="vnotifyTab" style="display:none">
  <h2>Видео уведомление</h2>
  <div class="pv-wrap">
    <div class="preview-browser">
      <div class="pv-bar">
        <span class="pv-dot" style="background:#f87171"></span>
        <span class="pv-dot" style="background:#fbbf24"></span>
        <span class="pv-dot" style="background:#34d399"></span>
        <span class="pv-url">freshdelivery — как это увидит гость</span>
      </div>
      <div class="preview-box" id="vpvBox">
        <video id="vpvVideo" class="pv-video" autoplay muted loop playsinline></video>
        <div id="vpvText" class="pv-text"></div>
        <div id="vpvEmpty" class="pv-empty">Здесь появится предпросмотр видео уведомления —<br>так его увидят посетители сайта</div>
      </div>
    </div>
    <div class="pv-caption">Так видео уведомление будет выглядеть на экране посетителя</div>
    <div class="pv-controls">
      <label>↔ Влево / вправо <input type="range" id="vposX" min="-200" max="200" value="0"><b id="vposXVal">0</b></label>
      <label>↕ Вверх / вниз <input type="range" id="vposY" min="-200" max="200" value="0"><b id="vposYVal">0</b></label>
    </div>
    <div class="pv-reset-row">
      <button class="pv-reset" id="vpvReset">Сбросить позицию</button>
    </div>
  </div>

  <div class="tpl-block">
    <div class="tpl-title">Шаблоны — нажмите, и текст подставится в поле</div>
    <div class="tpl-row" id="vtplRow"></div>
  </div>
  <textarea id="vtext" placeholder="Текст видео уведомления для посетителей…"></textarea>
  <div class="n-opt">
    <b>Цвет фона (пока видео не загружено):</b>
    <div class="n-colors">
      <button class="vcbtn sel" data-vc="info" style="background:#2563eb" title="Синий"></button>
      <button class="vcbtn" data-vc="warn" style="background:#d97706" title="Жёлтый"></button>
      <button class="vcbtn" data-vc="danger" style="background:#dc2626" title="Красный"></button>
    </div>
    <label class="custom-color">Свой цвет: <input type="color" id="vnbgColor" value="#0f172a"></label>
    <label><input type="checkbox" id="vfull" checked> Видео на весь экран (закрыть сайт целиком)</label>
  </div>
  <div class="n-media">
    <div class="n-media-block">
      <div class="n-media-title">🎬 Видеофон уведомления</div>
      <input type="file" id="vFile" accept="video/*" style="display:none">
      <button class="btn btn-stop" id="vBtn">Загрузить видео</button>
      <button class="btn btn-stop" id="vDel">Убрать видео</button>
      <div class="n-musinfo" id="vInfo">Видео не загружено</div>
      <div class="note-sm">Видео играет в фоне без звука, по кругу — как заставка. Текст ложится поверх. Лучше всего MP4 весом до 20 МБ: тяжёлое видео долго грузится у гостей.</div>
    </div>
  </div>
  <div class="n-actions">
    <button class="btn btn-go" id="vSet">Опубликовать</button>
    <button class="btn btn-stop" id="vClearBtn">Снять видео уведомление</button>
  </div>
  <div class="n-status" id="vStatus"></div>
</div>
</div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
'use strict';
/* АДРЕС СЕРВЕРА: если файл открыт с диска (file://) — стучимся напрямую на Render */
var SERVER_ORIGIN = location.origin;
if(location.protocol==='file:'||location.hostname===''||location.hostname==='localhost'){
  SERVER_ORIGIN='https://freshdelivery-server.onrender.com';
}
var API = SERVER_ORIGIN + '/api/admin/';
var pass = '';
try { pass = localStorage.getItem('fd_admin_pass') || ''; } catch (e) {}
var data = null, cityFilter = null, selVid = null, curTab = 'guests', map = null, markers = [];
var CITY_ICON = ['1','2','3','4','5','6','7','8','9','10'];

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function api(path,opts,cb){
  opts=opts||{};
  opts.headers=Object.assign({'x-admin-pass':pass},opts.headers||{});
  fetch(API+path,opts).then(function(r){
    if(r.status===401){showLogin();throw new Error('unauthorized');}
    return r.json();
  }).then(function(j){cb(j);}).catch(function(e){});
}
function tsStr(t){
  if(!t) return '—';
  var d=new Date(t*1000);
  return d.toLocaleDateString('ru-RU')+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
}
function timeOnly(t){
  if(!t) return '—';
  var d=new Date(t*1000), now=new Date();
  var hm=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  return d.toDateString()===now.toDateString()?('сегодня, '+hm):(d.toLocaleDateString('ru-RU')+', '+hm);
}
function timeFmt22(t){
  if(!t) return '—';
  var d=new Date(t*1000), now=new Date();
  var hm=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  return d.toDateString()===now.toDateString()?(hm+' — сегодня'):(hm+' — '+d.toLocaleDateString('ru-RU'));
}
function ago(t){
  var s=Math.floor(Date.now()/1000)-(t||0);
  if(s<60)return 'только что';
  if(s<3600)return Math.floor(s/60)+' мин назад';
  if(s<86400)return Math.floor(s/3600)+' ч назад';
  return Math.floor(s/86400)+' дн назад';
}
function visitsWord(n){
  n=Math.max(1,n|0);
  var a=n%10,b=n%100;
  if(a===1&&b!==11)return 'визит';
  if(a>=2&&a<=4&&(b<10||b>=20))return 'визита';
  return 'визитов';
}
function ipPhrase(n){
  n=Math.max(0,n|0);
  if(n<=1)return '';
  return 'с '+n+' разных IP';
}
function fmtCoord(v){return (v==null?'—':Number(v).toFixed(2));}
function parseDevice(m){
  m=String(m||'');
  var out={os:'',ver:'',bits:'',arch:'',cores:'',ram:''};
  var om=m.match(/Windows\s+([\d.]+)(?:\s*·\s*(\d{4}))?/i);
  var am=m.match(/(macOS|Android|iOS|Linux)(?:\s+([\d.]+))?/i);
  if(om){out.os='Windows '+om[1];out.ver=om[2]||'';}
  else if(am){out.os=am[1];out.ver=am[2]||'';}
  else{out.os=m?'—':'';}
  var bm=m.match(/(32|64)-бит/i);out.bits=bm?bm[1]+'-бит':'';
  var aa=m.match(/x86-64|ARM[0-9A-Za-z]*/i);out.arch=aa?aa[0]:'';
  var cm=m.match(/(\d+)\s*ядер/);out.cores=cm?cm[1]:'';
  var rm=m.match(/≈?\s*\d+\s*ГБ\s*ОЗУ/);out.ram=rm?rm[0].trim().replace('ОЗУ','').trim():'';
  return out;
}

/* ---------- ВХОД ---------- */
function showLogin(){
  document.getElementById('app').style.display='none';
  document.getElementById('login').style.display='flex';
}
document.getElementById('loginBtn').onclick=function(){
  var p=document.getElementById('pass').value.trim();
  var m=document.getElementById('lmsg');
  m.className='msg';m.textContent='Проверяем…';
  fetch(API+'data',{headers:{'x-admin-pass':p}}).then(function(r){
    if(r.status!==200){m.className='msg err';m.textContent='Неверный пароль';return null;}
    return r.json();
  }).then(function(j){
    if(!j)return;
    pass=p;
    try{localStorage.setItem('fd_admin_pass',p);}catch(e){}
    document.getElementById('login').style.display='none';
    document.getElementById('app').style.display='block';
    refresh();
  }).catch(function(){
    m.className='msg err';
    m.textContent='Не удалось связаться с сервером. Если файл открыт с диска — залей его в папку public на Render и открой freshdelivery-server.onrender.com/admin.html';
  });
};
document.getElementById('pass').addEventListener('keydown',function(e){
  if(e.key==='Enter')document.getElementById('loginBtn').click();
});
document.getElementById('logoutBtn').onclick=function(){
  pass='';
  try{localStorage.removeItem('fd_admin_pass');}catch(e){}
  showLogin();
};

/* ---------- ДАННЫЕ ---------- */
function refresh(){
  if(!pass)return;
  api('data',{},function(j){
    data=j;
    document.getElementById('stTotal').textContent=j.stats.total;
    document.getElementById('stOnline').textContent=j.stats.online;
    document.getElementById('stSources').textContent=j.stats.sources;
    renderCities();
    drawMap();
    renderPanel();
  });
}
function guestsOfCity(){
  return data.guests.filter(function(g){return cityFilter===null||g.city===cityFilter;});
}

/* ---------- ГОРОДА ---------- */
function renderCities(){
  var list=data.cities.slice().sort(function(a,b){return b.count-a.count;});
  var html='<div class="city-item'+(cityFilter===null?' sel':'')+'" data-c=""><span class="num">•</span><span class="nm">Все города</span><span class="cnt">'+data.stats.total+'</span></div>';
  list.forEach(function(c,i){
    html+='<div class="city-item'+(cityFilter===c.name?' sel':'')+'" data-c="'+esc(c.name)+'"><span class="num">'+(CITY_ICON[i]||(i+1))+'</span><span class="nm">'+esc(c.name)+'</span><span class="cnt">'+c.count+'</span></div>';
  });
  document.getElementById('cities').innerHTML=html;
  Array.prototype.forEach.call(document.querySelectorAll('.city-item'),function(el){
    el.onclick=function(){
      var v=el.getAttribute('data-c');
      cityFilter=v===''?null:v;
      selVid=null;
      renderCities();drawMap();renderPanel();
    };
  });
}

/* ---------- КАРТА ---------- */
function pulseIcon(g){
  return L.divIcon({
    className:'',
    iconSize:[36,36],
    iconAnchor:[18,18],
    html:'<div class="pulse-wrap">'
      +'<div class="pulse-ring" style="'+(g.online?'':'animation-duration:3.2s;opacity:.4')+'"></div>'
      +'<div class="pulse-dot"></div>'
      +'</div>'
  });
}
function drawMap(){
  if(!map){
    map=L.map('map').setView([55.7,37.6],9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap'}).addTo(map);
    markers=L.featureGroup().addTo(map);
  }
  setTimeout(function(){if(map)map.invalidateSize();},60);
  markers.clearLayers();
  var list=guestsOfCity();
  var shown=0;
  list.forEach(function(g){
    if(g.lat==null||g.lon==null)return;
    shown++;
    L.marker([g.lat,g.lon],{icon:pulseIcon(g)})
      .bindPopup('<b>'+esc(g.model)+'</b><br>'+esc(g.city)+(g.country?', '+esc(g.country):'')+'<br>'+(g.online?'<span style="color:#15803d">● В сети</span>':'Не в сети')+' · визитов: '+g.visits)
      .on('click',function(){selVid=g.vid;renderPanel();})
      .addTo(markers);
  });
  if(shown){try{map.fitBounds(markers.getBounds().pad(0.25));}catch(e){}}
}

/* ---------- ПРАВАЯ ПАНЕЛЬ ---------- */
function guestRow(n,label,valueHtml){
  return '<div class="grow"><span class="gi">'+n+'</span><span class="gl">'+label+'</span><span class="gv">'+valueHtml+'</span></div>';
}
function renderPanel(){
  var rp=document.getElementById('rpanel');
  if(cityFilter===null){
    rp.innerHTML='<div class="empty">Выберите город слева или точку на карте — здесь появятся гости выбранного города.</div>';
    return;
  }
  var list=guestsOfCity();
  var title='<div class="rp-head"><h2>'+esc(cityFilter)+'</h2><button class="rp-close" id="rpClose">✕</button></div>';
  if(!list.length){
    rp.innerHTML=title+'<div class="empty">В этом городе пока нет гостей.</div>';
    var bx=document.getElementById('rpClose');
    if(bx)bx.onclick=closePanel;
    return;
  }
  var h=title;
  h+='<div class="block"><div class="b-title">⏱ Сколько раз заходил на сайт</div>';
  list.forEach(function(g){
    var ipP=ipPhrase(g.ipsCount||0);
    h+='<div class="vrow"><span class="dev">'+esc(g.model)+' · '+esc(g.browser)+'<small>'+esc(g.fp)+'</small></span><span class="vc">'+g.visits+' '+visitsWord(g.visits)+(ipP?' <small style="color:#64748b">'+ipP+'</small>':'')+'</span></div>';
  });
  h+='</div>';

  h+='<div class="sec-title" style="margin-top:4px">ГОСТИ ЭТОГО ГОРОДА</div>';
  list.forEach(function(g){
    var selCls=(selVid===g.vid)?'box-shadow:0 0 0 2px #2563eb;':'';
    h+='<div class="gcard" data-vid="'+esc(g.vid)+'" style="cursor:pointer;'+selCls+'">';
    h+='<h3>'+esc(g.model)+' · '+esc(g.os)+' · '+esc(g.browser)+'</h3>';
    var dv=parseDevice((g.os?g.os+' ':'')+(g.model||''));
    h+=guestRow(1,'Статус в сети', g.online?'<span class="doton"></span>В сети':'<span class="badge off">Не в сети · '+ago(g.lastSeen)+'</span>');
    h+=guestRow(2,'🪟 Операционная система',
      dv.os&&dv.os!=='—'
        ?('<b>'+esc(dv.os)+'</b>'+(dv.ver?' · версия '+esc(dv.ver):'')+(dv.bits?' · '+esc(dv.bits):'')+(dv.arch?' ('+esc(dv.arch)+')':''))
        :('— <span class="note">система не определена</span>'));
    h+=guestRow(3,'🖥 Компьютер',
      (dv.cores||dv.ram)
        ?('<b>'+(dv.cores?esc(dv.cores)+' ядер':'')+(dv.cores&&dv.ram?' · ':'')+(dv.ram?esc(dv.ram)+' ГБ ОЗУ':'')+'</b>')
        :'— <span class="note">для телефона не считается</span>');
    h+=guestRow(4,'🌐 Браузер', g.browser?('<b>'+esc(g.browser)+'</b>'):'—');
    h+=guestRow(5,'💻 Экран и язык', (g.screen?'экран '+esc(g.screen):'—')+(g.lang?' · язык '+esc(g.lang):''));
    var bat=(g.battery!=null&&g.battery!=='')?Number(g.battery):null;
    h+=guestRow(6,'🔋 Заряд батареи', bat!=null?('<span class="badge ok">'+bat+'%'+(g.charging?' ⚡ заряжается':'')+'</span><div class="bbar"><i style="width:'+Math.min(100,Math.max(0,bat))+'%"></i></div>'):'—');
    h+=guestRow(7,'📶 Wi-Fi сети', esc(g.city+(g.country?', '+g.country:''))+(g.isp?'<br>Провайдер: '+esc(g.isp):'')+(g.ip?'<br>IP: '+esc(g.ip):''));
    h+=guestRow(8,'📍 Геоданные по IP', (g.lat!=null?(fmtCoord(g.lat)+', '+fmtCoord(g.lon)):'—')+' · точность: до города');
    h+=guestRow(9,'🛡 VPN', g.vpn?'<span class="badge vpn">Использует VPN</span>':'Не обнаружен');
    h+=guestRow(10,'🗺 Геоданные устройства','<span class="note">Гость не разрешил доступ</span>');
    h+=guestRow(11,'🏠 Адрес местонахождения','<b>'+esc(g.city)+(g.country?', '+g.country:'')+(g.region?', '+g.region:'')+'</b><span class="note">устанавливается по геоданным</span>');
    h+=guestRow(12,'🔑 Отпечатки', esc(g.fp)+' · Источник: <b>'+esc(g.source)+'</b>');
    h+=guestRow(13,'⏰ Когда зашёл', esc(timeOnly(g.firstSeen)));
    h+=guestRow(14,'🚪 Когда вышел', g.online?'<span class="badge ok">Ещё на сайте</span>':esc(timeOnly(g.lastSeen)));
    if(g.pages&&g.pages.length){
      var ph='<ul class="pages">';
      g.pages.slice(-8).reverse().forEach(function(p){ph+='<li><span>'+esc(p.p)+'</span><span>'+esc(timeOnly(p.t))+'</span></li>';});
      ph+='</ul>';
      h+=guestRow(15,'🌐 Какие страницы посещал',ph);
    }else{
      h+=guestRow(15,'🌐 Какие страницы посещал','—');
    }
    h+=guestRow(16,'📄 Сейчас на странице', g.online?'<span class="doton"></span>Сейчас находится в разделе <b>'+esc(g.lastPath||'/')+'</b>':esc(g.lastPath||'/'));
    var ipP2=ipPhrase(g.ipsCount||0);
    h+=guestRow(17,'🔁 Сколько раз заходил','<b>'+g.visits+' '+visitsWord(g.visits)+(ipP2?' ('+ipP2+')':'')+'</b><span class="note">Опознаётся по ID и отпечаткам устройства: смена IP, VPN или браузера счётчик не сбрасывает — это всё тот же гость. Новый визит засчитывается, если гость отсутствовал больше 30 минут.</span>');
    var net15=(g.net&&g.net!=='—')?esc(g.net):'— <span class="note">браузер не отдаёт (так бывает на iPhone)</span>';
    var tab15=g.tabActive?esc(g.tabActive):'—';
    var tabHtml=(g.tabActive==='Свернул сайт / ушёл')?'<span class="badge warn">'+esc(g.tabActive)+'</span>':esc(tab15);
    h+=guestRow(18,'📡 Сеть и экран',
      'Сеть: <b>'+net15+'</b>'+
      '<br>Вкладка: '+tabHtml+
      '<br>'+(g.touch?esc(g.touch):'—')+
      (g.orient?' · '+esc(g.orient):''));
    h+=guestRow(19,'🖥 Видеокарта', g.gpu?esc(g.gpu):'— <span class="note">браузер не отдаёт (Safari, iPhone)</span>');
    h+=guestRow(20,'🌐 Языки гостя', g.langs?esc(g.langs):'—');
    h+=guestRow(21,'🛡 Блокировщик рекламы', g.adblock?esc(g.adblock):'—');
    h+=guestRow(22,'🔔 Разрешения сайта', g.notifPerm?esc(g.notifPerm):'—');
    h+=guestRow(23,'🧭 Компас и наклон', (g.compass||g.tilt)?[g.compass,g.tilt].filter(Boolean).join(' · '):'— <span class="note">нет компаса (ПК, iPhone)</span>');
    var OP22=[[/mts|мтс/i,'МТС'],[/megafon|мегафон/i,'МегаФон'],[/beeline|билайн|vimpelcom/i,'Билайн'],[/tele2|теле2/i,'Теле2'],[/yota|skartel|скартел/i,'Yota'],[/rostelecom|ростелеком/i,'Ростелеком'],[/motiv|мотив/i,'Мотив'],[/tinkoff|тинькофф/i,'Тинькофф Мобайл'],[/sbermob|сбер/i,'СберМобайл']];
    var opStr22=(g.operator||'')+' '+(g.isp||'')+' '+(g.net||'');
    var op22=null;
    for(var i22=0;i22<OP22.length;i22++){if(OP22[i22][0].test(opStr22)){op22=OP22[i22][1];break;}}
    var lbl22={mobile:'мобильный интернет',fixed:'домашний интернет','mobile-tethering':'раздача с телефона'};
    var opHtml22;
    if(g.vpn){
      opHtml22='<span class="badge warn">VPN — оператор скрыт</span>'+(op22?'<br><b>'+esc(op22)+'</b>':'');
    }else if(op22){
      var t22=lbl22[g.netType||'']||'';
      opHtml22='<b>'+esc(op22)+'</b>'+(t22?' <span class="badge '+(g.netType==='mobile'?'ok':'off')+'">'+t22+'</span>':'')+(g.isp&&g.isp!==op22?'<br><span class="note">провайдер: '+esc(g.isp)+'</span>':'');
    }else if(g.isp){
      opHtml22=esc(g.isp)+' <span class="note">провайдер по IP</span>';
    }else{
      opHtml22='— <span class="note">оператор не определён</span>';
    }
    var logHtml22='';
    if(g.ipLog&&g.ipLog.length){
      logHtml22='<div>';
      g.ipLog.slice().reverse().forEach(function(r){
        var t22b=lbl22[r.netType]||'';
        var itog22=(r.netType==='vpn')?'VPN/прокси':(t22b||'—');
        var conf22=(r.confidence==='high')?'высокая':(r.confidence?'средняя':'—');
        logHtml22+='<div class="ipcard22">'
          +'<div class="iprow22"><span class="ipk22">Время:</span><span class="ipv22">'+esc(timeFmt22(r.t))+'</span></div>'
          +'<div class="iprow22"><span class="ipk22">IP:</span><span class="ipv22">'+esc(r.ip||'—')+'</span></div>'
          +'<div class="iprow22"><span class="ipk22">Оператор:</span><span class="ipv22">'+esc(r.operator||'—')+'</span></div>'
          +'<div class="iprow22"><span class="ipk22">Тип сети:</span><span class="ipv22">'+(t22b?esc(t22b):'—')+'</span></div>'
          +'<div class="iprow22"><span class="ipk22">Уверенность:</span><span class="ipv22">'+conf22+'</span></div>'
          +'<div class="iprow22"><span class="ipk22">Итог:</span><span class="ipv22">'+esc(itog22)+'</span></div>'
          +'</div>';
      });
      logHtml22+='</div>';
    }else{
      logHtml22='<div class="note">история подключений появится после первого пинга гостя</div>';
    }
    h+=guestRow(24,'📶 Оператор связи',opHtml22+logHtml22);
    h+='</div>';
  });
  rp.innerHTML=h;
  Array.prototype.forEach.call(rp.querySelectorAll('.gcard'),function(el){
    el.onclick=function(){selVid=el.getAttribute('data-vid');renderPanel();};
  });
  var b=document.getElementById('rpClose');
  if(b)b.onclick=closePanel;
}
function closePanel(){
  cityFilter=null;selVid=null;
  renderCities();drawMap();renderPanel();
}

/* ---------- ВКЛАДКИ ---------- */
Array.prototype.forEach.call(document.querySelectorAll('.tab'),function(el){
  el.onclick=function(){
    Array.prototype.forEach.call(document.querySelectorAll('.tab'),function(t){t.classList.remove('active');});
    el.classList.add('active');
    curTab=el.getAttribute('data-tab');
    document.getElementById('mainGuests').style.display=curTab==='guests'?'grid':'none';
    document.getElementById('notifyTab').style.display=curTab==='notify'?'block':'none';
    document.getElementById('vnotifyTab').style.display=curTab==='vnotify'?'block':'none';
    if(curTab==='notify')loadNotify();
    else if(curTab==='vnotify')loadVNotify();
    else if(map)setTimeout(function(){map.invalidateSize();},60);
  };
});

/* ---------- ПРЕДПРОСМОТР: ФОТО ---------- */
var CLR={info:'#2563eb',warn:'#d97706',danger:'#dc2626'};
function pvBgColor(){return curBgColor||CLR[curColor]||'#2563eb';}
function updatePreview(){
  var text=document.getElementById('ntext').value;
  var t=document.getElementById('pvText'),e=document.getElementById('pvEmpty');
  var box=document.getElementById('pvBox');
  var x=Number(document.getElementById('posX').value)||0;
  var y=Number(document.getElementById('posY').value)||0;
  document.getElementById('posXVal').textContent=x;
  document.getElementById('posYVal').textContent=y;
  t.textContent=text;
  t.style.transform='translate('+x+'px,'+y+'px)';
  e.style.display=text.trim()?'none':'block';
  var bi=document.getElementById('pvBgImg');
  var src=document.getElementById('bgImg').src;
  if(src){bi.src=src;bi.style.display='block';}
  else{bi.removeAttribute('src');bi.style.display='none';}
  box.style.background=src?'#0f172a':pvBgColor();
  document.getElementById('pvOverlay').style.display=document.getElementById('nfull').checked?'block':'none';
}
document.getElementById('ntext').addEventListener('input',updatePreview);
document.getElementById('posX').addEventListener('input',updatePreview);
document.getElementById('posY').addEventListener('input',updatePreview);
document.getElementById('nfull').addEventListener('change',updatePreview);
document.getElementById('pvReset').onclick=function(){
  document.getElementById('posX').value=0;
  document.getElementById('posY').value=0;
  updatePreview();
};

/* ---------- УВЕДОМЛЕНИЯ: ФОТО ---------- */
var curColor='info';
var curBgColor='';
Array.prototype.forEach.call(document.querySelectorAll('.cbtn'),function(el){
  el.onclick=function(){
    Array.prototype.forEach.call(document.querySelectorAll('.cbtn'),function(c){c.classList.remove('sel');});
    el.classList.add('sel');
    curColor=el.getAttribute('data-c');
    curBgColor='';
    updatePreview();
  };
});
document.getElementById('nbgColor').oninput=function(){
  curBgColor=this.value;
  Array.prototype.forEach.call(document.querySelectorAll('.cbtn'),function(c){c.classList.remove('sel');});
  updatePreview();
};

/* — Шаблоны — */
var TPL=[
  'Сайт временно не работает',
  'Ведутся технические работы',
  'Мы скоро вернёмся',
  'Идёт обновление сайта',
  'Приём заказов временно приостановлен',
  'Сайт на профилактике',
  'Технический перерыв — скоро откроемся',
  'Извините, возникли неполадки. Мы уже чиним!'
];
(function(){
  var row=document.getElementById('tplRow');
  TPL.forEach(function(t,i){
    var b=document.createElement('button');
    b.className='tpl-btn';
    b.textContent=(i+1)+'. '+t;
    b.onclick=function(){document.getElementById('ntext').value=t;updatePreview();};
    row.appendChild(b);
  });
})();

/* — Фон: картинка — */
function showBgPrev(src){
  var p=document.getElementById('bgPrev');
  if(src){document.getElementById('bgImg').src=src;p.style.display='block';}
  else{p.style.display='none';document.getElementById('bgImg').src='';}
  updatePreview();
}
document.getElementById('bgBtn').onclick=function(){document.getElementById('bgFile').click();};
document.getElementById('bgFile').onchange=function(){
  var f=this.files[0];
  if(!f)return;
  var st=document.getElementById('nStatus');
  st.textContent='Загружаем картинку…';
  var r=new FileReader();
  r.onload=function(){
    api('upload_bg',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:r.result})},function(j){
      if(j.ok){st.textContent='Картинка фона загружена.';}
      else st.textContent='Ошибка картинки: '+(j.error||'?');
    });
    showBgPrev(r.result);
  };
  r.readAsDataURL(f);
  this.value='';
};
document.getElementById('bgClear').onclick=function(){
  api('upload_bg_clear',{method:'POST'},function(j){
    if(j.ok){document.getElementById('nStatus').textContent='Картинка фона убрана.';}
  });
  showBgPrev(null);
};

/* — Музыка — */
document.getElementById('musBtn').onclick=function(){document.getElementById('musFile').click();};
document.getElementById('musFile').onchange=function(){
  var f=this.files[0];
  if(!f)return;
  var st=document.getElementById('nStatus');
  st.textContent='Загружаем музыку…';
  var r=new FileReader();
  r.onload=function(){
    api('upload_music',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:r.result,name:f.name})},function(j){
      if(j.ok){
        st.textContent='Музыка загружена.';
        document.getElementById('musInfo').textContent='Сейчас играет: '+f.name;
      }
      else st.textContent='Ошибка музыки: '+(j.error||'?');
    });
  };
  r.readAsDataURL(f);
  this.value='';
};
document.getElementById('musClear').onclick=function(){
  api('music_clear',{method:'POST'},function(j){
    if(j.ok){
      document.getElementById('musInfo').textContent='Музыка не загружена';
      document.getElementById('nStatus').textContent='Музыка убрана.';
    }
  });
};
function setVolLabel(v){document.getElementById('nvolVal').textContent=v+'%';}
document.getElementById('nvol').oninput=function(){setVolLabel(this.value);};
document.getElementById('nvol').onchange=function(){
  var v=Number(this.value)||0;
  api('music_set',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({volume:v})},function(j){
    if(j.ok)document.getElementById('nStatus').textContent='Громкость сохранена: '+v+'%.';
  });
};

function loadNotify(){
  api('notify_get',{},function(n){
    document.getElementById('ntext').value=n.text||'';
    document.getElementById('nfull').checked=!!n.full;
    if(n.color){
      curColor=n.color;
      Array.prototype.forEach.call(document.querySelectorAll('.cbtn'),function(c){
        c.classList.toggle('sel',c.getAttribute('data-c')===n.color);
      });
    }
    curBgColor=n.bgColor||'';
    if(curBgColor)document.getElementById('nbgColor').value=curBgColor;
    if(n.bgImage)showBgPrev(location.origin+n.bgImage);
    else showBgPrev(null);
    if(n.musicTitle)document.getElementById('musInfo').textContent='Сейчас играет: '+n.musicTitle;
    else document.getElementById('musInfo').textContent='Музыка не загружена';
    var vol=(typeof n.volume==='number')?n.volume:35;
    document.getElementById('nvol').value=vol;
    setVolLabel(vol);
    document.getElementById('posX').value=(typeof n.posX==='number')?n.posX:0;
    document.getElementById('posY').value=(typeof n.posY==='number')?n.posY:0;
    document.getElementById('nStatus').textContent=n.text?('Опубликовано: '+tsStr(n.ts)):'Уведомление сейчас не активно.';
    updatePreview();
  });
}
document.getElementById('nSet').onclick=function(){
  var text=document.getElementById('ntext').value.trim();
  var st=document.getElementById('nStatus');
  if(!text){st.textContent='Введите текст уведомления.';return;}
  st.textContent='Публикуем…';
  api('notify_set',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text:text,color:curColor,full:document.getElementById('nfull').checked,bgColor:curBgColor,volume:Number(document.getElementById('nvol').value)||0,
      posX:Number(document.getElementById('posX').value)||0,
      posY:Number(document.getElementById('posY').value)||0})},
    function(j){st.textContent=j.ok?'Опубликовано! Обновление на сайте — до 30 секунд.':'Ошибка: '+(j.error||'?');});
};
document.getElementById('nClear').onclick=function(){
  api('notify_clear',{method:'POST'},function(){
    document.getElementById('ntext').value='';
    document.getElementById('nStatus').textContent='Уведомление снято.';
    updatePreview();
  });
};


/* ---------- ВИДЕО УВЕДОМЛЕНИЕ ---------- */
var vColor='info';
var vBgColor='';
var CLR_V={info:'#2563eb',warn:'#d97706',danger:'#dc2626'};
function vPvBgColor(){return vBgColor||CLR_V[vColor]||'#2563eb';}
function updateVPreview(){
  var text=document.getElementById('vtext').value;
  var t=document.getElementById('vpvText'),e=document.getElementById('vpvEmpty');
  var box=document.getElementById('vpvBox');
  var x=Number(document.getElementById('vposX').value)||0;
  var y=Number(document.getElementById('vposY').value)||0;
  document.getElementById('vposXVal').textContent=x;
  document.getElementById('vposYVal').textContent=y;
  t.textContent=text;
  t.style.transform='translate('+x+'px,'+y+'px)';
  e.style.display=text.trim()?'none':'block';
  var vid=document.getElementById('vpvVideo');
  if(vid.getAttribute('src')){
    vid.style.display='block';
    if(vid.paused)vid.play().catch(function(){});
    box.style.background='#0f172a';
  }else{
    vid.style.display='none';
    box.style.background=vPvBgColor();
  }
}
document.getElementById('vtext').addEventListener('input',updateVPreview);
document.getElementById('vposX').addEventListener('input',updateVPreview);
document.getElementById('vposY').addEventListener('input',updateVPreview);
document.getElementById('vpvReset').onclick=function(){
  document.getElementById('vposX').value=0;
  document.getElementById('vposY').value=0;
  updateVPreview();
};
Array.prototype.forEach.call(document.querySelectorAll('.vcbtn'),function(el){
  el.onclick=function(){
    Array.prototype.forEach.call(document.querySelectorAll('.vcbtn'),function(c){c.classList.remove('sel');});
    el.classList.add('sel');
    vColor=el.getAttribute('data-vc');
    vBgColor='';
    updateVPreview();
  };
});
document.getElementById('vnbgColor').oninput=function(){
  vBgColor=this.value;
  Array.prototype.forEach.call(document.querySelectorAll('.vcbtn'),function(c){c.classList.remove('sel');});
  updateVPreview();
};
(function(){
  var row=document.getElementById('vtplRow');
  TPL.forEach(function(t,i){
    var b=document.createElement('button');
    b.className='tpl-btn';
    b.textContent=(i+1)+'. '+t;
    b.onclick=function(){document.getElementById('vtext').value=t;updateVPreview();};
    row.appendChild(b);
  });
})();
function setVidPrev(src){
  var vid=document.getElementById('vpvVideo');
  if(src){vid.src=src;vid.style.display='block';vid.play().catch(function(){});}
  else{vid.removeAttribute('src');vid.load();vid.style.display='none';}
  updateVPreview();
}
document.getElementById('vBtn').onclick=function(){document.getElementById('vFile').click();};
document.getElementById('vFile').onchange=function(){
  var f=this.files[0];
  if(!f)return;
  var st=document.getElementById('vStatus');
  st.textContent='Загружаем видео…';
  var r=new FileReader();
  r.onload=function(){
    api('upload_video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:r.result,name:f.name})},function(j){
      if(j.ok){
        st.textContent='Видео загружено.';
        document.getElementById('vInfo').textContent='Сейчас в фоне: '+f.name;
      }
      else st.textContent='Ошибка видео: '+(j.error||'?');
    });
    setVidPrev(URL.createObjectURL(f));
  };
  r.readAsDataURL(f);
  this.value='';
};
document.getElementById('vDel').onclick=function(){
  api('upload_video_clear',{method:'POST'},function(j){
    if(j.ok){
      document.getElementById('vInfo').textContent='Видео не загружено';
      document.getElementById('vStatus').textContent='Видео убрано.';
    }
  });
  setVidPrev(null);
};
function loadVNotify(){
  api('vnotify_get',{},function(n){
    document.getElementById('vtext').value=n.text||'';
    document.getElementById('vfull').checked=(n.full===undefined)?true:!!n.full;
    if(n.color){
      vColor=n.color;
      Array.prototype.forEach.call(document.querySelectorAll('.vcbtn'),function(c){
        c.classList.toggle('sel',c.getAttribute('data-vc')===n.color);
      });
    }
    vBgColor=n.bgColor||'';
    if(vBgColor)document.getElementById('vnbgColor').value=vBgColor;
    document.getElementById('vposX').value=(typeof n.posX==='number')?n.posX:0;
    document.getElementById('vposY').value=(typeof n.posY==='number')?n.posY:0;
    if(n.video){setVidPrev(location.origin+n.video);if(n.videoTitle)document.getElementById('vInfo').textContent='Сейчас в фоне: '+n.videoTitle;}
    else{setVidPrev(null);document.getElementById('vInfo').textContent='Видео не загружено';}
    document.getElementById('vStatus').textContent=n.text?('Опубликовано: '+tsStr(n.ts)):'Видео уведомление сейчас не активно.';
    updateVPreview();
  });
}
document.getElementById('vSet').onclick=function(){
  var text=document.getElementById('vtext').value.trim();
  var st=document.getElementById('vStatus');
  if(!text){st.textContent='Введите текст видео уведомления.';return;}
  st.textContent='Публикуем…';
  api('vnotify_set',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text:text,color:vColor,bgColor:vBgColor,
      full:document.getElementById('vfull').checked,
      posX:Number(document.getElementById('vposX').value)||0,
      posY:Number(document.getElementById('vposY').value)||0})},
    function(j){st.textContent=j.ok?'Опубликовано! Обновление на сайте — до 30 секунд.':'Ошибка: '+(j.error||'?');});
};
document.getElementById('vClearBtn').onclick=function(){
  api('vnotify_clear',{method:'POST'},function(){
    document.getElementById('vtext').value='';
    document.getElementById('vStatus').textContent='Видео уведомление снято.';
    updateVPreview();
  });
};

/* ---------- АВТООБНОВЛЕНИЕ И АВТОВХОД ---------- */
setInterval(refresh,10000);
if(pass){
  fetch(API+'data',{headers:{'x-admin-pass':pass}}).then(function(r){
    if(r.status===200){
      document.getElementById('login').style.display='none';
      document.getElementById('app').style.display='block';
      refresh();
    }
  }).catch(function(){});
}
</script>
</body>
</html>
