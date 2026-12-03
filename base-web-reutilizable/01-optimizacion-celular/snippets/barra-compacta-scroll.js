/* =====================================================================
   RadarFlash · Barra compacta fija al deslizar + Orden/FILTROS del inicio
   Código real del proyecto (web/assets/app.js). Depende de helpers del sitio:
   $ (getElementById), esc (escapar HTML), S (estado de filtros), DATA (catálogo),
   limpiarFacetas(), irListado(), filtrar(), esMovil(), verFoto(), etc.
   Para otro proyecto: copiá la estructura y reemplazá esos helpers por los tuyos.
   ===================================================================== */

  /* ---------- Celular: barra compacta fija al deslizar + Orden/FILTROS del inicio ---------- */
  function eventosBarrasMoviles() {
    var mb = $('mbar'), hdr = document.querySelector('header.top');
    if (mb) {
      mb.addEventListener('click', function (e) {
        var b = e.target.closest('[data-mbar]'); if (!b) return;
        var k = b.getAttribute('data-mbar');
        if (k === 'menu') abrirMenuLateral();
        if (k === 'favs') $('btnFavs').click();
        if (k === 'buscar') { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(function () { $('q').focus(); }, 350); }
      });
      var on = false, pend = false;
      var revisar = function () {
        pend = false;
        var lim = hdr ? hdr.offsetTop + hdr.offsetHeight : 120;
        var ahora = window.innerWidth <= 600 && window.scrollY > lim;
        if (ahora === on) return;
        on = ahora; document.body.classList.toggle('mbar-on', on); mb.setAttribute('aria-hidden', String(!on));
        [].forEach.call(mb.querySelectorAll('[tabindex]'), function (x) { x.tabIndex = on ? 0 : -1; });
      };
      window.addEventListener('scroll', function () { if (!pend) { pend = true; requestAnimationFrame(revisar); } }, { passive: true });
      window.addEventListener('resize', revisar);
      revisar();
    }
    var hs = $('hcSort');
    if (hs) hs.addEventListener('change', function () { S.sort = hs.value; if ($('sort')) $('sort').value = hs.value; guardarLocal(); renderHomeGrid(); });
    var hf = $('hcFiltros');
    if (hf) hf.addEventListener('click', function () {
      var hc = hcActual();
      irListado({ extra: Object.assign({ homeSport: true }, hc.f), titulo: hc.id === 'todo' ? 'Ofertas urbano deportivas' : hc.t });
      setTimeout(abrirDrawer, 60);
    });
  }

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
