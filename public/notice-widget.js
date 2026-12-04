      /* ---------- ВИДЕО-УВЕДОМЛЕНИЕ ---------- */
      if (n.video && n.videoUrl && n.videoText) {
        startMusicIfAny(n);
        try {
          var dismissedV = 0;
          try { dismissedV = parseInt(localStorage.getItem(VDISMISS_KEY) || '0', 10); } catch (e) {}
          if (dismissedV >= (n.videoPublishedAt || 0)) return;
          var isFull = !!n.videoFull;
          function addVideo() {
            var b = document.createElement('div');
            b.style.cssText = isFull
              ? 'position:fixed;inset:0;z-index:2147483647;background:#000;'
              : 'position:fixed;top:0;left:0;right:0;height:120px;z-index:2147483000;overflow:hidden;background:#000;';
            var v = document.createElement('video');
            v.src = base + n.videoUrl;
            v.autoplay = true; v.loop = true; v.playsInline = true;
            v.muted = true; /* старт без звука — иначе браузер заблокирует автозапуск */
            v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
            var t = document.createElement('div');
            t.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 40px;text-align:center;';
            var span = document.createElement('span');
            span.textContent = n.videoText;
            span.style.cssText = 'color:#fff;font-family:sans-serif;font-size:' + (isFull ? '26px' : '15px') + ';font-weight:600;max-width:90%;white-space:pre-wrap;text-shadow:0 2px 8px rgba(0,0,0,.65);';
            span.style.transform = 'translate(' + (n.videoPosX || 0) + 'px,' + (n.videoPosY || 0) + 'px)';
            t.appendChild(span);

            /* --- кнопка звука --- */
            var snd = document.createElement('button');
            snd.textContent = '🔇';
            snd.setAttribute('aria-label', 'Звук');
            snd.style.cssText = 'position:absolute;right:14px;bottom:14px;z-index:5;width:44px;height:44px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:20px;cursor:pointer;';
            function setSnd(on) {
              v.muted = !on;
              snd.textContent = on ? '🔊' : '🔇';
            }
            snd.onclick = function (e) {
              e.stopPropagation();
              setSnd(!v.muted);
            };

            /* --- звук включается сам после первого касания гостя --- */
            var unmute = function () {
              if (v.muted) setSnd(true);
              document.removeEventListener('click', unmute, true);
              document.removeEventListener('touchstart', unmute, true);
              document.removeEventListener('keydown', unmute, true);
            };
            document.addEventListener('click', unmute, true);
            document.addEventListener('touchstart', unmute, true);
            document.addEventListener('keydown', unmute, true);

            b.appendChild(snd);
            if (!isFull) {
              var x = document.createElement('button');
              x.textContent = '✕';
              x.setAttribute('aria-label', 'Закрыть');
              x.style.cssText = 'position:absolute;right:8px;top:8px;background:rgba(0,0,0,.4);border:0;color:#fff;font-size:14px;cursor:pointer;border-radius:50%;width:28px;height:28px;';
              x.onclick = function () {
                b.remove();
                document.body.style.paddingTop = '';
                try { localStorage.setItem(VDISMISS_KEY, String(n.videoPublishedAt || Date.now())); } catch (e) {}
              };
              b.appendChild(x);
            }
            b.appendChild(v);
            b.appendChild(t);
            document.body.appendChild(b);
            if (!isFull) document.body.style.paddingTop = '120px';
          }
          if (document.body) addVideo();
          else document.addEventListener('DOMContentLoaded', addVideo);
        } catch (e) {}
        return;
      }
