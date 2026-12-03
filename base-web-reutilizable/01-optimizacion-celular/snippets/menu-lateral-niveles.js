/* =====================================================================
   RadarFlash · Menú lateral por niveles (3 rayas)
   Código real del proyecto (web/assets/app.js). Depende de helpers del sitio:
   $ (getElementById), esc (escapar HTML), S (estado de filtros), DATA (catálogo),
   limpiarFacetas(), irListado(), filtrar(), esMovil(), verFoto(), etc.
   Para otro proyecto: copiá la estructura y reemplazá esos helpers por los tuyos.
   ===================================================================== */

  /* ---------- Menú lateral (3 rayas) en celular: navegación por niveles ---------- */
  var SM_TIPOS = {
    calzado: [['cal:urbanas', 'Zapatillas urbanas'], ['cal:running', 'Running'], ['cal:training', 'Training'], ['cal:botines', 'Botines'], ['cal:ojotas', 'Ojotas y sandalias']],
    indumentaria: [['ind:remeras', 'Remeras'], ['ind:chombas', 'Chombas'], ['ind:buzos', 'Buzos'], ['ind:camperas', 'Camperas'], ['ind:pantalones', 'Pantalones'], ['ind:shorts', 'Shorts'], ['ind:calzas', 'Calzas'], ['ind:conjuntos', 'Conjuntos']],
    accesorios: [['acc:mochilas', 'Mochilas y bolsos'], ['acc:gorras', 'Gorras'], ['acc:medias', 'Medias'], ['acc:otros', 'Otros accesorios']]
  };
  var SM_RUBROS = [['calzado', 'Calzado'], ['indumentaria', 'Indumentaria'], ['accesorios', 'Accesorios']];
  var smPila = [];
  function smCuenta(f) {
    return DATA.productos.filter(function (p) {
      return (!f.gen || p.genero === f.gen) && (!f.rubro || p.rubro === f.rubro) && (!f.tag || (p._t && p._t[f.tag])) &&
        (!f.cp || p._cp === f.cp) && (!f.marca || p.marca === f.marca) && (!f.tienda || p.ofertas.some(function (o) { return o.tienda === f.tienda; }));
    }).length;
  }
  function smItem(txt, f, cls) {
    var n = smCuenta(f); if (!n) return '';
    return '<li><button type="button" class="sm-link' + (cls || '') + '" data-sm="' + esc(JSON.stringify(f)) + '">' + esc(txt) + ' <small>' + n + '</small></button></li>';
  }
  function smIr(txt, panel, n) {
    return '<li><button type="button" class="sm-link sm-go" data-smp="' + esc(panel) + '"><span>' + esc(txt) + '</span><span class="sm-r">' + (n != null ? '<small>' + n + '</small>' : '') + '<i aria-hidden="true">›</i></span></button></li>';
  }
  function smAcordeon(txt, items, abierto) {
    var li = items.join(''); if (!li) return '';
    return '<details class="sm-acc"' + (abierto ? ' open' : '') + '><summary>' + esc(txt) + '<i aria-hidden="true">⌄</i></summary><ul>' + li + '</ul></details>';
  }
  function smTipos(rubro, base, pref) {
    return SM_TIPOS[rubro].map(function (t) { var f = Object.assign({}, base, { rubro: rubro, tag: t[0], t: (pref ? pref + ' · ' : '') + t[1] }); return smItem(t[1], f); });
  }
  function smPanelHtml(id) {
    if (id === 'raiz') {
      var mc = {}; DATA.productos.forEach(function (p) { mc[p.marca] = (mc[p.marca] || 0) + 1; });
      return '<div class="sm-dest">' +
          '<button type="button" class="sm-chip sm-sale" data-q="sale">Sale</button>' +
          '<button type="button" class="sm-chip" data-q="nuevo">Lanzamientos y nuevos</button>' +
          ['Jordan', 'Adidas', 'Nike'].filter(function (m) { return mc[m]; }).map(function (m) { return '<button type="button" class="sm-chip" data-hmarca="' + m + '">' + m + '</button>'; }).join('') +
        '</div><ul class="sm-main">' +
          ['Hombre', 'Mujer', 'Niños'].map(function (g) { return smIr(g, 'g:' + g, smCuenta({ gen: g })); }).join('') +
          SM_RUBROS.map(function (r) { return smIr(r[1], 'r:' + r[0], smCuenta({ rubro: r[0] })); }).join('') +
          smIr('Deportes y Estilo', 'dep') + smIr('Marcas', 'marcas') + smIr('Tiendas', 'tiendas') +
        '</ul><ul class="sm-util">' +
          '<li><button type="button" class="sm-link" data-open-cal>💳 Promos por día</button></li>' +
          '<li><button type="button" class="sm-link" data-sm-click="btnMisAlertas">🔔 Mis alertas</button></li>' +
          '<li><button type="button" class="sm-link" data-sm-click="btnFavs">♡ Favoritos</button></li>' +
          '<li><a class="sm-link" href="#como-funciona" data-legal="como">¿Cómo funciona?</a></li>' +
          '<li><a class="sm-link" href="#faq" data-faq>Preguntas frecuentes</a></li>' +
          '<li><a class="sm-link" href="#privacidad" data-legal="privacidad">Privacidad</a></li>' +
        '</ul>';
    }
    var tit = '', cuerpo = '';
    if (id.indexOf('g:') === 0) {
      var g = id.slice(2); tit = g;
      cuerpo = '<ul>' + smItem('Ver todo ' + g, { gen: g, t: g }, ' sm-all') + '</ul>' +
        SM_RUBROS.map(function (r, i) { return smAcordeon(r[1], [smItem('Todo ' + r[1].toLowerCase(), { gen: g, rubro: r[0], t: g + ' · ' + r[1] })].concat(smTipos(r[0], { gen: g }, g + ' · ' + r[1])), i === 0); }).join('');
    } else if (id.indexOf('r:') === 0) {
      var r = id.slice(2), nr = (SM_RUBROS.filter(function (x) { return x[0] === r; })[0] || [r, r])[1]; tit = nr;
      cuerpo = '<ul>' + smItem('Ver todo ' + nr, { rubro: r, t: nr }, ' sm-all') + smTipos(r, {}, nr).join('') + '</ul>' +
        smAcordeon('Por género', ['Hombre', 'Mujer', 'Niños', 'Unisex'].map(function (g) { return smItem(g, { gen: g, rubro: r, t: g + ' · ' + nr }); }));
    } else if (id === 'dep') {
      tit = 'Deportes y Estilo';
      var cps = ((window.RadarClasif && window.RadarClasif.CAT_PRINCIPALES) || ['Running', 'Training', 'Futbol', 'Moda']).concat(['Otros deportes']);
      cuerpo = '<ul>' + cps.map(function (k) { return smItem(k, { cp: k, t: k }); }).join('') + '</ul>' +
        cps.slice(0, 4).map(function (k) { return smAcordeon(k + ' por tipo', SM_RUBROS.map(function (r) { return smItem(r[1], { cp: k, rubro: r[0], t: k + ' · ' + r[1] }); })); }).join('');
    } else if (id === 'marcas') {
      tit = 'Marcas';
      var c = {}; DATA.productos.forEach(function (p) { if (p.marca && p.marca !== 'Otras') c[p.marca] = (c[p.marca] || 0) + 1; });
      var dep = Object.keys(c).filter(function (m) { return HOME_MARCAS.indexOf(m) !== -1; }).sort(function (x, y) { return c[y] - c[x]; });
      var otras = Object.keys(c).filter(function (m) { return HOME_MARCAS.indexOf(m) === -1; }).sort(function (x, y) { return x.localeCompare(y); });
      cuerpo = smAcordeon('Deportivas', dep.map(function (m) { return smItem(m, { marca: m, t: m }); }), true) +
        smAcordeon('Moda, surf y otras', otras.map(function (m) { return smItem(m, { marca: m, t: m }); }));
    } else if (id === 'tiendas') {
      tit = 'Tiendas';
      var ts = Object.keys(DATA.tiendas).map(function (t) { return [t, smCuenta({ tienda: t })]; }).filter(function (x) { return x[1]; });
      var dest = ts.filter(function (x) { return HOME_TIENDAS_DEST.indexOf(x[0]) !== -1; }).sort(function (x, y) { return y[1] - x[1]; });
      var resto = ts.filter(function (x) { return HOME_TIENDAS_DEST.indexOf(x[0]) === -1; }).sort(function (x, y) { return DATA.tiendas[x[0]].nombre.localeCompare(DATA.tiendas[y[0]].nombre); });
      function ti(x) { return smItem(DATA.tiendas[x[0]].nombre, { tienda: x[0], t: DATA.tiendas[x[0]].nombre }); }
      cuerpo = smAcordeon('Tiendas deportivas', dest.map(ti), true) + smAcordeon('Más tiendas', resto.map(ti));
    }
    return '<button type="button" class="sm-back-btn" data-smback><i aria-hidden="true">‹</i> ' + esc(tit) + '</button><div class="sm-sub">' + cuerpo + '</div>';
  }
  function smMostrar(id, dir) {
    var b = $('smBody'); if (!b) return;
    b.innerHTML = '<div class="sm-panel' + (dir ? ' entra-' + dir : '') + '">' + smPanelHtml(id) + '</div>';
    b.scrollTop = 0;
  }
  function htmlMenuLateral() { smPila = ['raiz']; return '<div class="sm-panel">' + smPanelHtml('raiz') + '</div>'; }
  function abrirMenuLateral() {
    var m = $('sideMenu'); if (!m) return;
    $('smBody').innerHTML = htmlMenuLateral();
    m.hidden = false; $('smBack').hidden = false;
    requestAnimationFrame(function () { m.classList.add('open'); $('smBack').classList.add('open'); });
    document.body.classList.add('menu-open'); $('btnMenu').setAttribute('aria-expanded', 'true');
    $('smClose').focus();
  }
  function cerrarMenuLateral() {
    var m = $('sideMenu'); if (!m || m.hidden) return;
    m.classList.remove('open'); $('smBack').classList.remove('open');
    document.body.classList.remove('menu-open'); $('btnMenu').setAttribute('aria-expanded', 'false');
    setTimeout(function () { m.hidden = true; $('smBack').hidden = true; }, 220);
  }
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
  function eventosMenuLateral() {
    if (!$('btnMenu')) return;
    $('btnMenu').addEventListener('click', abrirMenuLateral);
    $('smClose').addEventListener('click', cerrarMenuLateral);
    $('smBack').addEventListener('click', cerrarMenuLateral);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarMenuLateral(); });
    $('sideMenu').addEventListener('click', function (e) {
      if (e.target.closest('summary')) return;   // abrir/cerrar acordeón
      var b = e.target.closest('button, a'); if (!b || b.id === 'smClose') return;
      if (b.hasAttribute('data-smp')) { smPila.push(b.getAttribute('data-smp')); smMostrar(smPila[smPila.length - 1], 'der'); return; }
      if (b.hasAttribute('data-smback')) { if (smPila.length > 1) smPila.pop(); smMostrar(smPila[smPila.length - 1], 'izq'); return; }
      var x = b.getAttribute('data-sm'), c = b.getAttribute('data-sm-click');
      if (x) {
        var f = JSON.parse(x);
        limpiarFacetas(); S.q = ''; $('q').value = ''; S.cat = ''; S.rubro = f.rubro || ''; S.marca = f.marca || ''; S.gen = f.gen || ''; sincGen(); syncToolbar();
        if (f.cp) S.fx.cp[f.cp] = 1;
        if (f.tienda) S.fx.tienda[f.tienda] = 1;
        irListado({ extra: f.tag ? { tag: f.tag } : null, titulo: f.t || 'Productos' });
      } else if (c && $(c)) { $(c).click(); }
      cerrarMenuLateral();   // Sale, lanzamientos, marcas destacadas, promos y páginas los resuelve el manejador general
    });
    // alto del header fijo → la barra Ordenar / FILTROS se pega justo debajo
    var hdr = document.querySelector('header.top');
    function medir() { document.documentElement.style.setProperty('--hdr-h', (hdr ? hdr.offsetHeight : 0) + 'px'); }
    medir(); window.addEventListener('resize', medir);
    if (window.ResizeObserver && hdr) new ResizeObserver(medir).observe(hdr);
    var ult = 0;
    window.addEventListener('scroll', function () {
      var y = window.scrollY; document.body.classList.toggle('scrolled', y > 60);
      ult = y;
    }, { passive: true });
  }
