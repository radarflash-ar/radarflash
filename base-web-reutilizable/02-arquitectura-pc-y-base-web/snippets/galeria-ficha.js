/* =====================================================================
   RadarFlash · Galería de la ficha: verFoto, galImg, rfFotoFalla (respaldo), hover y deslizar
   Código real copiado de web/assets/app.js. Depende de helpers del sitio ($, esc, norm,
   DATA, S, ofertasVisibles, mejorOferta, maxOff…): adaptalos en otro proyecto.
   ===================================================================== */

  // Galería de la ficha: cambia la foto principal sin redibujar toda la ficha
  function verFoto(btn) {
    var gal = btn.closest('.ficha-gal'); if (!gal) return;
    var i = +btn.getAttribute('data-img'), img = btn.querySelector('img'), main = gal.querySelector('.main');
    if (!img || !main) return;
    F.img = i;
    main.innerHTML = galImg(img.getAttribute('src'), (gal.getAttribute('data-nombre') || '') + ' · foto ' + (i + 1), 'main');
    gal.querySelectorAll('[data-img]').forEach(function (b) { b.setAttribute('aria-current', b === btn ? 'true' : 'false'); });
  }
  // Fotos de la galería con respaldo: si una no carga, se saca su miniatura y la principal pasa a la siguiente
  function galImg(src, alt, tipo) {
    var u = safeUrl(src);
    if (!u) return tipo === 'main' ? '<span class="noimg">Sin foto</span>' : '';
    return '<img src="' + esc(u) + '" alt="' + esc(alt) + '"' + (tipo === 'main' ? ' fetchpriority="high"' : ' loading="lazy"') +
      ' decoding="async" referrerpolicy="no-referrer" onerror="window.rfFotoFalla&&window.rfFotoFalla(this,\'' + tipo + '\')">';
  }
  window.rfFotoFalla = function (img, tipo) {
    var gal = img.closest('.ficha-gal');
    if (tipo === 'th') {
      var b = img.closest('[data-img]'), activa = b && b.getAttribute('aria-current') === 'true';
      if (b) b.remove();
      if (gal) {
        var resto = gal.querySelectorAll('.thumbs [data-img]');
        if (resto.length < 2) { var t = gal.querySelector('.thumbs'); if (t) t.remove(); gal.classList.remove('con-thumbs'); }
        if (activa && resto.length) verFoto(resto[0]);
      }
      return;
    }
    // falló la principal: probamos la próxima miniatura que no sea esta misma foto
    var malo = img.getAttribute('src'), sig = null;
    if (gal) gal.querySelectorAll('.thumbs [data-img]').forEach(function (b) {
      var i2 = b.querySelector('img');
      if (!sig && i2 && i2.getAttribute('src') !== malo && !(i2.complete && i2.naturalWidth === 0)) sig = b;
      if (i2 && i2.getAttribute('src') === malo) b.remove();
    });
    if (sig) verFoto(sig);
    else img.replaceWith(Object.assign(document.createElement('span'), { className: 'noimg', textContent: 'Sin foto' }));
  };
  // Celular: deslizar la foto principal para pasar a la siguiente/anterior
  (function () {
    var x0 = null, y0 = null;
    document.addEventListener('touchstart', function (e) {
      var m = e.target.closest && e.target.closest('.ficha-gal .main'); if (!m || e.touches.length !== 1) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      var gal = e.target.closest('.ficha-gal'); if (!gal) return;
      var bs = [].slice.call(gal.querySelectorAll('.thumbs [data-img]')); if (bs.length < 2) return;
      var i = bs.findIndex(function (b) { return b.getAttribute('aria-current') === 'true'; });
      var sig = bs[(Math.max(0, i) + (dx < 0 ? 1 : bs.length - 1)) % bs.length];
      verFoto(sig); sig.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }, { passive: true });
  })();
  document.addEventListener('mouseover', function (e) {
    if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;
    var b = e.target.closest && e.target.closest('.ficha-gal .thumbs [data-img]');
    if (b && b.getAttribute('aria-current') !== 'true') verFoto(b);
  });
