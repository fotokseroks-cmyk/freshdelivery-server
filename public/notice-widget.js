  /* ---------- Тёмный экран с картинкой ---------- */
  /* Картинка всегда показывается ЦЕЛИКОМ. Размытая копия на фоне
     добавляется ТОЛЬКО если картинка вертикальная, а экран
     горизонтальный. Горизонтальная картинка — без фона вовсе,
     только на цветной подложке. */
  function renderShield(n) {
    var b = document.createElement('div');
    b.setAttribute(FD_TAG, '1');
    b.id = 'fdSrvShield';
    b.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:22px;white-space:pre-wrap;overflow:hidden;background:' + (n.bgColor || '#0f172a');
    var src = (n.bgImage && n.bgImage.charAt(0) === '/') ? base + n.bgImage : n.bgImage;
    if (src) {
      var img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.style.cssText = 'position:relative;z-index:1;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block';
      img.onload = function () {
        try {
          var portrait = img.naturalHeight > img.naturalWidth;
          var screenWide = window.innerWidth > window.innerHeight;
          if (portrait && screenWide) {
            var blur = document.createElement('div');
            blur.style.cssText = 'position:absolute;inset:0;z-index:0;background:url("' + src + '") center/cover no-repeat;filter:blur(26px) brightness(.65);transform:scale(1.15)';
            b.appendChild(blur);
          }
        } catch (e) {}
      };
      b.appendChild(img);
    }
    var t = document.createElement('div');
    t.style.cssText = 'position:relative;z-index:2;max-width:90%;text-shadow:0 2px 8px rgba(0,0,0,.5)';
    t.textContent = n.text || '';
    t.style.transform = 'translate(' + (n.posX || 0) + 'px,' + (n.posY || 0) + 'px)';
    b.appendChild(t);
    document.body.appendChild(b);
  }
