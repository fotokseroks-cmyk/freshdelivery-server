/* ==== notify.js — живые уведомления FreshDelivery ==== */
(function () {
  var API = 'https://freshdelivery-server.onrender.com/api/notify';
  var el = null, cur = null;
  var PAL = {
    info:   ['#eff6ff', '#1d4ed8', '#3b82f6'],
    warn:   ['#fef9c3', '#854d0e', '#facc15'],
    danger: ['#fee2e2', '#b91c1c', '#ef4444']
  };
  function removeBanner() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null; cur = null;
  }
  function render(cfg) {
    removeBanner();
    cur = { text: cfg.text, color: cfg.color, full: !!cfg.full };
    var c = PAL[cfg.color] || PAL.info;
    el = document.createElement('div');
    if (cfg.full) {
      el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.92);display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif';
      el.innerHTML = '<div style="text-align:center;color:#fff;padding:24px"><h2 style="margin:0 0 10px">' + cfg.text + '</h2><p style="color:#cbd5e1;font-size:14px">Загляните немного позже</p></div>';
    } else {
      el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;padding:12px 18px;font-family:Arial,sans-serif;font-size:15px;font-weight:600;text-align:center;background:' + c[0] + ';color:' + c[1] + ';border-bottom:2px solid ' + c[2];
      el.innerHTML = String(cfg.text).replace(/\n/g, '<br>');
    }
    document.body.appendChild(el);
  }
  function tick() {
    fetch(API, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg && cfg.enabled && cfg.text) {
          if (!cur || cur.text !== cfg.text || cur.color !== cfg.color || cur.full !== !!cfg.full) render(cfg);
        } else {
          removeBanner();
        }
      })
      .catch(function () {});
  }
  tick();
  setInterval(tick, 20000);
})();
