/* =====================================================================
   RadarFlash · Render progresivo del catálogo + prioridad de fotos
   Código real (web/assets/app.js). Depende de helpers del sitio: $, esc, htmlCard,
   htmlAd, montarAds, columnasGrid, safeUrl. En otro proyecto, mantené la idea:
   lote inicial chico → marcador observado → agregar con insertAdjacentHTML.
   Uso en renderGrid():  GR.lista = lista; GR.n = 0; GR.cada = 6; GR.lote = loteGrid(cols, movil);
                         grid.innerHTML = ''; agregarLote();
   ===================================================================== */

  var gridLayout = { movil: null, cols: 0 };
  /* ---------- Render progresivo del catálogo ---------- */
  var GR = { lista: [], n: 0, cada: 6, lote: 24 }, grObs = null, colsMemo = { w: 0, c: 3 };
  function colsCache() {   // columnas reales de la grilla, medidas una vez por ancho de ventana (medir obliga al navegador a acomodar todo)
    if (colsMemo.w !== window.innerWidth || !colsMemo.c) { colsMemo = { w: window.innerWidth, c: columnasGrid() }; }
    return colsMemo.c;
  }
  function loteGrid(cols, movil) { return movil ? 12 : Math.max(cols, 1) * 6; }   // celular: 12 · PC: 6 filas
  function agregarLote() {
    var g = $('grid'); if (!g) return;
    var desde = GR.n, hasta = Math.min(GR.lista.length, desde + GR.lote), h = '';
    cardPrio = desde === 0 ? (esMovil() ? 2 : 4) : 0;
    for (var i = desde; i < hasta; i++) {
      h += htmlCard(GR.lista[i], i);
      if ((i + 1) % GR.cada === 0 && i < GR.lista.length - 1) h += htmlAd('infeed', 'ad-slot-infeed');
    }
    cardPrio = 0;
    var viejo = $('gridMas'); if (viejo) viejo.remove();
    g.insertAdjacentHTML('beforeend', h);
    GR.n = hasta;
    montarAds(g);
    if (GR.n < GR.lista.length) {
      var resto = GR.lista.length - GR.n;
      g.insertAdjacentHTML('beforeend', '<div class="grid-mas" id="gridMas"><button type="button" class="btn" data-mas>Ver más productos (' + resto.toLocaleString('es-AR') + ')</button></div>');
      if ('IntersectionObserver' in window) {
        if (!grObs) grObs = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) agregarLote(); }, { rootMargin: '1400px 0px' });
        grObs.disconnect(); grObs.observe($('gridMas'));
      }
    } else if (grObs) grObs.disconnect();
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-mas]')) agregarLote(); });
  var hcAncho = 0;

  var cardPrio = 0;   // cuántas tarjetas más llevan foto prioritaria (solo las primeras de arriba de la pantalla)
  function imgTag(src, alt, prioridad) {
    var u = safeUrl(src);
    return u ? '<img src="' + esc(u) + '" alt="' + esc(alt) + '"' + (prioridad ? ' loading="eager" fetchpriority="high"' : ' loading="lazy" fetchpriority="low"') + ' decoding="async" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'noimg\',textContent:\'Sin foto\'}))">' : '<span class="noimg">Sin foto</span>';
  }
