/* =============================================================
   RadarFlash · vitrina + comparador (JS sin dependencias;
   Chart.js se carga solo al abrir un producto).
   Lee: ofertas_web.json, promos_bancos.json, historial_precios.json
   ============================================================= */
(function () {
  'use strict';

  /* ---------- 1. CONFIGURACIÓN ---------- */
  var CONFIG = {
    DATA_URL: 'ofertas_web.json',
    PROMOS_URL: 'promos_bancos.json',
    HIST_URL: 'historial_precios.json',
    FEATURED_URL: 'featured.json',   // inicio rápido: ~48 productos; el catálogo completo llega atrás
    CHART_JS: 'https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js',
    STORAGE_KEY: 'radarflash_v3',
    HERO_SLIDES: 8,
    HERO_SEGUNDOS: 6,
    AD_FILAS_INFEED: 4,       // escritorio: banner horizontal cada 4 filas de productos
    AD_MOVIL_CADA: 6,         // móvil (< 992px): bloque adaptable cada 6 productos
    AD_FILAS_2DO_LATERAL: 16, // con más de 16 filas se agrega un 2º espacio lateral
    BP_MOVIL: 992,
    ATIPICO_BAJO: 0.35,       // un precio < 35% de la mediana de su tienda se marca atípico
    ATIPICO_ALTO: 3,          // un precio > 3 veces la mediana se marca atípico
    ADS: { client: '', slots: { top: '', bottom: '', side: '', side2: '', infeed: '', producto: '' } },
    /* AVISOS POR EMAIL / WHATSAPP: un sitio estático no puede enviar mensajes solo.
       Poné acá la URL de tu servicio (Google Apps Script, Formspree, Make, tu backend…) que reciba un POST con JSON.
       Vacío = las alertas se guardan solo en el navegador del usuario. */
    ALERTAS_URL: '',
    TELEFONO_OBLIGATORIO: false,
    TASA_MENSUAL: 2.5,        // inflación mensual estimada (%) para "¿cuánto valen hoy las cuotas?"
    GA4_ID: '',               // ej. 'G-XXXXXXXXXX' (Google Analytics 4). Vacío = sin medición
    TRACK_URL: '',            // opcional: endpoint propio para registrar clics salientes (sendBeacon)
    BANCOS_LISTA: ['Galicia', 'Santander', 'BBVA', 'Macro', 'Banco Nación', 'Banco Provincia', 'Banco Ciudad', 'ICBC', 'Patagonia', 'Supervielle', 'Credicoop', 'Hipotecario', 'Comafi', 'Banco Santa Fe', 'Banco Entre Ríos', 'Bancor', 'Naranja X', 'Mercado Pago', 'MODO', 'Ualá', 'Personal Pay', 'Brubank', 'American Express']
  };
  var DIAS = [
    { id: 'lunes', n: 'Lunes', c: 'Lun' }, { id: 'martes', n: 'Martes', c: 'Mar' }, { id: 'miercoles', n: 'Miércoles', c: 'Mié' },
    { id: 'jueves', n: 'Jueves', c: 'Jue' }, { id: 'viernes', n: 'Viernes', c: 'Vie' }, { id: 'sabado', n: 'Sábado', c: 'Sáb' },
    { id: 'domingo', n: 'Domingo', c: 'Dom' }
  ];
  var GENEROS = ['Hombre', 'Mujer', 'Unisex', 'Niños'];
  var RUBROS = [
    { id: 'calzado', n: 'Zapatillas y calzado' }, { id: 'indumentaria', n: 'Indumentaria' }, { id: 'accesorios', n: 'Accesorios' }
  ];

  /* ---------- 2. ESTADO ---------- */
  var DATA = { productos: [], tiendas: {} }, PROMOS = { entidades: [], promos: [], financiacion: [] }, HIST = { series: {} };
  var BY_ID = {};
  var store = cargarLocal();
  store.favs = store.favs || {}; store.alertas = store.alertas || {}; store.avisos = store.avisos || []; store.medios = store.medios || [];
  var hoy = diaHoyAR();
  var HOY_ISO = isoHoy();
  var S = {
    vista: 'home', titulo: 'Productos', q: '', cat: '', rubro: '', marca: '', talle: '', gen: '', tiendas: {}, multi: false, sale: false, extra: null,
    sort: 'relevantes', /* al cargar la página siempre arranca en "Más relevantes" */ entidad: store.entidad != null ? store.entidad : '*', dia: hoy, soloFavs: false, linea: '', filtrosVisibles: true,
    tienda: '', offMin: 0, soloMin: false, conPromo: false, otroDia: false, pmin: 0, pmax: 0, hc: 'todo', colores: {}, fx: { cp: {}, cat: {}, gen: {}, marca: {}, talle: {}, desc: {}, tienda: {} }, fxExcl: ''
  };

  /* ---------- 3. UTILIDADES ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  var fmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
  function $$(n) { return fmt.format(Math.round(n || 0)); }
  function pct(a) { return (a > 0 ? '+' : '') + a.toFixed(1).replace('.', ',') + '%'; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /* ---------- Buscador: palabras sueltas, en cualquier orden, sin tildes ni mayúsculas ---------- */
  var ALIAS_MARCA = { 'New Balance': 'nb newbalance', 'Under Armour': 'ua underarmour', 'Le Coq Sportif': 'lecoq le coq',
    'Mitchell & Ness': 'mitchell ness', 'On Running': 'on cloud', 'DC Shoes': 'dc', 'Rip Curl': 'ripcurl', 'John Foos': 'johnfoos' };
  var SINONIMOS_CAT = { 'Botines': 'botin botines futbol calzado', 'Zapatillas': 'zapatilla zapatillas calzado sneakers', 'Ojotas': 'ojota ojotas chinelas sandalias calzado',
    'Remeras': 'remera remeras camiseta camisetas', 'Buzos': 'buzo buzos hoodie canguro', 'Camperas': 'campera camperas', 'Shorts': 'short shorts',
    'Pantalones': 'pantalon pantalones jogger', 'Calzas': 'calza calzas leggings', 'Musculosas': 'musculosa musculosas' };
  function textoBusqueda(s) { return norm(s).replace(/[^a-z0-9ñ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function palabrasBusqueda(q) { return textoBusqueda(q).split(' ').filter(Boolean); }
  // "botines" también encuentra "botín", "zapatillas" encuentra "zapatilla", etc.
  function coincidePalabra(texto, w) {
    if (texto.indexOf(w) > -1) return true;
    var raiz = w.length > 4 ? w.replace(/(es|s)$/, '') : w;
    return raiz !== w && texto.indexOf(raiz) > -1;
  }
  function diaHoyAR() {
    try { return norm(new Intl.DateTimeFormat('es-AR', { weekday: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())); }
    catch (e) { return DIAS[(new Date().getDay() + 6) % 7].id; }
  }
  function isoHoy() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function isoMenos(dias) { var d = new Date(HOY_ISO + 'T12:00:00'); d.setDate(d.getDate() - dias); return d.toISOString().slice(0, 10); }
  function fechaCorta(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + (m[1] !== HOY_ISO.slice(0, 4) ? '/' + m[1].slice(2) : '') : iso; }
  function fechaLinda(s) { var m = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] : '') : (s || ''); }
  function diaNombre(id) { var d = DIAS.filter(function (x) { return x.id === id; })[0]; return d ? d.n : id; }
  function cargarLocal() { try { return JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)) || {}; } catch (e) { return {}; } }
  function guardarLocal() { store.entidad = S.entidad; store.sort = S.sort; store.medios = store.medios || []; try { localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(store)); } catch (e) { /* privado */ } }
  function ordenTalle(a, b) {
    var L = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL'], ia = L.indexOf(a), ib = L.indexOf(b);
    if (ia > -1 && ib > -1) return ia - ib;
    var na = parseFloat(String(a).replace(',', '.').replace(/[^\d.]/g, '')), nb = parseFloat(String(b).replace(',', '.').replace(/[^\d.]/g, ''));   // "34,5" = 34.5
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return isNaN(na) ? 1 : -1;
  }
  function tiendaNombre(o) { return o.tienda_nombre || (DATA.tiendas[o.tienda] || {}).nombre || o.tienda; }
  // Link saliente: url_afiliado si existe, si no la URL oficial del producto
  function urlIr(o) { return safeUrl(o.url_afiliado) || safeUrl(o.url_salida) || safeUrl(o.url); }
  function btnIr(o, clase, texto) {
    var u = urlIr(o);
    return u ? '<a class="btn ' + (clase || 'btn-go') + '" href="' + esc(u) + '" target="_blank" rel="sponsored nofollow noopener" data-out="' + esc(o.tienda) + '">' + (texto || 'Ir a la tienda') + ' ↗</a>' : '';
  }
  function claveUrl(u) {
    try { var x = new URL(u); return x.origin + x.pathname + (/puma\.com$/.test(x.hostname) && x.searchParams.get('color') ? '?color=' + x.searchParams.get('color') : ''); }
    catch (e) { return u; }
  }

  /* Línea o modelo para los chips rápidos (ej. "Campus", "Air Force", "Suede") */
  var NO_LINEA = /^(zapatillas?|remeras?|camisetas?|botines|botas|ojotas|zuecos|sandalias|buzos?|camperas?|pantal[oó]n(es)?|shorts?|calzas?|conjuntos?|gorras?|mochilas?|medias|de|del|para|con|la|el|f[uú]tbol|running|moda|sportswear|originals|performance|hombre|mujer|unisex|ni[ñn][oa]s?|juveniles?|kids|infantil|entrenamiento|estampada|x|y)$/i;
  var DOS_PALABRAS = /^(air|jordan|court|road|future|ultra|king|zoom|bad|manchester|ac|club)$/i;
  function lineaDe(p) {
    var marcas = norm(p.marca).split(/\s+/).concat(['nike', 'adidas', 'puma']).filter(function (x) { return x !== 'jordan'; });
    var w = String(p.nombre || '').replace(/[™®'’]/g, '').split(/\s+/).filter(function (x) { return x && !NO_LINEA.test(x) && marcas.indexOf(norm(x)) === -1 && !/^\d+(\.\d+)?$/.test(x); });
    if (!w.length) return '';
    var l = DOS_PALABRAS.test(w[0]) && w[1] ? w[0] + ' ' + w[1] : w[0];
    return l.charAt(0).toUpperCase() + l.slice(1).toLowerCase().replace(/\b(\w)/g, function (m, c, i) { return i ? c.toUpperCase() : c; });
  }
  // Variante / código de color que publica cada tienda en la URL del producto
  function varianteDe(o) {
    var u = o.url || '';
    var m = u.match(/-([a-z]{2}\d{4}-\d{3})\/p/i) || u.match(/-([a-z0-9]{5,}-?[a-z0-9]*)\/p/i);
    if (/nike\.com/.test(u) && m) return m[1].toUpperCase();
    if (/puma\.com/.test(u)) { var pm = u.match(/\/(\d{6})\.html(?:\?color=(\w+))?/); if (pm) return pm[1] + (pm[2] ? '-' + pm[2] : ''); }
    if (/moov\.com/.test(u)) { var mm = u.match(/\/([A-Z0-9-]{5,})\.html/); if (mm) return mm[1]; }
    if (/cero26|dashdeportes/.test(u)) { var cm = u.match(/-([a-z0-9]{5,})\/p/i); if (cm) return cm[1].toUpperCase(); }
    if (/digitalsport/.test(u)) { var dm = u.match(/-(\d{5,})\/?$/); if (dm) return dm[1]; }
    return '';
  }

  /* ---------- 4. PROMOS BANCARIAS ---------- */
  function vigente(p) { return !p.vigencia_hasta || p.vigencia_hasta >= HOY_ISO; }
  function deTienda(p, t) { var x = p.tiendas || ['*']; return x.indexOf('*') > -1 || x.indexOf(t) > -1; }
  function entidad(id) { return (PROMOS.entidades || []).filter(function (x) { return x.id === id; })[0]; }
  function entNombre(id) { var e = entidad(id); return e ? e.nombre : id; }
  function entidadesReales() { return (PROMOS.entidades || []).filter(function (e) { return e.id !== '*'; }); }
  // "Todas las tarjetas" = los medios que el usuario marcó en "¿Con qué pagás?" (o todos si no marcó ninguno)
  function entidadesParaTodas() { var m = store.medios || []; var l = entidadesReales(); return m.length ? l.filter(function (e) { return m.indexOf(e.id) > -1; }) : l; }
  function esBancaria(id) { var e = entidad(id); return !!e && (e.tipo === 'banco' || e.tipo === 'tarjeta'); }
  // compatibilidad con nombres viejos de campos
  function pPct(p) { return p.pct_reintegro != null ? p.pct_reintegro : (p.porcentaje || 0); }
  function pTope(p) { return p.tope_reintegro_ars !== undefined ? p.tope_reintegro_ars : (p.tope != null ? p.tope : null); }
  function pCuotas(p) { return p.cuotas_sin_interes != null ? p.cuotas_sin_interes : (p.cuotas || 0); }
  function pTexto(p) { return p.aclaracion || p.condiciones || ''; }
  function promosBanco() { return (PROMOS.promos || []).filter(vigente); }
  function financiacion(t) { return (PROMOS.financiacion || []).filter(function (f) { return vigente(f) && f.tienda === t; }); }
  function promosTiendaPropias(t) { return (PROMOS.promos_tienda || []).filter(function (f) { return vigente(f) && f.tienda === t; }); }

  function cuotasTienda(o, ent) {
    var best = null;
    financiacion(o.tienda).forEach(function (f) {
      var n = pCuotas(f);
      if (!n || o.precio < (f.minimo_compra || 0)) return;
      var e = f.entidades || ['*'];
      var ok = ent ? (e.indexOf(ent) > -1 || (e.indexOf('*') > -1 && esBancaria(ent))) : e.indexOf('*') > -1;
      if (ok && (!best || n > best.n)) best = { n: n, fuente: f.fuente, de: 'tienda', item: f };
    });
    return best;
  }
  // Calcula reintegro = min(precio * pct / 100, tope) y precio neto para UNA entidad
  function promoEntidad(o, prod, ent, dia) {
    var precio = o.precio, mejor = null, cuotas = null, verif = true;
    promosBanco().forEach(function (p) {
      if (p.entidad !== ent || !deTienda(p, o.tienda)) return;
      if (!(p.dias || []).some(function (d) { return norm(d) === dia; })) return;
      var r = p.rubros || ['*']; if (r.indexOf('*') === -1 && r.indexOf(prod.rubro) === -1) return;
      if (p.minimo_compra && precio < p.minimo_compra) return;
      if (!p.verificado) verif = false;
      var c = pCuotas(p);
      if (c && (!cuotas || c > cuotas.n)) cuotas = { n: c, fuente: p.fuente, de: 'banco', item: p };
      var pc = pPct(p);
      if (pc > 0) {
        var bruto = precio * pc / 100, tope = pTope(p);
        var reint = tope != null ? Math.min(bruto, tope) : bruto;
        if (!mejor || reint > mejor.reintegro) mejor = { promo: p, reintegro: reint, topeado: tope != null && bruto > tope };
      }
    });
    var ct = cuotasTienda(o, ent);
    if (ct && (!cuotas || ct.n > cuotas.n)) cuotas = ct;
    return { entidad: ent, oferta: o, precio: precio, reintegro: mejor ? mejor.reintegro : 0, final: precio - (mejor ? mejor.reintegro : 0),
      promo: mejor ? mejor.promo : null, topeado: mejor ? mejor.topeado : false, cuotas: cuotas, verificado: verif, aplica: !!(mejor || cuotas) };
  }
  // ent = '' (sin tarjeta) | '*' (la mejor de todas) | id
  function promoOferta(o, prod, ent, dia) {
    if (!ent) return { entidad: '', oferta: o, precio: o.precio, reintegro: 0, final: o.precio, cuotas: cuotasTienda(o, ''), aplica: false, verificado: true };
    if (ent !== '*') return promoEntidad(o, prod, ent, dia);
    var best = null;
    entidadesParaTodas().forEach(function (e) {
      var r = promoEntidad(o, prod, e.id, dia);
      if (!best || r.final < best.final || (r.final === best.final && (r.cuotas ? r.cuotas.n : 0) > (best.cuotas ? best.cuotas.n : 0))) best = r;
    });
    return best || promoOferta(o, prod, '', dia);
  }
  function mejorDelProducto(prod, ofs, ent, dia) {
    var best = null;
    ofs.forEach(function (o) { var r = promoOferta(o, prod, ent, dia); if (!best || r.final < best.final) best = r; });
    return best;
  }
  function textoPromo(r) {
    if (!r || !r.aplica) return '';
    var t = [];
    if (r.promo) t.push(pPct(r.promo) + '% de reintegro' + (pTope(r.promo) != null ? ' (tope ' + $$(pTope(r.promo)) + (r.promo.tope_periodo === 'mensual' ? '/mes' : '') + ')' : ' sin tope'));
    if (r.cuotas) t.push(r.cuotas.n + ' cuotas sin interés' + (r.cuotas.de === 'tienda' ? ' (de la tienda)' : ''));
    return t.join(' + ');
  }
  function linkBases(url, txt) { var u = safeUrl(url); return u ? ' <a class="bases" href="' + esc(u) + '" target="_blank" rel="noopener">' + (txt || 'Bases') + ' ↗</a>' : ''; }
  function diasTxt(d) { return !d || d.length >= 7 ? 'Todos los días' : d.map(function (x) { var k = DIAS.filter(function (y) { return y.id === norm(x); })[0]; return k ? k.c : x; }).join(' y '); }
  function resumenPromo(p) {
    var t = [];
    if (pPct(p)) t.push(pPct(p) + '% ' + (p.tipo === 'descuento' ? 'de descuento' : 'de reintegro') + (pTope(p) != null ? ' (tope ' + $$(pTope(p)) + (p.tope_periodo === 'mensual' ? '/mes' : '') + ')' : ' sin tope'));
    if (pCuotas(p)) t.push(pCuotas(p) + ' cuotas sin interés');
    return t.join(' + ');
  }
  function htmlPromosTienda(t, o) {
    var it = [];
    promosBanco().filter(function (p) { return deTienda(p, t); }).forEach(function (p) {
      var on = (S.entidad === p.entidad || S.entidad === '*') && (p.dias || []).some(function (d) { return norm(d) === S.dia; });
      it.push('<li' + (on ? ' class="on"' : '') + ' title="' + esc(pTexto(p)) + '"><b>' + esc(diasTxt(p.dias)) + ' · ' + esc(entNombre(p.entidad)) + ':</b> ' + esc(resumenPromo(p)) +
        (p.verificado ? '' : ' <em>(a confirmar)</em>') + linkBases(p.fuente) + '</li>');
    });
    financiacion(t).forEach(function (f) {
      var ok = !f.minimo_compra || (o && o.precio >= f.minimo_compra);
      it.push('<li' + (ok ? '' : ' class="off"') + '><b>Todos los días:</b> ' + esc(f.titulo) + (ok ? '' : ' <em>(no llega al mínimo)</em>') + linkBases(f.fuente) + '</li>');
    });
    promosTiendaPropias(t).forEach(function (f) { it.push('<li><b>Promo de la tienda:</b> ' + esc(f.titulo) + linkBases(f.fuente) + '</li>'); });
    return it.length ? '<details class="store-promos"><summary>Promos y cuotas</summary><ul>' + it.join('') + '</ul></details>' : '';
  }
  function renderCalendario() {
    var ts = Object.keys(DATA.tiendas);
    var head = '<tr><th>Tienda</th>' + DIAS.map(function (d) { return '<th' + (d.id === S.dia ? ' class="sel"' : '') + '>' + d.c + (d.id === hoy ? ' <small>hoy</small>' : '') + '</th>'; }).join('') + '<th>Cuotas todos los días</th></tr>';
    var rows = ts.map(function (t) {
      var cel = DIAS.map(function (d) {
        var ps = promosBanco().filter(function (p) { return deTienda(p, t) && (p.dias || []).some(function (x) { return norm(x) === d.id; }); });
        return '<td' + (d.id === S.dia ? ' class="sel"' : '') + '>' + ps.map(function (p) {
          return '<a class="cal-chip' + (p.entidad === S.entidad ? ' me' : '') + (p.verificado ? '' : ' dudosa') + '" href="' + esc(safeUrl(p.fuente)) + '" target="_blank" rel="noopener" title="' + esc(entNombre(p.entidad) + ': ' + resumenPromo(p) + '. ' + pTexto(p)) + '"><b>' + esc(entNombre(p.entidad)) + '</b>' +
            (pPct(p) ? ' ' + pPct(p) + '%' : '') + (pCuotas(p) ? ' · ' + pCuotas(p) + ' csi' : '') + '</a>';
        }).join('') + '</td>';
      }).join('');
      var fin = financiacion(t).filter(function (f) { return pCuotas(f); }).sort(function (a, b) { return pCuotas(a) - pCuotas(b); });
      var ft = fin.length ? fin.map(function (f) {
        var e = (f.entidades || ['*']), todas = e.indexOf('*') > -1, q = e.filter(function (x) { return x !== '*'; }).map(entNombre);
        return '<a href="' + esc(safeUrl(f.fuente)) + '" target="_blank" rel="noopener">' + pCuotas(f) + ' csi ' + (todas ? 'todas' : esc(q.length > 2 ? 'bancos seleccionados' : q.join(', '))) + '</a>' + (f.minimo_compra ? ' <small>desde ' + $$(f.minimo_compra) + '</small>' : '');
      }).join('<br>') : (financiacion(t)[0] ? '<a href="' + esc(safeUrl(financiacion(t)[0].fuente)) + '" target="_blank" rel="noopener">Ver en la tienda ↗</a>' : '—');
      return '<tr><th>' + esc(DATA.tiendas[t].nombre) + '</th>' + cel + '<td>' + ft + '</td></tr>';
    }).join('');
    $('calendario').innerHTML = '<div class="cal-head"><div class="cal-top"><h2>Promos bancarias por día</h2><button type="button" class="cal-close" data-close-cal aria-label="Cerrar promos bancarias">Cerrar ✕</button></div><p>csi = cuotas sin interés. Tocá cada promo para ver las bases oficiales. Relevado el ' + esc(fechaLinda(PROMOS.actualizado || '')) + '.</p></div><div class="cal-scroll"><table class="cal">' + head + rows + '</table></div>';
  }

  /* ---------- 5. HISTORIAL ---------- */
  function mediana(a) { var s = a.slice().sort(function (x, y) { return x - y; }); var m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  // Devuelve por fecha: más barato, más caro y promedio entre tiendas (arrastrando el último precio conocido de cada tienda)
  function historialProducto(p, desde, hasta) {
    var series = [], atipicos = 0;
    p.ofertas.forEach(function (o) {
      var s = HIST.series[claveUrl(o.url)];
      if (!s || !s.puntos || !s.puntos.length) return;
      var med = mediana(s.puntos.map(function (x) { return x.precio; }));
      var pts = s.puntos.filter(function (x) {
        var malo = x.precio < med * CONFIG.ATIPICO_BAJO || x.precio > med * CONFIG.ATIPICO_ALTO;
        if (malo && x.fecha >= desde && x.fecha <= hasta) atipicos++;
        return !malo;
      });
      if (pts.length) series.push({ tienda: o.tienda, pts: pts });
    });
    var fechas = {};
    series.forEach(function (s) { s.pts.forEach(function (x) { if (x.fecha <= hasta) fechas[x.fecha] = 1; }); });
    var lista = Object.keys(fechas).sort();
    var out = [];
    lista.forEach(function (f) {
      var vals = [];
      series.forEach(function (s) {
        var ult = null;
        for (var i = 0; i < s.pts.length && s.pts[i].fecha <= f; i++) ult = s.pts[i];
        if (ult) vals.push(ult.precio);
      });
      if (f >= desde && vals.length) out.push({ fecha: f, min: Math.min.apply(null, vals), max: Math.max.apply(null, vals), avg: vals.reduce(function (a, b) { return a + b; }, 0) / vals.length });
    });
    return { puntos: out, atipicos: atipicos, tiendas: series.length };
  }
  var chartLib = null, chartInst = null;
  function cargarChart() {
    if (window.Chart) return Promise.resolve(window.Chart);
    if (chartLib) return chartLib;
    chartLib = new Promise(function (ok, mal) {
      var s = document.createElement('script'); s.src = CONFIG.CHART_JS; s.async = true;
      s.onload = function () { ok(window.Chart); }; s.onerror = mal;
      document.head.appendChild(s);
    });
    return chartLib;
  }

  /* ---------- 6. FILTROS ---------- */
  function ofertasVisibles(p, talle) {
    var t = talle === undefined ? S.talle : talle;
    return p.ofertas.filter(function (o) {
      if (S.tiendas[o.tienda] === false) return false;
      if (S.tienda && o.tienda !== S.tienda) return false;
      if (t && (o.talles_disponibles || []).indexOf(t) === -1) return false;
      var ft = S.fxExcl === 'tienda' ? [] : Object.keys(S.fx.tienda);
      if (ft.length && !S.fx.tienda[o.tienda]) return false;
      var fl = S.fxExcl === 'talle' ? [] : Object.keys(S.fx.talle);
      if (fl.length && !fl.some(function (x) { return (o.talles_disponibles || []).indexOf(x) > -1; })) return false;
      return true;
    });
  }
  /* Filtros con casillas (varias a la vez dentro de cada sección) */
  var RANGOS_DESC = [['10', 'De 10% a 19% OFF', 10, 20], ['20', 'De 20% a 29% OFF', 20, 30], ['30', 'De 30% a 39% OFF', 30, 40], ['40', 'De 40% a 49% OFF', 40, 50], ['50', '50% OFF o más', 50, 101]];
  function pasaFacetas(p, excl) {
    function on(k) { return k !== excl && Object.keys(S.fx[k]).length; }
    if (on('cp') && !S.fx.cp[p._cp]) return false;   // varias categorías = cualquiera de ellas (OR)
    if (on('cat') && !S.fx.cat[p.categoria]) return false;
    if (on('gen') && !S.fx.gen[p.genero]) return false;
    if (on('marca') && !S.fx.marca[p.marca]) return false;
    if (on('desc')) { var m = maxOff(p); if (!RANGOS_DESC.some(function (r) { return S.fx.desc[r[0]] && m >= r[2] && m < r[3]; })) return false; }
    if (excl !== 'color' && Object.keys(S.colores).length && !p._col.some(function (c) { return S.colores[c]; })) return false;
    return true;
  }
  function hayFacetas() { return Object.keys(S.fx || {}).some(function (k) { return Object.keys(S.fx[k] || {}).length; }) || Object.keys(S.colores || {}).length > 0; }
  function limpiarFacetas() { S.fx = { cp: {}, cat: {}, gen: {}, marca: {}, talle: {}, desc: {}, tienda: {} }; S.colores = {}; }
  function esFutbol(p) { return p.categoria === 'Botines' || /camiseta|futbol|fútbol/i.test(p.nombre); }
  var HIST_INICIO = '0000';
  // Nuevo = apareció después del primer relevamiento y hace menos de 14 días, o la tienda lo marcó como nuevo en la última corrida
  function esDrop(p) { return p._primera > HIST_INICIO && p._primera >= isoMenos(3); }   // apareció en los últimos 3 días
  function esNuevo(p) { return (p._primera > HIST_INICIO && p._primera >= isoMenos(14)) || p.ofertas.some(function (o) { return o.estado === 'NUEVA'; }); }
  function maxOff(p) { return Math.max.apply(null, ofertasVisibles(p).map(function (o) { return o.off || 0; }).concat([0])); }
  function cumple(p, f) {
    f = f || {};
    if (f.tag && !(p._t && p._t[f.tag])) return false;
    if (f.anyTag && !f.anyTag.some(function (k) { return p._t && p._t[k]; })) return false;
    if (f.off && maxOff(p) < f.off) return false;
    if (f.cat && p.categoria !== f.cat) return false;
    if (f.rubro && p.rubro !== f.rubro) return false;
    if (f.marca && p.marca !== f.marca) return false;
    if (f.gen && p.genero !== f.gen) return false;
    if (f.futbol && !esFutbol(p)) return false;
    if (f.max && p.precio_min > f.max) return false;
    if (f.sale && !(maxOff(p) > 0)) return false;
    if (f.nuevo && !esNuevo(p)) return false;
    if (f.drop && !esDrop(p)) return false;
    if (f.clasico && !CLASICOS.test(norm(p.nombre))) return false;
    if (f.ultimos) { var nt = tallesDisp(p); if (nt < 1 || nt > 2) return false; }
    if (f.homeSport && !esHomeSport(p)) return false;
    if (f.cp && p._cp !== f.cp) return false;
    if (f.tienda && !ofertasVisibles(p).some(function (o) { return o.tienda === f.tienda; })) return false;
    return true;
  }
  function ordenar(lista, orden) {
    var k = {
      precio: function (p) { return Math.min.apply(null, ofertasVisibles(p).map(function (o) { return o.precio; })); },
      final: function (p) { var r = mejorDelProducto(p, ofertasVisibles(p), S.entidad || '*', S.dia); return r ? r.final : p.precio_min; },
      off: function (p) { return -maxOff(p); },
      relevantes: function (p) { return -puntajeVidriera(p) + (esBotin(p) ? 6 : 0); },
      // Mayor precio: de más caro a más barato (según el mejor precio visible de cada producto)
      mayor: function (p) { return -Math.min.apply(null, ofertasVisibles(p).map(function (o) { return o.precio; })); },
      nuevo: function (p) { return (esNuevo(p) ? 0 : 1e12) + p.precio_min; },
      // Mayor ahorro: diferencia entre el precio de referencia más alto y tu precio final (con tu banco)
      ahorro: function (p) { var v = ofertasVisibles(p), r = mejorDelProducto(p, v, S.entidad || '*', S.dia); var ref = Math.max.apply(null, v.map(function (o) { return Math.max(o.precio_lista || 0, o.precio); })); return -(ref - (r ? r.final : p.precio_min)); },
      // Mejor momento: primero los que están en su mínimo, después precio justo… y entre iguales, mayor descuento
      momento: function (p) { return ((p._senal && SENAL_ORDEN[p._senal.k]) || 3) * 1000 - maxOff(p); }
    }[orden] || function (p) { return p.precio_min; };
    lista.forEach(function (p) { p._k = k(p); });
    return lista.sort(function (a, b) { return a._k - b._k || (orden === 'mayor' ? b.precio_min - a.precio_min : a.precio_min - b.precio_min); });
  }
  var MEMO = {};   // caché de resultados filtrados: misma combinación de filtros = respuesta instantánea
  function filtrar(excl) {
    var clave = JSON.stringify([excl || '', S.q, S.cat, S.rubro, S.marca, S.gen, S.sale, S.extra, S.linea, S.multi, S.offMin, S.fx, S.colores, S.pmin, S.pmax,
      S.soloMin, S.conPromo, S.otroDia, S.entidad, S.dia, S.talle, S.tiendas, S.tienda, S.soloFavs ? Object.keys(store.favs).join(',') : '', excl ? '' : S.sort]);
    if (MEMO[clave]) return MEMO[clave].slice();
    var r = filtrarSinCache(excl);
    if (Object.keys(MEMO).length > 60) MEMO = {};
    MEMO[clave] = r;
    return r.slice();
  }
  // "En 2+ tiendas": el MISMO artículo y color (mismo código "cod" del fabricante) en 2 o más tiendas
  // distintas y a precios distintos. Los productos sin código no entran en este filtro (siguen en el listado).
  function mismoArticuloEnVarias(v) {
    for (var i = 0; i < v.length; i++) {
      if (!v[i].cod) continue;
      for (var j = i + 1; j < v.length; j++) {
        if (v[j].cod === v[i].cod && v[j].tienda !== v[i].tienda && v[j].precio !== v[i].precio) return true;
      }
    }
    return false;
  }
  function filtrarSinCache(excl) {
    var q = norm(S.q).trim();
    S.fxExcl = excl || '';
    var res = DATA.productos.filter(function (p) {
      if (S.soloFavs && !store.favs[p.id]) return false;
      if (!cumple(p, { cat: S.cat, rubro: S.rubro, marca: S.marca, gen: S.gen, sale: S.sale })) return false;
      if (S.extra && !cumple(p, S.extra)) return false;
      if (S.linea && p._linea !== S.linea) return false;
      if (q && !palabrasBusqueda(q).every(function (w) { return coincidePalabra(p._busca, w); })) return false;
      var v = ofertasVisibles(p);
      if (!v.length || (S.multi && !mismoArticuloEnVarias(v))) return false;
      if (S.offMin && maxOff(p) < S.offMin) return false;
      if (!pasaFacetas(p, excl)) return false;
      if (S.pmin || S.pmax) { var pm = Math.min.apply(null, v.map(function (o) { return o.precio; })); if ((S.pmin && pm < S.pmin) || (S.pmax && pm > S.pmax)) return false; }
      if (S.soloMin && !(p._senal && p._senal.esMin)) return false;
      if (S.conPromo) { var r = mejorDelProducto(p, v, S.entidad || '*', S.dia); if (!r || !(r.reintegro > 0)) return false; }
      if (S.otroDia && !otroDiaMejor(p, v)) return false;
      return true;
    });
    S.fxExcl = '';
    return excl ? res : ordenar(res, S.sort);
  }

  /* ---------- 7. PUBLICIDAD ---------- */
  var AD_MED = { top: '970×90 · móvil 320×100', bottom: '970×90 · móvil 320×100', side: '300×600', side2: '300×250 / 300×600', producto: '728×90 · móvil 320×100', infeed: 'adaptable · 728×90 / móvil 300×250' };
  function htmlAd(t, c) { return '<div class="ad ' + c + '" data-ad="' + t + '"></div>'; }
  function montarAds(root) {
    (root || document).querySelectorAll('.ad[data-ad]:not([data-done])').forEach(function (el) {
      el.setAttribute('data-done', '1');
      var t = el.getAttribute('data-ad'), slot = CONFIG.ADS.slots[t];
      if (CONFIG.ADS.client && slot) {
        el.classList.add('loaded');
        el.innerHTML = '<ins class="adsbygoogle" style="display:block;width:100%" data-ad-client="' + esc(CONFIG.ADS.client) + '" data-ad-slot="' + esc(slot) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* bloqueador */ }
      } else el.innerHTML = '<span class="ad-hint">Espacio publicitario · ' + esc(AD_MED[t] || '') + '</span>';
    });
  }

  /* ---------- 8. CARD ---------- */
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
  // prioridad: true solo para las primeras fotos de arriba (se piden ya y con prioridad alta); el resto, diferidas
  var cardPrio = 0;   // cuántas tarjetas más llevan foto prioritaria (solo las primeras de arriba de la pantalla)
  // alts: otras fotos del producto (si la principal no carga, se prueba la siguiente antes de "Sin foto")
  function imgTag(src, alt, prioridad, alts) {
    var lista = [src].concat(alts || []).map(safeUrl).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 4);
    var u = lista[0];
    return u ? '<img src="' + esc(u) + '" alt="' + esc(alt) + '"' + (lista.length > 1 ? ' data-alts="' + esc(lista.slice(1).join(' ')) + '"' : '') + (prioridad ? ' loading="eager" fetchpriority="high"' : ' loading="lazy" fetchpriority="low"') + ' decoding="async" referrerpolicy="no-referrer" onerror="window.rfImgFalla&&window.rfImgFalla(this)">' : '<span class="noimg">Sin foto</span>';
  }
  window.rfImgFalla = function (img) {
    var alts = (img.getAttribute('data-alts') || '').split(' ').filter(Boolean);
    if (alts.length) { img.setAttribute('data-alts', alts.slice(1).join(' ')); img.src = alts[0]; return; }
    img.replaceWith(Object.assign(document.createElement('span'), { className: 'noimg', textContent: 'Sin foto' }));
  };
  function mejorOferta(p) { var v = ofertasVisibles(p), m = v[0]; v.forEach(function (o) { if (o.precio < m.precio) m = o; }); return m; }
  /* Tarjeta editorial (v44): insignia roja, nombre + tienda, precio, cuotas y pie con talles y urgencia */
  function etiquetaCard(p, off) {
    if (p._senal && p._senal.k === 'minimo' && off > 0) return 'Mínimo histórico · ' + off + '% OFF';
    if (off >= 40) return 'Bomba · ' + off + '% OFF';
    if (off > 0) return off + '% OFF';
    return esDrop(p) ? 'Nuevo' : '';
  }
  function urgenciaCard(p, nTalles) {
    var m = mejorOferta(p) || {};
    if (m.precio_anterior && m.precio_anterior > m.precio) return { t: 'Bajó de precio', c: 'baja' };
    if (nTalles > 0 && nTalles <= 2) return { t: 'Últimos talles', c: 'ult' };
    if (p._senal && (p._senal.k === 'minimo' || p._senal.k === 'justo')) return { t: 'Mejor precio', c: 'mejor' };
    if (esDrop(p)) return { t: 'Nuevo ingreso', c: 'nuevo' };
    if (ofertasVisibles(p).length > 1) return { t: ofertasVisibles(p).length + ' tiendas', c: 'multi' };
    return null;
  }
  function tiendaCorta(o) { return tiendaNombre(o).replace(/ Argentina$| AR$| \(Mercado Libre\)$/, ''); }
  function htmlCard(p, i) {
    var v = ofertasVisibles(p), m = mejorOferta(p), off = maxOff(p), fav = !!store.favs[p.id], al = !!store.alertas[p.id];
    var talles = [];
    v.forEach(function (o) { (o.talles_disponibles || []).forEach(function (t) { if (talles.indexOf(t) === -1) talles.push(t); }); });
    talles.sort(ordenTalle);
    var et = etiquetaCard(p, off);
    var etp = et.split(' · ');
    var badge = et ? '<span class="cb cb-ed' + (off > 0 ? '' : ' cb-new') + '">' + (etp.length > 1 ? '<span class="cb-k">' + esc(etp[0]) + ' · </span>' + esc(etp[1]) : esc(et)) + '</span>' : '';
    var patro = (p.patrocinado || v.some(function (o) { return o.patrocinado; })) ? '<span class="cb cb-patro">Patrocinado</span>' : '';
    var tiendaB = '<span class="store-b" title="' + esc(v.length > 1 ? 'Disponible en ' + v.length + ' tiendas' : tiendaNombre(m)) + '">' + esc(v.length > 1 ? v.length + ' tiendas' : tiendaCorta(m)) + '</span>';
    var ct = cuotasTienda(m, '');
    var cuotasTxt = ct ? '<span class="cuotas-g"><span aria-hidden="true">💳</span> <span class="t-larga">' + ct.n + ' cuotas sin interés de ' + $$(m.precio / ct.n) + '</span><span class="t-corta">' + ct.n + 'x ' + $$(m.precio / ct.n) + ' s/int.</span></span>' : '<span class="cuotas-g vacio">Precio en 1 pago</span>';
    var tallesTxt = talles.length ? talles.slice(0, 5).map(esc).join(' · ') + (talles.length > 5 ? ' +' + (talles.length - 5) : '') : 'Consultar talles';
    var urg = urgenciaCard(p, talles.length);
    var lineas = '';
    if (S.entidad) {
      var r = mejorDelProducto(p, v, S.entidad, S.dia);
      if (r && r.reintegro > 0) lineas += '<span class="netline">Con ' + esc(entNombre(r.entidad)) + ': <b>' + $$(r.final) + '</b> (con reintegro)</span>';
      var od = otroDiaMejor(p, v);
      if (od) lineas += '<span class="netline otro">El ' + od.d.n.toLowerCase() + ' con ' + esc(entNombre(od.r.entidad)) + ': <b>' + $$(od.r.final) + '</b> (te ahorrás ' + $$(od.ahorro) + ' más)</span>';
    }
    return '<article class="card card-ed' + (cardsQuietas ? ' quieta' : '') + '" data-pid="' + esc(p.id) + '" style="animation-delay:' + Math.min(i || 0, 10) * 25 + 'ms">' +
      '<button class="fav" type="button" data-fav="' + esc(p.id) + '" aria-pressed="' + fav + '" aria-label="Favorito: ' + esc(p.nombre) + '">' + (fav ? '♥' : '♡') + '</button>' +
      '<button class="card-open" type="button" data-open="' + esc(p.id) + '" aria-label="Comparar precios de ' + esc(p.nombre) + '">' +
        '<div class="thumb">' + imgTag(p.imagen, p.nombre, cardPrio > 0 && cardPrio--, p.imagenes) + '<span class="cb-row">' + badge + patro + '</span></div>' +
        '<div class="card-body">' +
          '<span class="name-row"><span class="name">' + esc(p.nombre) + '</span>' + tiendaB + '</span>' +
          '<div class="price-row">' + (v.length > 1 ? '<span class="from">Desde</span>' : '') + '<span class="price">' + $$(m.precio) + '</span>' +
            (m.precio_lista ? '<span class="list">' + $$(m.precio_lista) + '</span>' : '') + '</div>' +
          cuotasTxt + lineas +
          '<span class="card-ft"><span class="ft-talles" title="' + esc(talles.length ? 'Talles con stock: ' + talles.join(', ') : 'La tienda no informa talles') + '">' + tallesTxt + '</span>' +
            (urg ? '<span class="ft-urg ' + urg.c + '">' + esc(urg.t) + '</span>' : '') + '</span>' +
        '</div></button>' +
      '<div class="card-foot">' + btnIr(m, 'btn-go btn-ir', '<span class="t-larga">Ir a ' + esc(tiendaNombre(m)) + '</span><span class="t-corta">Ver oferta</span>') +
        '<button class="ico-sq' + (al ? ' on' : '') + '" type="button" data-alerta="' + esc(p.id) + '" aria-label="' + (al ? 'Editar alerta de precio' : 'Avisame cuando baje') + ': ' + esc(p.nombre) + '" title="Avisame cuando baje">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>' +
        '<button class="ico-sq" type="button" data-hist="' + esc(p.id) + '" aria-label="Historial de precios: ' + esc(p.nombre) + '" title="Historial de precios">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 17l5-5 4 3 7-7M15 8h5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '</div>' +
    '</article>';
  }

  /* ---------- 9. HERO ---------- */
  var hero = { i: 0, n: 0, t: null };
  /* Destacados: streetwear / urbano deportivo de marcas top.
     Puntaje = marca top + perfil urbano (lo que más pesa) + descuento real (25%+, sin precios rotos)
     + fotos. Quedan afuera botines, rugby y calzado técnico de cancha. Después se ordena con variedad:
     alterna zapatilla urbana / indumentaria streetwear y no repite marca, tienda ni modelo seguidos. */
  var HERO_MARCAS = { 'Jordan': 34, 'Nike': 30, 'Adidas': 28, 'New Balance': 28, 'Asics': 24, 'Puma': 20, 'Under Armour': 16 };
  var HERO_URB = /air ?jordan|jordan|retro|air ?max|air ?force|af1|dunk|blazer|cortez|killshot|p-?6000|v2k|gazelle|samba|campus|forum|superstar|stan ?smith|handball ?spezial|spezial|sl ?72|adi ?2000|rivalry|ozweego|\b(550|9060|327|530|2002r?|574|480|1906r?|740)\b|gel-?1130|gel-?nyc|ex ?89|japan ?s|gel-?lyte|suede|palermo|speedcat|rs-?x|cali|carina|mayze|slipstream|lifestyle|sportswear|originals|urban|street|court/;
  // Modelos icónicos para la píldora "Clásicos" (solo nombres de modelo, sin palabras genéricas)
  var CLASICOS = /air ?jordan ?1|air ?max ?(1|90|95|97)\b|air ?force|af1|dunk|blazer|cortez|gazelle|samba|campus|superstar|stan ?smith|spezial|forum|\b(550|574|327|530|2002r|9060)\b|gel-?lyte|gel-?1130|ex ?89|suede|palermo|speedcat|chuck ?taylor|all ?star|old ?skool|sk8|authentic|club ?c|classic ?leather/;
  var HERO_ROPA = /buzo|campera|hoodie|canguro|oversize|boxy|conjunto|jogger|rompeviento|chaqueta|sweat|track ?top|polera|remera|pantal(o|ó)n|chaleco|puffer/;
  var HERO_TECNICO = /botin|rugby|futsal|indoor|f(u|ú)tbol|padel|p(a|á)del|tenis\b|voley|v(o|ó)ley|clavos|spikes|trail|crampon|arquero|canillera|pelota|medias|calza|short de ba(n|ñ)o|malla/;
  function puntajeHero(p) {
    var o = mejorOferta(p) || {}, off = o.off || 0, t = norm(p.nombre + ' ' + (p.categoria || ''));
    if (!(p.marca in HERO_MARCAS) || !p.imagen || off < 25 || off > 85 || !(o.precio > 4000)) return -1;   // precio roto o sin foto: afuera
    if (HERO_TECNICO.test(t) || esBotin(p)) return -1;
    var urb = HERO_URB.test(t), ropa = p.rubro === 'indumentaria' && HERO_ROPA.test(t);
    if (p.rubro === 'calzado' && !urb && /running|training/i.test(p.categoria_principal || '')) return -1;   // zapatilla técnica de correr/entrenar
    if (p.rubro !== 'calzado' && !ropa) return -1;
    var s = HERO_MARCAS[p.marca] + (urb ? 34 : 0) + (ropa ? 24 : 0);
    s += Math.min(off, 70) * 0.6 + (off >= 30 ? 6 : 0);
    s += Math.min((p.imagenes || []).length, 4) * 2 + (ofertasVisibles(p).length > 1 ? 4 : 0);
    return s;
  }
  function elegirHero(n) {
    var cands = DATA.productos.filter(function (p) { return esHomeSport(p) || p.marca in HERO_MARCAS; })
      .map(function (p) { return { p: p, s: puntajeHero(p) }; }).filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return b.s - a.s; });
    var out = [], usados = {}, modelos = {}, porMarca = {};
    function tienda(p) { return (mejorOferta(p) || {}).tienda || ''; }
    for (var i = 0; i < n; i++) {
      var quiero = i % 2 === 0 ? 'calzado' : 'indumentaria', prev = out[out.length - 1];
      var elegido = null;
      // de más exigente a menos: tipo alternado + marca/tienda distinta + máx 2 por marca → sin tipo → cualquiera
      for (var nivel = 0; nivel < 4 && !elegido; nivel++) {
        for (var k = 0; k < cands.length; k++) {
          var p = cands[k].p, mod = modeloClave(p);
          if (usados[p.id] || modelos[mod]) continue;
          if (nivel < 2 && (p.rubro === 'calzado' ? 'calzado' : 'indumentaria') !== quiero) continue;
          if (nivel < 3 && prev && (p.marca === prev.marca || tienda(p) === tienda(prev))) continue;
          if (nivel < 1 && (porMarca[p.marca] || 0) >= 2) continue;
          elegido = p; break;
        }
      }
      if (!elegido) break;
      out.push(elegido); usados[elegido.id] = 1; modelos[modeloClave(elegido)] = 1; porMarca[elegido.marca] = (porMarca[elegido.marca] || 0) + 1;
    }
    if (out.length < 3) out = ordenar(DATA.productos.filter(function (p) { return esHomeSport(p) && p.imagen && maxOff(p) > 0; }), 'off').slice(0, n);
    return out;
  }
  function renderHero() {
    var top = elegirHero(CONFIG.HERO_SLIDES);
    hero.n = top.length;
    var dos = function (n) { return (n < 10 ? '0' : '') + n; };
    $('heroTrack').innerHTML = top.map(function (p, i) {
      var o = mejorOferta(p), v = ofertasVisibles(p), talles = [], agot = [];
      v.forEach(function (x) {
        (x.talles_disponibles || []).forEach(function (t) { if (talles.indexOf(t) === -1) talles.push(t); });
        (x.talles_agotados || []).forEach(function (t) { if (agot.indexOf(t) === -1) agot.push(t); });
      });
      agot = agot.filter(function (t) { return talles.indexOf(t) === -1; });
      var chips = talles.map(function (t) { return { t: t, ok: 1 }; }).concat(agot.map(function (t) { return { t: t, ok: 0 }; }))
        .sort(function (a, b) { return ordenTalle(a.t, b.t); }).slice(0, 12);
      var ct = cuotasTienda(o, ''), ahorro = o.precio_lista ? o.precio_lista - o.precio : 0;
      var minimo = p._senal && p._senal.k === 'minimo';
      var otras = v.filter(function (x) { return x !== o && x.precio > o.precio; }).sort(function (a, b) { return a.precio - b.precio; });
      var fotos = [p.imagen].concat(p.imagenes || []).map(safeUrl).filter(function (x, k, a) { return x && a.indexOf(x) === k; }).slice(0, 4);
      return '<article class="slide" aria-roledescription="diapositiva" aria-label="' + (i + 1) + ' de ' + top.length + '">' +
        '<span class="s-wm" aria-hidden="true">' + esc(p.marca) + '</span>' +
        '<div class="s-in"><div class="s-txt">' +
          '<p class="s-kick">⚡ Radar de drops · Oferta destacada [' + dos(i + 1) + ' / ' + dos(top.length) + ']</p>' +
          '<div class="s-badges"><span class="sb red">🔥 Sale -' + o.off + '%</span><span class="sb dark">' + (minimo ? '📉 Mínimo histórico' : 'Mejor precio') + '</span></div>' +
          '<h2>' + esc(p.nombre) + '</h2>' +
          '<div class="s-store">' + esc(p.marca) + ' · en ' + esc(tiendaNombre(o)) + (v.length > 1 ? ' y ' + (v.length - 1) + (v.length === 2 ? ' tienda más' : ' tiendas más') : '') + '</div>' +
          '<div class="s-price"><b>' + $$(o.precio) + '</b>' + (o.precio_lista ? '<s>' + $$(o.precio_lista) + '</s>' : '') + '<span class="pct">' + o.off + '% OFF</span></div>' +
          '<div class="s-cuotas"><span aria-hidden="true">💳</span> ' + (ct ? 'Hasta ' + ct.n + ' cuotas sin interés de ' + $$(o.precio / ct.n) : 'Precio en 1 pago') + (ahorro > 0 ? ' · <span class="s-ahorro">Ahorrás ' + $$(ahorro) + '</span>' : '') + '</div>' +
          '<p class="s-tl2">Talles en stock hoy:</p><div class="s-talles">' + (chips.length ? chips.map(function (c) { return '<span class="tz' + (c.ok ? '' : ' agot') + '"' + (c.ok ? '' : ' title="Agotado"') + '>' + esc(c.t) + '</span>'; }).join('') : '<span class="tz mas">Consultar en la tienda</span>') + '</div>' +
          '<div class="s-actions"><button class="btn btn-go s-cmp" type="button" data-open="' + esc(p.id) + '">Comparar precios (' + v.length + (v.length === 1 ? ' tienda' : ' tiendas') + ')</button>' + btnIr(o, 'btn-out-d', 'Ir a ' + esc(tiendaCorta(o))) +
            '<div class="s-dots" role="group" aria-label="Elegir oferta">' + top.map(function (q, k) { return '<button type="button" data-dot="' + k + '" aria-label="Oferta ' + (k + 1) + '" aria-current="' + (k === i) + '"></button>'; }).join('') + '</div></div>' +
        '</div>' +
        '<div class="s-img"><span class="s-brand">' + esc(p.marca) + '</span>' +
          '<div class="s-shoe">' + imgTag(p.imagen, p.nombre, p === top[0], p.imagenes) + '</div>' +
          (fotos.length > 1 ? '<div class="s-thumbs">' + fotos.map(function (f, k) { return '<button type="button" data-hthumb="' + esc(f) + '" aria-label="Ver foto ' + (k + 1) + '" aria-pressed="' + (k === 0) + '"><img src="' + esc(f) + '" alt="" loading="lazy" /></button>'; }).join('') + '</div>' : '') +
          '<div class="s-best"><b>🏆 Mejor precio en ' + esc(tiendaCorta(o)) + ': ' + $$(o.precio) + '</b>' + (otras.length ? '<small>vs ' + $$(otras[0].precio) + ' en ' + esc(tiendaCorta(otras[0])) + '</small>' : '') + '</div>' +
        '</div></div></article>';
    }).join('');
    $('heroDots').innerHTML = top.map(function (p, i) { return '<button type="button" aria-label="Oferta ' + (i + 1) + '" aria-selected="' + (i === 0) + '" data-dot="' + i + '"></button>'; }).join('');
    irSlide(0); autoHero();
  }
  function irSlide(i) {
    if (!hero.n) return;
    hero.i = (i + hero.n) % hero.n;
    $('heroTrack').style.transform = 'translateX(' + (-100 * hero.i) + '%)';
    Array.prototype.forEach.call($('heroDots').children, function (d, k) { d.setAttribute('aria-selected', k === hero.i); });
  }
  function autoHero() {
    clearInterval(hero.t);
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    hero.t = setInterval(function () { irSlide(hero.i + 1); }, CONFIG.HERO_SEGUNDOS * 1000);
  }

  /* ---------- 10. INICIO (vitrina) ---------- */
  var SECCIONES = [
    { id: 'sale', t: 'Ofertas destacadas / Sale', s: 'Los descuentos más grandes de hoy', f: { sale: true }, o: 'off' },
    { id: 'nuevo', t: 'Nuevos ingresos', s: 'Lo último que detectamos en las tiendas', f: { nuevo: true }, o: 'nuevo' },
    { tipo: 'tiendas' },
    { tipo: 'marcas' },
    { tipo: 'rubros' },
    { id: 'zap', t: 'Zapatillas', s: 'De menor a mayor precio', f: { cat: 'Zapatillas' }, o: 'precio' },
    { tipo: 'ad' },
    { id: 'ind', t: 'Indumentaria', s: 'Remeras, buzos, camperas y pantalones', f: { rubro: 'indumentaria' }, o: 'off' },
    { id: 'fut', t: 'Botines y fútbol', s: 'Botines y camisetas', f: { futbol: true }, o: 'precio' },
    { id: 'acc', t: 'Accesorios', s: 'Gorras, mochilas y más', f: { rubro: 'accesorios' }, o: 'precio' },
    { tipo: 'ad' },
    { id: 'bajo', t: 'Menos de $50.000', s: 'Lo más barato que encontramos', f: { max: 50000 }, o: 'precio' }
  ];
  function filaHtml(sec) {
    var l = DATA.productos.filter(function (p) { return ofertasVisibles(p).length && esHomeSport(p) && cumple(p, sec.f) && cumple(p, { cat: S.cat, rubro: S.rubro, marca: S.marca }); });
    if (!l.length) return '';
    l = ordenar(l, sec.o).slice(0, 15);
    return '<section class="sec"><div class="sec-head"><h2>' + esc(sec.t) + '</h2><p>' + esc(sec.s) + '</p>' +
      '<div class="sec-tools"><button class="arrow" type="button" data-rail="' + sec.id + '" data-dir="-1" aria-label="Anteriores">‹</button>' +
      '<button class="see-all" type="button" data-sec="' + sec.id + '">Ver todas (' + DATA.productos.filter(function (p) { return esHomeSport(p) && cumple(p, sec.f); }).length + ')</button>' +
      '<button class="arrow" type="button" data-rail="' + sec.id + '" data-dir="1" aria-label="Siguientes">›</button></div></div>' +
      '<div class="rail" id="rail-' + sec.id + '">' + l.map(htmlCard).join('') + '</div></section>';
  }
  /* ---------- Curaduría del inicio: urbano deportivo / sport-streetwear ----------
     El inicio muestra solo marcas deportivas y urbanas (o productos de tiendas deportivas), siempre con foto.
     Las marcas de moda clásica o de vestir siguen en "Moda", el buscador y el filtro de marcas. */
  var HOME_MARCAS = ['Adidas', 'Nike', 'Jordan', 'Asics', 'Under Armour', 'Puma', 'New Balance', 'Converse', 'Vans', 'Reebok',
    'Fila', 'Topper', 'Saucony', 'Kappa', 'Umbro', 'Champion', 'Le Coq Sportif', 'Diadora', 'Skechers', 'Mitchell & Ness', 'NBA',
    'On Running', 'Hoka', 'Salomon', 'Head', 'DC Shoes', 'Atlét', 'Lotto', 'Penalty', 'Joma', 'Mizuno', 'Crocs',
    'Kamp', 'Olympikus', 'Addnice', 'Athix', 'Wilson', 'Babolat', 'Everlast', 'Merrell', 'The North Face', 'Hi-Tec', 'Gola', 'John Foos'];
  var HOME_EXCLUIR = ['tommy hilfiger', 'tommy', 'polo', 'polo ralph lauren', 'ralph lauren', 'la martina', 'kevingston',
    'zara', 'levi\'s', 'levis', 'wrangler', 'legacy', 'gant', 'calvin klein', 'hush puppies', 'prune', 'mishka', 'paula cahen d\'anvers'];
  var HOME_TIENDAS = ['digitalsport', 'moov', 'dash', 'grid', 'stockcenter', 'nike', 'puma', 'fila-ar', 'reebok-ar', 'new-balance-ar',
    'asics-ar', 'vans', 'saucony-ar', 'adidas', 'under-armour', 'sporting', 'open-sports', 'solo-deportes', 'solo-urbano',
    'solo-futbol', 'newsport', 'cero26', 'in-store', 'seven-sport', 'templo-del-futbol', 'nba-store-ar', 'dexter', 'champion-ar',
    'nike-ml', 'moov-ml', 'stock-center-ml', 'open-sports-ml'];
  var HOME_TIENDAS_DEST = ['digitalsport', 'moov', 'dash', 'grid', 'stockcenter', 'sporting', 'open-sports', 'solo-deportes',
    'nike', 'puma', 'reebok-ar', 'new-balance-ar', 'vans', 'fila-ar', 'adidas'];
  var RX_FUERA_RUBRO = /\b(linga|candado|inflador|casco|botella|termo|vaso|llavero|parlante|auricular|reloj|cubre ?asiento|portabicicleta|luz led|pedal|camara de bici|bicicleta)\b/i;
  function esMarcaClasica(m) { return HOME_EXCLUIR.indexOf(norm(m).trim()) !== -1; }
  function esHomeSport(p) {
    if (p._hs !== undefined && !Object.keys(S.fx.tienda || {}).length && !S.tienda) return p._hs;
    var r = esHomeSportCalc(p);
    if (!Object.keys(S.fx.tienda || {}).length && !S.tienda) p._hs = r;
    return r;
  }
  function esHomeSportCalc(p) {
    if (!p.imagen || esMarcaClasica(p.marca) || RX_FUERA_RUBRO.test(norm(p.nombre))) return false;
    if (HOME_MARCAS.indexOf(p.marca) !== -1) return true;
    return ofertasVisibles(p).some(function (o) { return HOME_TIENDAS.indexOf(o.tienda) !== -1; }) &&
      !(window.RadarClasif && p._cp === 'Moda' && /zapato|vestido|blazer|camisa de vestir|saco|mocasin/i.test(norm(p.nombre)));
  }
  var HC_CHIPS = [
    { id: 'todo', t: 'Todo', f: {} }, { id: 'zap', t: 'Zapatillas', i: '👟', f: { rubro: 'calzado' } }, { id: 'ropa', t: 'Indumentaria', i: '👕', f: { rubro: 'indumentaria' } },
    { id: 'o50', t: '50%+ OFF', i: '⚡', f: { off: 50 } }, { id: 'o70', t: '70%+ OFF', i: '🔥', f: { off: 70 } },
    { id: 'clas', t: 'Clásicos', i: '💎', f: { clasico: true } }, { id: 'b75', t: 'Menos de $75.000', i: '💵', f: { max: 75000 } },
    { id: 'ult', t: 'Últimos talles', f: { ultimos: true } }, { id: 'new', t: 'Nuevos drops', i: '✨', f: { drop: true } }
  ];
  function hcActual() { return HC_CHIPS.filter(function (c) { return c.id === S.hc; })[0] || HC_CHIPS[0]; }
  function renderChipsHome() {
    var box = $('quick'); if (!box) return;
    var maxPct = Math.max.apply(null, DATA.productos.map(maxOff).concat([0]));
    box.innerHTML = HC_CHIPS.map(function (c) { return '<button type="button" class="hc-chip" data-hc="' + c.id + '" aria-pressed="' + (S.hc === c.id) + '">' + (c.i ? '<span aria-hidden="true">' + c.i + '</span> ' : '') + esc(c.t) + '</button>'; }).join('');
    chipsFlechas();
  }
  /* Barra de píldoras deslizable: flechas ‹ › en PC, degradado donde hay más píldoras, swipe en celular */
  function chipsFlechas() {
    var el = $('quick'), w = $('quickWrap'); if (!el || !w) return;
    var izq = el.scrollLeft > 4, der = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    w.classList.toggle('can-left', izq); w.classList.toggle('can-right', der);
    $('quickPrev').hidden = !izq; $('quickNext').hidden = !der;
  }
  function eventosChipsFlechas() {
    var el = $('quick'); if (!el || !$('quickWrap')) return;
    var raf = 0, upd = function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; chipsFlechas(); }); };
    el.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd, { passive: true });
    $('quickPrev').addEventListener('click', function () { el.scrollBy({ left: -Math.max(160, el.clientWidth * 0.7), behavior: 'smooth' }); });
    $('quickNext').addEventListener('click', function () { el.scrollBy({ left: Math.max(160, el.clientWidth * 0.7), behavior: 'smooth' }); });
    // rueda vertical del mouse sobre la barra -> desplazamiento horizontal
    el.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    upd();
  }
  /* ---------- Vidriera del inicio (pestaña "Todo" sin filtros) ----------
     Intercala zapatillas e indumentaria (Z, I, Z, I…), prioriza buen descuento, varios talles, varias fotos
     y marcas principales, evita repetir marca/modelo/tipo seguidos y deja los botines fuera de los primeros 20
     (después, como mucho 1 cada 12). Los botines siguen completos en Futbol, filtros y buscador. */
  var MARCAS_TOP = ['Nike', 'Adidas', 'Jordan', 'Asics', 'Under Armour', 'Puma', 'New Balance', 'Converse', 'Vans', 'Reebok'];
  var IND_VIDRIERA = /remera|buzo|campera|conjunto|short|pantal|jogger|calza|chomba|musculosa|bermuda|top|camiseta|hoodie|canguro|sweat|polera|chaleco/;
  function esBotin(p) { return p.categoria === 'Botines' || (p._t && p._t['cal:botines']) || /(^|[^a-z])botin(es)?([^a-z]|$)/.test(norm(p.nombre)); }
  function tallesDisp(p) { var t = {}; ofertasVisibles(p).forEach(function (o) { (o.talles_disponibles || []).forEach(function (x) { t[x] = 1; }); }); return Object.keys(t).length; }
  function puntajeVidriera(p) {
    var off = (mejorOferta(p) || {}).off || 0, t = tallesDisp(p), fotos = (p.imagenes || []).length;
    var s = Math.min(off, 70) + (off >= 30 ? 15 : off >= 25 ? 8 : -20);
    s += Math.min(t, 6) * 3 - (t === 1 ? 12 : 0) - (t === 0 ? 4 : 0);
    s += fotos >= 3 ? 8 : fotos === 2 ? 5 : 0;
    s += MARCAS_TOP.indexOf(p.marca) !== -1 ? 14 : (p.marca === 'Otras' ? -18 : 0);
    s += ofertasVisibles(p).length > 1 ? 5 : 0;
    return s;
  }
  function modeloClave(p) { return norm(p.nombre).replace(norm(p.marca), '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2; }).slice(0, 3).join(' '); }
  function ordenVidriera(lista, n) {
    var zap = [], ind = [], bot = [], otros = [];
    lista.forEach(function (p) {
      var offVis = (mejorOferta(p) || {}).off || 0;   // el % que muestra la tarjeta (tienda más barata)
      if (!p.imagen || offVis < 25) { otros.push(p); return; }   // vidriera: 25% OFF o más
      p._pv = puntajeVidriera(p);
      if (esBotin(p)) bot.push(p);
      else if (p.rubro === 'calzado') zap.push(p);
      else if (p.rubro === 'indumentaria' && IND_VIDRIERA.test(norm(p.nombre + ' ' + p.categoria))) ind.push(p);
      else otros.push(p);
    });
    [zap, ind, bot].forEach(function (b) { b.sort(function (x, y) { return y._pv - x._pv; }); });
    var out = [], usados = {}, modelos = {}, ultCat = { z: '', i: '' };
    function tomar(bucket, tipo) {
      var mejor = null, mv = -1e9, ult = out.slice(-3).map(function (p) { return p.marca; });
      for (var k = 0; k < bucket.length && k < 80; k++) {
        var p = bucket[k]; if (usados[p.id] || modelos[modeloClave(p)]) continue;
        var veces = out.filter(function (q) { return q.marca === p.marca; }).length;
        var v = p._pv - veces * 9 - (ult.indexOf(p.marca) !== -1 ? 18 : 0) - (out.length && out[out.length - 1].marca === p.marca ? 30 : 0) - (ultCat[tipo] === p.categoria ? 10 : 0);
        if (v > mv) { mv = v; mejor = p; }
      }
      if (mejor) { usados[mejor.id] = 1; modelos[modeloClave(mejor)] = 1; ultCat[tipo] = mejor.categoria; out.push(mejor); }
      return mejor;
    }
    var tope = Math.max(n, 24);
    for (var i = 0; out.length < tope && i < tope * 3; i++) {
      var pos = out.length;
      if (pos >= 20 && pos % 12 === 0 && bot.length && tomar(bot, 'b')) continue;   // máx. 1 botín cada 12, después del puesto 20
      var tipo = pos % 2 === 0 ? 'z' : 'i';
      if (!tomar(tipo === 'z' ? zap : ind, tipo) && !tomar(tipo === 'z' ? ind : zap, tipo === 'z' ? 'i' : 'z')) break;
    }
    return out.concat(lista.filter(function (p) { return !usados[p.id]; }));
  }
  function cantHome() { var w = window.innerWidth; return w < 700 ? 10 : w < 1200 ? 12 : 16; }
  function renderHomeGrid() {
    var g = $('homeGrid'); if (!g) return;
    var c = hcActual();
    var srt = S.sort || 'relevantes';
    var l = ordenar(DATA.productos.filter(function (p) { return ofertasVisibles(p).length && esHomeSport(p) && cumple(p, c.f) && cumple(p, { cat: S.cat, rubro: S.rubro, marca: S.marca }); }), srt);
    if (c.id === 'todo' && !S.cat && !S.rubro && !S.marca && srt === 'relevantes') l = ordenVidriera(l, cantHome());
    if ($('hcSort')) $('hcSort').value = srt;
    $('hcCount').textContent = '🔥 ' + l.length.toLocaleString('es-AR') + (l.length === 1 ? ' producto rebajado' : ' productos rebajados') + (c.id !== 'todo' ? ' · ' + c.t : '');
    cardPrio = esMovil() ? 2 : 4;   // primera fila visible
    g.innerHTML = l.length ? l.slice(0, cantHome()).map(function (p, i) { return htmlCard(p, i); }).join('') : '<div class="empty">No hay ofertas con este filtro hoy.</div>';
    cardPrio = 0;
    $('btnVerTodo').textContent = 'Ver las ' + l.length + ' ofertas con filtros →';
    $('btnVerTodo').hidden = !l.length;
  }
  /* ---------- v48 · Logos en "Tiendas deportivas" y "Marcas deportivas" ----------
     Tiendas: archivos que sube el dueño en assets/tiendas/{slug}.svg (o .png). Marcas: Simple Icons (CDN)
     o assets/logos/{slug}.svg. Si un logo no carga, queda el nombre en texto (nunca un ícono roto). */
  var SI_MARCAS = { 'Nike': 'nike', 'Adidas': 'adidas', 'Puma': 'puma', 'Reebok': 'reebok', 'Asics': 'asics', 'Under Armour': 'underarmour',
    'Jordan': 'jordan', 'New Balance': 'newbalance', 'Fila': 'fila', 'Saucony': 'saucony', 'Kappa': 'kappa', 'Converse': 'converse', 'Vans': 'vans' };
  var LOGOS_LOCALES = { 'Topper': 'assets/logos/topper', 'Lotto': 'assets/logos/lotto' };
  // Logos que subió el dueño, procesados en versión blanca y negra: assets/logos/{slug}-blanco.png / -negro.png
  var LOGOS_PNG = { 'Nike': 'nike', 'Adidas': 'adidas', 'Puma': 'puma', 'Reebok': 'reebok', 'Asics': 'asics', 'Under Armour': 'underarmour',
    'Jordan': 'jordan', 'Fila': 'fila', 'Saucony': 'saucony', 'Kappa': 'kappa', 'Lotto': 'lotto' };
  function slugTienda(id) { return String(id).replace(/-(ar|ml)$/, '').replace(/[^a-z0-9]/g, ''); }
  function logoTiendaTag(id, nombre) {
    var base = 'assets/tiendas/' + slugTienda(id);
    return '<img class="tlogo" src="' + base + '.svg" data-alt-src="' + base + '.webp ' + base + '.png" width="115" height="22" alt="' + esc(nombre) + '" loading="lazy" decoding="async" onload="rfLogoOk(this)" onerror="rfLogoFalla(this)" />';
  }
  function logoMarcaTag(m) {
    if (LOGOS_PNG[m]) return '<img class="mlogo" data-png="assets/logos/' + LOGOS_PNG[m] + '" alt="' + esc(m) + '" height="28" loading="lazy" decoding="async" />';
    if (LOGOS_LOCALES[m]) return '<img class="mlogo" data-src-l="' + LOGOS_LOCALES[m] + '.svg" data-alt-src="' + LOGOS_LOCALES[m] + '.png" alt="' + esc(m) + '" />';
    if (SI_MARCAS[m]) return '<img class="mlogo" data-si="' + SI_MARCAS[m] + '" alt="' + esc(m) + '" height="28" loading="lazy" decoding="async" />';
    return '';
  }
  window.rfLogoOk = function (img) { img.parentNode.classList.add('logo-ok'); };
  window.rfLogoFalla = function (img) {
    var alt = (img.getAttribute('data-alt-src') || '').split(' ').filter(Boolean);
    if (alt.length) { if (alt.length > 1) img.setAttribute('data-alt-src', alt.slice(1).join(' ')); else img.removeAttribute('data-alt-src'); img.src = alt[0]; return; }
    var p = img.parentNode; if (p) p.classList.remove('logo-ok'); img.remove();
  };
  // Pone el color del logo según el fondo real de cada tarjeta: oscuro → blanco, claro → negro tinta
  function pintarLogosMarcas(root) {
    (root || document).querySelectorAll('img.mlogo:not([src])').forEach(function (img) {
      var t = img.closest('.tile'), bg = t ? getComputedStyle(t).backgroundColor : '', m = /(\d+),\s*(\d+),\s*(\d+)/.exec(bg);
      var lum = m ? (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) : 0, oscuro = lum < 140;
      img.onload = function () { rfLogoOk(img); }; img.onerror = function () { rfLogoFalla(img); };
      if (img.getAttribute('data-png')) img.src = img.getAttribute('data-png') + (oscuro ? '-blanco.webp' : '-negro.webp');
      else if (img.getAttribute('data-si')) img.src = 'https://cdn.simpleicons.org/' + img.getAttribute('data-si') + '/' + (oscuro ? 'FFFFFF' : '111111');
      else { img.src = img.getAttribute('data-src-l'); if (oscuro) img.classList.add('invertir'); }
    });
  }
  function htmlTiendasHome() {
    var c = {};
    DATA.productos.forEach(function (p) { if (!esHomeSport(p)) return; ofertasVisibles(p).forEach(function (o) { c[o.tienda] = (c[o.tienda] || 0) + 1; }); });
    var ids = HOME_TIENDAS_DEST.filter(function (id) { return DATA.tiendas[id] && c[id]; });
    if (!ids.length) return '';
    var subDS = '';
    if (c.digitalsport) {
      var cps = (window.RadarClasif && window.RadarClasif.CAT_PRINCIPALES) || ['Running', 'Training', 'Futbol', 'Moda'];
      var cc = {}; DATA.productos.forEach(function (p) { if (esHomeSport(p) && ofertasVisibles(p).some(function (o) { return o.tienda === 'digitalsport'; })) cc[p._cp] = (cc[p._cp] || 0) + 1; });
      subDS = '<div class="sub-tiendas"><span>Digital Sport por sección:</span>' + cps.filter(function (k) { return cc[k]; }).map(function (k) {
        return '<button type="button" class="hc-chip" data-htienda="digitalsport" data-hcp="' + esc(k) + '">' + esc(k) + ' <small>' + cc[k] + '</small></button>'; }).join('') + '</div>';
    }
    return '<section class="sec sec-tiendas"><div class="sec-head"><h2>Tiendas deportivas</h2><p>Entrá directo a las ofertas de cada tienda</p></div>' +
      '<div class="tiendas-grid">' + ids.map(function (id) {
        var nom = DATA.tiendas[id].nombre.replace(/ Argentina$| AR$/, '');
        return '<button class="tienda-tile" type="button" data-htienda="' + esc(id) + '" aria-label="' + esc(nom) + ', ' + c[id] + ' ofertas">' + logoTiendaTag(id, nom) + '<b>' + esc(nom) + '</b><small>' + c[id] + (c[id] === 1 ? ' oferta' : ' ofertas') + '</small></button>';
      }).join('') + '</div>' + subDS + '</section>';
  }
  /* ---------- v44 · Bloque editorial (bento), tira de marcas y contador de la franja ---------- */
  var MARCAS_TIRA = ['Nike', 'Adidas', 'Puma', 'New Balance', 'Asics', 'Converse', 'Vans', 'Under Armour'];
  function renderTira() {
    var box = $('brandStrip'); if (!box) return;
    var c = {}; DATA.productos.forEach(function (p) { if (maxOff(p) > 0) c[p.marca] = (c[p.marca] || 0) + 1; });
    box.innerHTML = MARCAS_TIRA.filter(function (m) { return c[m]; }).map(function (m) {
      return '<button type="button" class="brand-b" data-hmarca="' + esc(m) + '" aria-pressed="' + (S.marca === m) + '"><b>' + esc(m) + '</b><small>' + c[m] + '</small></button>';
    }).join('');
  }
  function contarFranja() {
    var n = DATA.productos.filter(function (p) { return maxOff(p) > 0; }).length.toLocaleString('es-AR');
    document.querySelectorAll('[data-strip-n]').forEach(function (b) { b.textContent = n; });
  }
  function renderBento() {
    // 1) Bombas del día: hasta X% OFF real entre zapatillas y ropa de marcas top + 3 fotos recortadas
    var top = elegirHero(12).filter(function (p) { return p.rubro === 'calzado'; });
    if (top.length < 3) top = elegirHero(12);
    var hasta = Math.max.apply(null, DATA.productos.filter(function (p) { return esHomeSport(p) && p.marca in HERO_MARCAS; }).map(function (p) { return (mejorOferta(p) || {}).off || 0; }).filter(function (x) { return x <= 85; }).concat([0]));
    $('btHasta').textContent = 'hasta ' + hasta + '% OFF';
    if ($('btHeroImg')) $('btHeroImg').innerHTML = top.slice(0, 3).map(function (p, i) {
      return '<button type="button" class="bt-shoe s' + i + '" data-open="' + esc(p.id) + '" tabindex="-1"><img src="' + esc(safeUrl(p.imagen)) + '" alt="" loading="' + (i ? 'lazy' : 'eager') + '" onerror="this.parentNode.remove()" /><span>' + ((mejorOferta(p) || {}).off || 0) + '% OFF</span></button>';
    }).join('');
    // 2) Radar bancario: reintegros del día (promos_bancos.json) o, si no hay, las cuotas sin interés de las tiendas
    var sig = diaSiguiente(hoy), rHoy = reintegrosDia(hoy), rSig = reintegrosDia(sig.id);
    var fin = (PROMOS.financiacion || []).filter(function (f) { return vigente(f) && pCuotas(f) > 0 && DATA.tiendas[f.tienda]; });
    var maxC = Math.max.apply(null, fin.map(pCuotas).concat([0]));
    var ents = {}, titulo;
    if (rHoy.length) {
      rHoy.forEach(function (p) { ents[p.entidad] = 1; });
      var best = rHoy.slice().sort(function (a, b) { return pPct(b) - pPct(a); })[0];
      titulo = diaNombre(hoy) + ': hasta ' + pPct(best) + '% de reintegro';
    } else {
      fin.forEach(function (f) { (f.entidades || []).forEach(function (e) { if (e !== '*' && entidad(e)) ents[e] = 1; }); });
      var cs = fin.filter(function (f) { return !f.minimo_compra && (f.entidades || ['*']).indexOf('*') > -1; }).map(pCuotas).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
      titulo = diaNombre(hoy) + ': ' + (cs.length > 1 ? cs.slice(0, 2).join(' y ') : (cs[0] || maxC)) + ' cuotas sin interés';
    }
    var sigTxt = rSig.length ? 'Mañana: ' + sig.n.toLowerCase() + ' de reintegros' : 'Mañana: ' + sig.n.toLowerCase() + ' · ver promos';
    if ($('btBank')) $('btBank').innerHTML = '<p class="bk-k"><span aria-hidden="true">⚡</span> Radar bancario de hoy</p>' +
      '<p class="bt-state">' + esc(titulo) + '</p>' +
      '<p class="bt-mini bk-sec">' + (rHoy.length ? esc(rHoy.map(function (p) { return entNombre(p.entidad) + ' ' + pPct(p) + '%'; }).join(' · ')) : 'En tiendas oficiales, todos los días' + (maxC ? ' (hasta ' + maxC + ' cuotas)' : '')) + '</p>' +
      '<div class="bt-badges">' + Object.keys(ents).slice(0, 6).map(function (e) { return '<span class="bank-b">' + esc(entNombre(e).replace(/^Banco /, '')) + '</span>'; }).join('') + '</div>' +
      '<button type="button" class="bt-next-day" data-dia-ir="' + sig.id + '"><span aria-hidden="true">📅</span> ' + esc(sigTxt) + '</button>';
    // 3) Últimos pares: zapatillas de marcas top con 1 o 2 talles con stock
    function ult(marcas) {
      return DATA.productos.filter(function (p) { var t = tallesDisp(p); return p.rubro === 'calzado' && p.imagen && marcas.indexOf(p.marca) > -1 && t >= 1 && t <= 2 && maxOff(p) > 0 && !esBotin(p); })
        .sort(function (a, b) { return maxOff(b) - maxOff(a); });
    }
    var l = ult(['Nike', 'Adidas', 'New Balance', 'Jordan']);
    if (l.length < 3) l = l.concat(ult(MARCAS_TOP).filter(function (p) { return l.indexOf(p) === -1; }));
    if (!$('btRail')) return;
    $('btRail').innerHTML = l.slice(0, 9).map(function (p) {
      var m = mejorOferta(p), t = []; ofertasVisibles(p).forEach(function (o) { (o.talles_disponibles || []).forEach(function (x) { if (t.indexOf(x) === -1) t.push(x); }); });
      return '<button type="button" class="bt-pair" data-open="' + esc(p.id) + '" title="' + esc(p.nombre) + '"><span class="bt-pimg"><img src="' + esc(safeUrl(p.imagen)) + '" alt="' + esc(p.nombre) + '" loading="lazy" /></span>' +
        '<b>' + $$(m.precio) + '</b><small>Talle ' + esc(t.sort(ordenTalle).join(' · ')) + '</small></button>';
    }).join('') || '<p class="bt-mini">Hoy no hay pares con stock crítico.</p>';
    $('btNext').hidden = l.length <= 3;
  }
  function renderHome() {
    renderHomeGrid(); renderBento(); renderTira();
    var html = '';
    SECCIONES.forEach(function (sec) {
      if (sec.tipo === 'ad') { html += htmlAd('infeed', 'ad-slot-infeed'); return; }
      if (sec.tipo === 'tiendas') { html += htmlTiendasHome(); return; }
      if (sec.tipo === 'marcas') {
        var c = {}; DATA.productos.forEach(function (p) { if (p.marca && HOME_MARCAS.indexOf(p.marca) !== -1 && esHomeSport(p)) c[p.marca] = (c[p.marca] || 0) + 1; });
        var ms = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 12);
        html += '<section class="sec"><div class="sec-head"><h2>Marcas deportivas</h2><p>Elegí tu marca y compará entre tiendas</p></div><div class="tiles">' +
          ms.map(function (m) { return '<button class="tile tile-marca" type="button" data-hmarca="' + esc(m) + '" aria-label="' + esc(m) + ', ' + c[m] + ' productos">' + logoMarcaTag(m) + '<b>' + esc(m) + '</b><small>' + c[m] + ' productos</small></button>'; }).join('') + '</div></section>';
        return;
      }
      if (sec.tipo === 'rubros') {
        html += '<section class="sec"><div class="sec-head"><h2>Por categoría</h2></div><div class="cats3">' + RUBROS.map(function (r) {
          var ps = DATA.productos.filter(function (p) { return p.rubro === r.id && esHomeSport(p); });
          var img = (ordenar(ps.filter(function (p) { return p.imagen; }), 'off')[0] || {}).imagen;
          return '<button class="tile' + (img ? ' has-img' : '') + '" type="button" data-rubro="' + r.id + '">' + (img ? imgTag(img, '') : '') + '<b>' + esc(r.n) + '</b><small>' + ps.length + ' productos</small></button>';
        }).join('') + '</div></section>';
        return;
      }
      html += filaHtml(sec);
    });
    $('homeBody').innerHTML = html + htmlInfoHome();
    pintarLogosMarcas($('homeBody'));
    montarAds($('homeBody'));
  }

  /* ---------- 11. LISTADO ---------- */
  function renderChips(lista) {
    var box = $('qchips'); if (!box) return;
    box.innerHTML = ''; box.hidden = true; S.linea = ''; return;   // fila de chips de modelos quitada
    var c = {};
    lista.forEach(function (p) { if (p._linea) c[p._linea] = (c[p._linea] || 0) + 1; });
    var ls = Object.keys(c).filter(function (k) { return c[k] > 1 || k === S.linea; }).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); }).slice(0, 14);
    if (S.linea && ls.indexOf(S.linea) === -1) ls.unshift(S.linea);
    if (ls.length < 2 && !S.linea) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<button type="button" class="qchip" data-linea="" aria-pressed="' + !S.linea + '">Todo</button>' + ls.map(function (k) {
      return '<button type="button" class="qchip" data-linea="' + esc(k) + '" aria-pressed="' + (S.linea === k) + '">' + esc(k) + ' <small>' + (c[k] || 0) + '</small></button>';
    }).join('');
  }
  // Cantidad de filtros activos (para el botón "Filtrar (n)" del celular)
  function contarFiltros() {
    var n = 0;
    Object.keys(S.fx || {}).forEach(function (k) { n += Object.keys(S.fx[k]).length; });
    n += Object.keys(S.colores || {}).length;
    if (S.pmin || S.pmax) n++;
    ['multi', 'sale', 'conPromo', 'soloMin', 'otroDia'].forEach(function (k) { if (S[k]) n++; });
    if (S.offMin > 0) n++;
    if (S.tienda) n++;
    if (S.marca) n++;
    if (S.cat) n++;
    if (S.rubro) n++;
    if (S.talle) n++;
    return n;
  }
  function syncBtnFiltros() {
    var b = $('btnFiltros'); if (!b) return;
    var movil = esMovil(), n = contarFiltros();
    var abierto = movil ? $('filters').classList.contains('open') : S.filtrosVisibles;
    b.setAttribute('aria-expanded', abierto);
    $('btnFiltrosTxt').innerHTML = movil ? 'Filtros' + (n ? ' <b class="f-cnt">' + n + '</b>' : '') : (abierto ? 'Ocultar filtros' : 'Mostrar filtros');
  }
  /* ---------- Menú lateral (3 rayas) en celular: navegación por niveles ---------- */
  var SM_TIPOS = {
    calzado: [['cal:urbanas', 'Zapatillas urbanas'], ['cal:running', 'Running'], ['cal:training', 'Training'], ['cal:botines', 'Botines'], ['cal:ojotas', 'Ojotas y sandalias']],
    indumentaria: [['ind:remeras', 'Remeras'], ['ind:chombas', 'Chombas'], ['ind:buzos', 'Buzos'], ['ind:camperas', 'Camperas'], ['ind:pantalones', 'Pantalones'], ['ind:shorts', 'Shorts'], ['ind:calzas', 'Calzas'], ['ind:conjuntos', 'Conjuntos']],
    accesorios: [['acc:mochilas', 'Mochilas y bolsos'], ['acc:gorras', 'Gorras'], ['acc:medias', 'Medias'], ['acc:otros', 'Otros accesorios']]
  };
  var SM_RUBROS = [['calzado', 'Calzado'], ['indumentaria', 'Indumentaria'], ['accesorios', 'Accesorios']];
  var smPila = [];
  var smMemo = {};
  function smCuenta(f) {
    var k = JSON.stringify([f.gen, f.rubro, f.tag, f.cp, f.marca, f.tienda]);
    if (smMemo[k] != null) return smMemo[k];
    return (smMemo[k] = DATA.productos.filter(function (p) {
      return (!f.gen || p.genero === f.gen) && (!f.rubro || p.rubro === f.rubro) && (!f.tag || (p._t && p._t[f.tag])) &&
        (!f.cp || p._cp === f.cp) && (!f.marca || p.marca === f.marca) && (!f.tienda || p.ofertas.some(function (o) { return o.tienda === f.tienda; }));
    }).length);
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
    var scr = false, pendS = false;
    window.addEventListener('scroll', function () {
      if (pendS) return; pendS = true;
      requestAnimationFrame(function () { pendS = false; var s = window.scrollY > 60; if (s !== scr) { scr = s; document.body.classList.toggle('scrolled', s); } });
    }, { passive: true });
  }
  /* ---------- Filtros en celular: panel a pantalla completa ---------- */
  function abrirDrawer() {
    var f = $('filters'); if (!f) return;
    montarDrawer();
    f.classList.add('open'); document.body.classList.add('drawer-open');
    f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    syncBtnFiltros(); actualizarDrawer();
    var c = $('drwClose'); if (c) c.focus();
  }
  function cerrarDrawer() {
    var f = $('filters'); if (!f) return;
    f.classList.remove('open'); document.body.classList.remove('drawer-open');
    f.removeAttribute('role'); f.removeAttribute('aria-modal');
    syncBtnFiltros();
  }
  function actualizarDrawer() {
    var b = $('drwAplicar'); if (!b) return;
    var n = filtrar().length;
    b.textContent = 'Ver ' + n.toLocaleString('es-AR') + (n === 1 ? ' resultado' : ' resultados');
    b.setAttribute('aria-label', 'Aplicar filtros y ver ' + n + ' resultados');
  }
  var _payHome = null;
  function montarDrawer() {
    var f = $('filters'); if (!f || $('drwHead')) return;
    var h = document.createElement('div'); h.className = 'drw-head'; h.id = 'drwHead';
    h.innerHTML = '<b>Filtros</b><button type="button" id="drwClose" class="drw-x" aria-label="Cerrar filtros">✕</button>';
    f.insertBefore(h, f.firstChild);
    var pay = document.createElement('details'); pay.className = 'acc drw-pay'; pay.id = 'drwPay';
    pay.innerHTML = '<summary>Promos bancarias</summary><div class="drw-pay-in" id="drwPayIn"></div>';
    $('fBody').insertBefore(pay, $('fBody').children[2] || null);
    var ft = document.createElement('div'); ft.className = 'drw-foot'; ft.id = 'drwFoot';
    ft.innerHTML = '<button type="button" class="btn" id="drwLimpiar">Limpiar</button><button type="button" class="btn btn-go" id="drwAplicar">Aplicar filtros</button>';
    f.appendChild(ft);
    $('drwClose').addEventListener('click', cerrarDrawer);
    $('drwAplicar').addEventListener('click', function () { cerrarDrawer(); var g = $('grid'); if (g) window.scrollTo({ top: Math.max(0, g.getBoundingClientRect().top + window.scrollY - 70), behavior: 'smooth' }); });
    $('drwLimpiar').addEventListener('click', function () { $('btnReset').click(); actualizarDrawer(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) cerrarDrawer(); });
    ubicarPagos();
  }
  // En celular, "Banco / tarjeta", "Día" y "Con promo de mi banco" viven dentro del panel de filtros
  function ubicarPagos() {
    var dst = $('drwPayIn'); if (!dst) return;
    var ent = $('selEntidad'), dia = $('selDia'), tg = document.querySelector('.tg-banco');
    var lEnt = ent && ent.closest('label'), lDia = dia && dia.closest('label');
    if (!_payHome && lEnt) _payHome = { ent: lEnt, dia: lDia, tg: tg, pEnt: lEnt.parentNode, nEnt: lEnt.nextSibling, pTg: tg && tg.parentNode, nTg: tg && tg.nextSibling };
    if (!_payHome) return;
    if (esMovil()) {
      if (_payHome.ent.parentNode !== dst) { dst.appendChild(_payHome.ent); if (_payHome.dia) dst.appendChild(_payHome.dia); if (_payHome.tg) dst.appendChild(_payHome.tg); }
    } else if (_payHome.ent.parentNode === dst) {
      _payHome.pEnt.insertBefore(_payHome.ent, _payHome.nEnt); if (_payHome.dia) _payHome.pEnt.insertBefore(_payHome.dia, _payHome.ent.nextSibling);
      if (_payHome.tg) _payHome.pTg.insertBefore(_payHome.tg, _payHome.nTg);
    }
  }
  function renderGrid() {
    syncBtnFiltros();
    if (document.body.classList.contains('drawer-open')) setTimeout(actualizarDrawer, 0);
    var linea = S.linea; S.linea = ''; var sinLinea = filtrar(); S.linea = linea;
    renderChips(sinLinea);
    var l = linea ? sinLinea.filter(function (p) { return p._linea === linea; }) : sinLinea;
    $('resTitle').textContent = (S.soloFavs ? 'Tus favoritos' : (S.q ? 'Resultados para “' + S.q + '”' : S.titulo)) + (S.linea ? ' · ' + S.linea : '');
    $('resCount').textContent = l.length + (l.length === 1 ? ' resultado' : ' resultados') + (S.talle ? ' · talle ' + S.talle + ' disponible' : '');
    if ($('crumbAct')) $('crumbAct').textContent = $('resTitle').textContent;
    renderPromoBar(); syncSidebar();
    if (!l.length) { $('grid').innerHTML = '<div class="empty">No hay productos con estos filtros.</div>'; return; }
    var movil = esMovil(), cols = movil ? 2 : colsCache();
    var cada = movil ? CONFIG.AD_MOVIL_CADA : cols * CONFIG.AD_FILAS_INFEED;
    // Render progresivo: primero un lote; el resto se agrega al acercarse al final (o con "Ver más")
    GR.lista = l; GR.n = 0; GR.cada = cada; GR.lote = loteGrid(cols, movil);
    $('grid').innerHTML = '';
    agregarLote();
    var filas = Math.ceil(l.length / Math.max(1, cols));
    renderLateral(!movil && filas > CONFIG.AD_FILAS_2DO_LATERAL);
    gridLayout = { movil: movil, cols: movil ? 1 : cols };
  }
  var gridLayout = { movil: null, cols: 0 };
  /* ---------- Render progresivo del catálogo ---------- */
  var GR = { lista: [], n: 0, cada: 6, lote: 24 }, grObs = null, colsMemo = { w: 0, c: 3 };
  function colsCache() {   // columnas reales de la grilla, medidas una vez por ancho de ventana (medir obliga al navegador a acomodar todo)
    if (colsMemo.w !== window.innerWidth || !colsMemo.c) { colsMemo = { w: window.innerWidth, c: columnasGrid() }; }
    return colsMemo.c;
  }
  function loteGrid(cols, movil) { var c = Math.max(cols, 1); return movil ? 12 : c * Math.ceil(24 / c); }   // celular: 12 · PC: 24 (filas completas)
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
  window.addEventListener('resize', function () { var n = cantHome(); if (S.vista === 'home' && n !== hcAncho && DATA.productos.length) { hcAncho = n; renderHomeGrid(); } });
  function esMovil() { return window.innerWidth < CONFIG.BP_MOVIL; }
  function columnasGrid() {
    var g = $('grid'); if (!g || !g.offsetParent) return 4;
    var t = getComputedStyle(g).gridTemplateColumns; return t && t !== 'none' ? t.split(' ').filter(Boolean).length : 1;
  }
  // Columna lateral: 1 espacio sticky (300x600) o 2 tramos con su propio sticky cuando el catálogo es largo
  function renderLateral(dos) {
    var a = $('sideAds'); if (!a) return;
    if (esMovil()) { a.innerHTML = ''; return; }
    var actual = a.getAttribute('data-n');
    if (actual === (dos ? '2' : '1')) return;
    a.setAttribute('data-n', dos ? '2' : '1');
    a.innerHTML = '<div class="side-seg">' + htmlAd('side', 'ad-slot-sidebar') + '</div>' + (dos ? '<div class="side-seg">' + htmlAd('side2', 'ad-slot-sidebar ad-slot-sidebar--2') + '</div>' : '');
    montarAds(a);
  }
  function render() { if (fichaAbierta()) catalogoSucio = true; if (S.vista === 'home') renderHome(); else renderGrid(); }
  function irListado(o) {
    o = o || {};
    if (fichaAbierta()) { cerrarFicha(true); }
    S.vista = 'list'; S.extra = o.extra || null; S.titulo = o.titulo || S.titulo || 'Productos'; S.linea = o.linea || '';
    if (o.sort) { S.sort = o.sort === 'tiendas' ? 'relevantes' : o.sort; $('sort').value = S.sort; }
    $('viewHome').hidden = true; $('viewList').hidden = false;
    marcarMenu(); renderGrid();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function irInicio() {
    limpiarFacetas();
    if (fichaAbierta()) { cerrarFicha(true); }
    S.vista = 'home'; S.q = ''; $('q').value = ''; S.extra = null; S.soloFavs = false; S.cat = S.rubro = S.marca = S.gen = ''; sincGen();
    $('btnFavs').setAttribute('aria-pressed', 'false');
    syncToolbar();
    $('viewList').hidden = true; $('viewHome').hidden = false;
    marcarMenu(); renderHome(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- 12. FICHA DE PRODUCTO ---------- */
  var F = { id: null, talle: '', img: 0, ent: '', dia: hoy, rango: 90, desde: '', hasta: '' };
  /* Página de producto: ruta propia #p=ID (se puede compartir, y "atrás" vuelve al catálogo) */
  var TITULO_BASE = document.title, fichaScroll = 0, fichaPush = false, fichaAncla = null, cardsQuietas = false, catalogoSucio = false;
  // la capa de la ficha empieza justo debajo del encabezado fijo, así el buscador y el menú siguen visibles
  function ubicarCapa() {
    var capa = $('fichaCapa'); if (!capa) return;
    var b = 0;   // la barra fija más baja que esté visible arriba (encabezado en PC, barra del celular)
    [document.querySelector('header.top'), $('mbar'), document.querySelector('nav.menu')].forEach(function (el) {
      if (!el || getComputedStyle(el).display === 'none') return;
      var r = el.getBoundingClientRect(); if (r.height && r.bottom > 0) b = Math.max(b, Math.round(r.bottom));
    });
    capa.style.top = b + 'px';
  }
  window.addEventListener('resize', function () { if (fichaAbierta()) ubicarCapa(); }, { passive: true });
  // Con la ficha abierta, la página de atrás no se desplaza: queda una sola barra (la de la ficha). Al cerrar, todo vuelve donde estaba.
  var fondoY = 0;
  function bloquearFondo(si) {
    var h = document.documentElement;
    if (si) { if (!h.classList.contains('ficha-lock')) { fondoY = window.scrollY; h.classList.add('ficha-lock'); } }
    else if (h.classList.contains('ficha-lock')) { h.classList.remove('ficha-lock'); if (Math.abs(window.scrollY - fondoY) > 1) irA(fondoY); }
  }
  // la tarjeta que se tocó y a qué altura de la pantalla estaba: al volver se la deja en el mismo lugar aunque algo de arriba haya cambiado de alto
  function tarjetaVisible(id) {
    var vista = S.vista === 'home' ? $('viewHome') : $('viewList'); if (!vista) return null;
    var mejor = null, dist = 1e9, mid = window.innerHeight / 2;
    vista.querySelectorAll('[data-open="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]').forEach(function (el) {
      var r = el.getBoundingClientRect(); if (!r.height) return;
      var d = Math.abs(r.top + r.height / 2 - mid); if (d < dist) { dist = d; mejor = el; } });
    return mejor;
  }
  function anclaDe(id) { var el = tarjetaVisible(id); return el ? { id: id, top: el.getBoundingClientRect().top } : null; }
  function fichaAbierta() { return !$('ficha').hidden; }
  function abrirFicha(id, sinHash) {
    var p = BY_ID[id]; if (!p) return;
    if (!fichaAbierta()) { fichaScroll = window.scrollY; fichaAncla = anclaDe(id); }
    F = { id: id, talle: S.talle || '', img: 0, ent: S.entidad || '*', dia: S.dia, rango: 90, desde: '', hasta: '', anaOpen: false };
    if (chartInst) { chartInst.destroy(); chartInst = null; }
    // La ficha es una página dentro del flujo normal, debajo del encabezado (un solo scroll del navegador).
    // El catálogo no se borra: se oculta con CSS (.en-ficha) y al volver aparece intacto, en la misma posición.
    $('ficha').hidden = false;
    document.body.classList.add('en-ficha');
    cerrarTodos();
    renderFicha();
    document.title = p.nombre + ' · RadarFlash';
    irA(0);   // arriba de todo: encabezado completo + ruta + fotos
    if (!sinHash) { history.pushState({ p: id }, '', '#p=' + encodeURIComponent(id)); fichaPush = true; }
    if (store.alertas[id]) { store.alertas[id].visto = p.precio_min; guardarLocal(); }
  }
  function cerrarFicha(desdeRuta) {
    if (!fichaAbierta()) return;
    if (desdeRuta !== true && fichaPush && /#p=/.test(location.hash)) { history.back(); return; }   // el popstate vuelve a llamar acá
    if (chartInst) { chartInst.destroy(); chartInst = null; }
    // las tarjetas que ya estaban no repiten su animación de entrada al reaparecer (si no, se corren unos píxeles)
    document.querySelectorAll('#viewHome .card, #viewList .card').forEach(function (c) { c.classList.add('quieta'); });
    $('ficha').hidden = true; document.body.classList.remove('en-ficha');
    document.title = TITULO_BASE;
    if (/#p=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    fichaPush = false;
    var vistaOk = $('viewHome').hidden === (S.vista !== 'home') && $('viewList').hidden === (S.vista === 'home');
    if (!catalogoSucio && vistaOk) { volverA(fichaScroll); return; }   // el catálogo no cambió: reaparece igual y se vuelve a la misma posición
    catalogoSucio = false;
    $('viewHome').hidden = S.vista !== 'home'; $('viewList').hidden = S.vista === 'home';
    var lotes = GR.n;   // cuántos productos había cargados en el listado
    cardsQuietas = true;   // al volver, las tarjetas se dibujan sin la animación de entrada: todo tiene que quedar quieto
    render();
    // render() vuelve a cargar solo el primer lote: se recargan los que ya estaban para que la página tenga el mismo alto
    if (S.vista !== 'home') while (GR.n < lotes && GR.n < GR.lista.length) agregarLote();
    cardsQuietas = false;
    volverA(fichaScroll);
  }
  // Desplazamiento sin animación que funciona en todos los navegadores (Safari viejo no acepta behavior:'instant' y corta el código):
  // se apaga un momento el scroll-behavior:smooth del html y se usa scrollTo(x, y) clásico.
  function irA(y) {
    var h = document.documentElement, prev = h.style.scrollBehavior;
    h.style.scrollBehavior = 'auto'; void getComputedStyle(h).scrollBehavior;   // fuerza a aplicar el cambio antes de mover
    window.scrollTo(0, y); h.style.scrollBehavior = prev;
  }
  function volverA(y) {   // vuelve a la posición exacta, sin animación, y la reafirma cuando terminan de acomodarse las imágenes
    var ancla = fichaAncla;
    function ajustar() {
      if (fichaAbierta()) return;
      var el = ancla && tarjetaVisible(ancla.id);
      var destino = el ? window.scrollY + el.getBoundingClientRect().top - ancla.top : y;
      if (Math.abs(window.scrollY - destino) > 2) irA(destino);
    }
    irA(y); ajustar();
    requestAnimationFrame(ajustar); setTimeout(ajustar, 250);
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // la posición la maneja la web, no el navegador
  function similares(p) {
    var otros = DATA.productos.filter(function (q) { return q.id !== p.id && ofertasVisibles(q).length; });
    var misma = otros.filter(function (q) { return q.categoria === p.categoria && q.genero === p.genero; });
    var marca = otros.filter(function (q) { return q.marca === p.marca; });
    var lista = [], vistos = {};
    function sumar(l) { ordenar(l, 'off').forEach(function (q) { if (!vistos[q.id] && lista.length < 6) { vistos[q.id] = 1; lista.push(q); } }); }
    sumar(misma.filter(function (q) { return q.marca === p.marca; }));
    sumar(misma); sumar(marca); sumar(otros.filter(function (q) { return q.rubro === p.rubro; }));
    return lista;
  }
  /* Precio limpio: precio grande, antes tachado, % OFF y 2–3 líneas cortas de cuotas y promos */
  function htmlPrecioFicha(p, base, barata, cara, cuo) {
    var antes = barata.precio_lista && barata.precio_lista > barata.precio ? barata.precio_lista : 0;
    var off = antes ? Math.round((antes - barata.precio) / antes * 100) : 0;
    var h = '<div class="pp"><div class="pp-row"><b class="pp-now">' + $$(barata.precio) + '</b>' +
      (antes ? '<span class="pp-was"><s class="pp-old">' + $$(antes) + '</s><span class="pp-off">' + off + '% OFF</span></span>' : '') + '</div>' +
      '<p class="pp-store">Mejor precio en <b>' + esc(tiendaNombre(barata)) + '</b>' +
      (p.ofertas.length > 1 && cara.precio > barata.precio ? ' · hasta ' + $$(cara.precio) + ' en otras tiendas' : '') + '</p>';
    var lineas = [];
    if (cuo) lineas.push('<li><span class="pp-ic" aria-hidden="true">💳</span><span>Hasta <b>' + cuo.n + ' cuotas sin interés</b> de ' + $$(cuo.o.precio / cuo.n) + (cuo.o !== barata ? ' en ' + esc(tiendaNombre(cuo.o)) : '') + '</span></li>');
    var fin = htmlFormasPago(p, barata);
    if (fin) lineas.push('<li class="pp-fin-li">' + fin + '</li>');
    var r = mejorDelProducto(p, base, '*', hoy);
    if (r && r.reintegro > 0) lineas.push('<li><span class="pp-ic" aria-hidden="true">🏦</span><span>Hoy con <b>' + esc(entNombre(r.entidad)) + '</b>: ' + $$(r.final) + ' <small>(' + Math.round(r.reintegro / r.precio * 100) + '% de reintegro' + (r.verificado ? '' : ', a confirmar') + ')</small></span></li>');
    var cup = cuponesDe(barata.tienda)[0];
    if (cup) lineas.push('<li><span class="pp-ic" aria-hidden="true">🏷️</span><span>Cupón <b>' + esc(cup.codigo) + '</b> ' + esc(cup.descripcion || '') + ' <button type="button" class="btn-txt" data-copiar="' + esc(cup.codigo) + '">Copiar</button></span></li>');
    if (lineas.length) h += '<ul class="pp-lines">' + lineas.join('') + '</ul>';
    h += chipSenal(p, false);
    return h + '</div>';
  }
  /* Todas las formas de pago de la tienda más barata: 1 pago, cuotas de la tienda y cuotas de bancos */
  function htmlFormasPago(p, o) {
    var filas = [{ n: 1, t: '1 pago', monto: o.precio, sub: 'Transferencia, débito o crédito', ok: true }], vistos = {};
    financiacion(o.tienda).forEach(function (f) {
      var n = pCuotas(f); if (!n) return;
      var ents = f.entidades || ['*'];
      var sub = f.medios || (ents.indexOf('*') > -1 ? 'Todas las tarjetas bancarias' : ents.map(entNombre).join(', '));
      var k = n + '|' + sub; if (vistos[k]) return; vistos[k] = 1;
      filas.push({ n: n, t: n + ' cuotas sin interés', monto: o.precio / n, sub: sub, ok: o.precio >= (f.minimo_compra || 0), min: f.minimo_compra });
    });
    promosBanco().forEach(function (pr) {
      var n = pCuotas(pr); if (!n || !deTienda(pr, o.tienda) || pr.ejemplo) return;
      var sub = entNombre(pr.entidad) + ' · ' + diasTxt(pr.dias);
      var k = n + '|' + sub; if (vistos[k]) return; vistos[k] = 1;
      filas.push({ n: n, t: n + ' cuotas sin interés', monto: o.precio / n, sub: sub, ok: !pr.minimo_compra || o.precio >= pr.minimo_compra, min: pr.minimo_compra });
    });
    if (filas.length < 2) return '';
    filas.sort(function (a, b) { return (b.ok - a.ok) || a.n - b.n; });
    return '<details class="fin"><summary>Ver todas las formas de pago en ' + esc(tiendaNombre(o)) + '</summary><ul class="fin-list">' + filas.map(function (f) {
      return '<li class="' + (f.ok ? '' : 'no') + '"><div><b>' + esc(f.t) + '</b><small>' + esc(f.sub) + '</small></div>' +
        '<span class="fin-m">' + (f.ok ? (f.n > 1 ? '<b>' + $$(f.monto) + '</b><small>por cuota</small>' : '<b>' + $$(f.monto) + '</b>') : '<small>Desde ' + $$(f.min) + ' de compra</small>') + '</span></li>';
    }).join('') + '</ul></details>';
  }
  /* Talles: grilla de botones; disponibles, agotados (tachados) y el elegido */
  // PC: "qué tarjeta conviene hoy" para la tienda con mejor precio. Usa la misma lógica de promos que el resto de la web
  // (promoOferta con la mejor entidad del día): primero el mayor reintegro/descuento; si no hay, la mayor cantidad de cuotas.
  function htmlTarjetaHoy(p, o) {
    if (!o) return '';
    var tienda = esc(tiendaNombre(o));
    function etiqueta(r) {
      if (!r || !r.aplica) return null;
      var pr = r.promo, partes = [], chico = [];
      if (pr && r.reintegro > 0) {
        partes.push('<b>' + pPct(pr) + '% ' + (pr.tipo === 'descuento' ? 'OFF' : 'de reintegro') + '</b> · Pagás <b class="th-final">' + $$(r.final) + '</b>');
        if (pTope(pr) != null) chico.push('Tope ' + $$(pTope(pr)) + (pr.tope_periodo === 'mensual' ? ' por mes' : '') + (r.topeado ? ' (ya aplicado al cálculo)' : ''));
        if (r.cuotas) chico.push('+ ' + r.cuotas.n + ' cuotas sin interés');
      } else if (r.cuotas) {
        partes.push('<b>' + r.cuotas.n + ' cuotas sin interés</b> de <b class="th-final">' + $$(o.precio / r.cuotas.n) + '</b>');
        if (r.cuotas.de === 'tienda') chico.push('Financiación de la tienda');
      }
      if (!r.verificado) chico.push('Promo a confirmar');
      return { txt: partes.join(''), chico: chico.join(' · '), ent: r.entidad ? entNombre(r.entidad) : '' };
    }
    var r = promoOferta(o, p, '*', hoy), e = etiqueta(r);
    var link = '<button type="button" class="th-link" data-ver-ana>Ver todos los bancos y días →</button>';
    if (e) {
      return '<div class="tarjeta-hoy"><div class="th-k">' + (e.ent ? 'Conviene hoy con <span class="th-bank">' + esc(e.ent.replace(/^Banco /, '')) + '</span>' : 'Conviene hoy') +
        '<small>' + esc(diaNombre(hoy)) + ' · en ' + tienda + '</small></div>' +
        '<div class="th-v">' + e.txt + '</div>' + (e.chico ? '<div class="th-s">' + esc(e.chico) + '</div>' : '') + link + '</div>';
    }
    // Sin promo hoy: el mejor día de los próximos 6 (más ahorro; a igualdad, el más cercano)
    var i0 = DIAS.map(function (d) { return d.id; }).indexOf(hoy), mejor = null;
    for (var k = 1; k < 7; k++) {
      var d = DIAS[(i0 + k) % 7], rr = promoOferta(o, p, '*', d.id);
      if (!rr || !rr.aplica) continue;
      var val = rr.reintegro > 0 ? 1e9 + rr.reintegro : (rr.cuotas ? rr.cuotas.n : 0);
      if (!mejor || val > mejor.val) mejor = { d: d, r: rr, val: val };
    }
    var prox = '';
    if (mejor) {
      var pr = mejor.r.promo, ben = mejor.r.reintegro > 0 ? pPct(pr) + '% ' + (pr.tipo === 'descuento' ? 'OFF' : 'de reintegro') : mejor.r.cuotas.n + ' cuotas sin interés';
      prox = 'El <b>' + esc(mejor.d.n.toLowerCase()) + '</b> tenés <b>' + esc(ben) + '</b>' + (mejor.r.entidad ? ' con ' + esc(entNombre(mejor.r.entidad)) : '') +
        (mejor.r.reintegro > 0 ? ' · pagás ' + $$(mejor.r.final) : '');
    } else prox = 'No encontramos promos bancarias esta semana para ' + tienda + '.';
    return '<div class="tarjeta-hoy sin"><div class="th-k">Hoy sin promo bancaria<small>' + esc(diaNombre(hoy)) + ' · en ' + tienda + '</small></div>' +
      '<div class="th-v th-prox">' + prox + '</div>' + link + '</div>';
  }
  // Talles que corresponden al tipo de producto: calzado nunca muestra S/M/L/XL y la ropa nunca medios
  // números de calzado (40.5). Si la tienda trajo talles de otro tipo, se muestra "Consultar talles en tienda".
  var RE_TALLE_LETRA = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)(\s*\/\s*(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL))?$/i;
  function talleValido(t, p) {
    t = String(t == null ? '' : t).trim();
    if (!t) return false;
    if (p.rubro === 'calzado') return !RE_TALLE_LETRA.test(t);
    if (p.rubro === 'indumentaria') return !/^\d{2}[.,]5$/.test(t);
    return true;
  }
  function htmlTallesFicha(p) {
    var disp = {}, todos = [];
    p.ofertas.forEach(function (o) {
      (o.talles_disponibles || []).forEach(function (t) { if (!talleValido(t, p)) return; disp[t] = 1; if (todos.indexOf(t) === -1) todos.push(t); });
      (o.talles_agotados || []).forEach(function (t) { if (talleValido(t, p) && todos.indexOf(t) === -1) todos.push(t); });
    });
    if (!todos.length) return '<div class="tl"><div class="tl-head"><span>Talles</span></div><p class="tl-none">Consultar talles en tienda: esta publicación no informa talles. Revisalos en la página de la tienda antes de comprar.</p></div>';
    todos.sort(ordenTalle);
    return '<div class="tl"><div class="tl-head"><span>Elegí tu talle</span>' + (F.talle ? '<button type="button" class="btn-txt" data-talle="">Ver todos</button>' : '<small>Disponibles en al menos una tienda</small>') + '</div>' +
      '<div class="tl-grid" role="group" aria-label="Talles">' + todos.map(function (t) {
        var ok = !!disp[t];
        return '<button type="button" class="tl-b' + (ok ? '' : ' agotado') + '" data-talle="' + esc(t) + '" aria-pressed="' + (t === F.talle) + '"' + (ok ? '' : ' disabled title="Agotado"') + '>' + esc(t) + '</button>';
      }).join('') + '</div></div>';
  }
  function ofertasFicha(p) {
    return p.ofertas.filter(function (o) { return S.tiendas[o.tienda] !== false; }).map(function (o) {
      var conTalles = (o.talles_disponibles || []).length || (o.talles_agotados || []).length;
      var disp = !F.talle || (o.talles_disponibles || []).indexOf(F.talle) > -1 || !conTalles;
      return { o: o, disp: disp, sinDato: F.talle && !conTalles };
    });
  }
  // PC: el panel de compra queda fijo mientras bajás por las fotos. Si es más alto que la pantalla,
  // se le da un "top" negativo para que igual se pueda ver hasta los talles antes de quedar fijo.
  function ajustarPanelFicha() {
    var info = document.querySelector('#fichaBody .ficha-info'); if (!info) return;
    if (window.innerWidth < 1024) { info.style.top = ''; return; }
    var hd = document.querySelector('header.top'), hh = hd ? hd.offsetHeight : 0;   // el encabezado queda fijo arriba
    var alto = window.innerHeight - hh;
    info.style.top = (hh + Math.min(24, alto - info.offsetHeight - 24)) + 'px';
  }
  window.addEventListener('resize', function () { if (fichaAbierta()) ajustarPanelFicha(); }, { passive: true });
  function renderFicha() {
    var p = BY_ID[F.id]; if (!p) return;
    var lista = ofertasFicha(p);
    var disp = lista.filter(function (x) { return x.disp; }).map(function (x) { return x.o; });
    var base = disp.length ? disp : lista.map(function (x) { return x.o; });
    var barata = base.slice().sort(function (a, b) { return a.precio - b.precio; })[0];
    var cara = p.ofertas.slice().sort(function (a, b) { return b.precio - a.precio; })[0];
    var ref = null, refTxt = '';
    if (p.ofertas.length > 1 && cara.precio > barata.precio) { ref = cara.precio; refTxt = 'frente al precio más alto encontrado (' + $$(cara.precio) + ' en ' + esc(tiendaNombre(cara)) + ')'; }
    else if (barata.precio_lista) { ref = barata.precio_lista; refTxt = 'frente al precio de lista de la tienda (' + $$(barata.precio_lista) + ')'; }
    var talles = [];
    p.ofertas.forEach(function (o) { (o.talles_disponibles || []).concat(o.talles_agotados || []).forEach(function (t) { if (talles.indexOf(t) === -1) talles.push(t); }); });
    talles.sort(ordenTalle);
    var imgs = p.imagenes && p.imagenes.length ? p.imagenes : (p.imagen ? [p.imagen] : []);
    var fav = !!store.favs[p.id], alerta = store.alertas[p.id];

    // Cuotas destacadas: el mejor plan de la tienda más barata (o con la tarjeta elegida)
    var cuo = null;
    base.forEach(function (o) { var r = promoOferta(o, p, F.ent && F.ent !== '*' ? F.ent : '', hoy); if (r.cuotas && (!cuo || r.cuotas.n > cuo.n)) cuo = { n: r.cuotas.n, o: o, min: r.cuotas.item && r.cuotas.item.minimo_compra }; });
    var variantes = p.ofertas.map(function (o) { var v = varianteDe(o); return v ? '<span class="var-chip"><b>' + esc(tiendaNombre(o)) + '</b> ' + esc(v) + '</span>' : ''; }).join('');
    if (F.img >= imgs.length) F.img = 0;
    var top = '<div class="ficha-top"><div class="ficha-gal' + (imgs.length > 1 ? ' con-thumbs' : '') + '" data-nombre="' + esc(p.nombre) + '">' +
      (imgs.length > 1 ? '<div class="thumbs" role="group" aria-label="Fotos del producto">' + imgs.map(function (u, i) { return '<button type="button" data-img="' + i + '" aria-current="' + (i === F.img) + '" aria-label="Foto ' + (i + 1) + '">' + galImg(u, '', 'th') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="main">' + galImg(imgs[F.img], p.nombre, 'main') + '</div>' +
      // PC: todas las fotos grandes en grilla de 2 columnas (estilo editorial); en celular se oculta y queda la galería de siempre
      (imgs.length ? '<div class="gal-grid' + (imgs.length === 1 ? ' uno' : '') + '">' + imgs.map(function (u, i) {
        var su = safeUrl(u); if (!su) return '';
        return '<figure class="gg-it"><img src="' + esc(su) + '" alt="' + esc(p.nombre + (imgs.length > 1 ? ' · foto ' + (i + 1) : '')) + '"' + (i < 2 ? '' : ' loading="lazy"') +
          ' decoding="async" referrerpolicy="no-referrer" onerror="this.closest(\'.gg-it\').remove()"></figure>';
      }).join('') + '</div>' : '') +
      '</div>' +
      '<div class="ficha-info"><span class="brand">' + esc(p.marca) + (p._linea ? ' · ' + esc(p._linea) : '') + '</span>' +
      '<h2 id="fichaTitle">' + esc(p.nombre) + '</h2>' +
      '<p class="ficha-sub">' + esc([p.categoria, p.genero].filter(Boolean).join(' · ')) + ' · ' + p.ofertas.length + (p.ofertas.length > 1 ? ' tiendas' : ' tienda') + '</p>' +
      (variantes ? '<div class="ttl">Variante / color (código en cada tienda)</div><div class="variantes">' + variantes + '</div>' : '') +
      htmlPrecioFicha(p, base, barata, cara, cuo) +
      '<div class="actions pp-actions">' + btnIr(barata, 'btn-go', 'Ir a ' + esc(tiendaNombre(barata))) +
        '<button class="btn btn-sm" type="button" data-fav="' + esc(p.id) + '" aria-pressed="' + fav + '">' + (fav ? '♥ Guardado' : '♡ Favorito') + '</button>' +
        '<button class="btn btn-sm" type="button" data-alerta="' + esc(p.id) + '" aria-pressed="' + !!alerta + '">🔔 ' + (alerta ? (alerta.tipo === 'menos' ? 'Alerta debajo de ' + $$(alerta.objetivo) : 'Alerta activa') : 'Avisame cuando baje') + '</button></div>' +
      htmlTallesFicha(p) +
      htmlTarjetaHoy(p, barata) +
      '</div></div>';

    // Tabla por tienda (menor a mayor)
    var filas = lista.slice().sort(function (a, b) { return (a.disp === b.disp ? 0 : a.disp ? -1 : 1) || a.o.precio - b.o.precio; });
    var tabla = '<section class="ficha-sec"><h3>Precios por tienda</h3><p class="sub">Ordenados de menor a mayor. El botón te lleva a la página oficial del producto.</p>' +
      (talles.length ? '<div class="tbl-tools"><label for="tblTalle">Filtrar por talle</label><select id="tblTalle"><option value="">Todos los talles</option>' + talles.map(function (t) { return '<option' + (t === F.talle ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
        (F.talle ? '<span class="meta">' + lista.filter(function (x) { return x.disp; }).length + ' de ' + lista.length + ' tiendas con talle ' + esc(F.talle) + ' (o sin dato de talles)</span>' : '') + '</div>' : '') +
      '<div class="tbl-wrap"><table class="cmp">' +
      '<tr><th>Tienda</th><th>Precio</th><th>Con ' + esc(F.ent ? (F.ent === '*' ? 'la mejor tarjeta' : entNombre(F.ent)) : 'tarjeta') + ' (' + diaNombre(F.dia).toLowerCase() + ')</th><th>Talles</th><th></th></tr>' +
      filas.map(function (x, i) {
        var o = x.o, r = promoOferta(o, p, F.ent, F.dia);
        var net = F.ent && r.aplica ? '<span class="n">' + $$(r.final) + '</span><small>' + esc(textoPromo(r)) + (F.ent === '*' && r.entidad ? ' · ' + esc(entNombre(r.entidad)) : '') + (r.verificado ? '' : ' · a confirmar') + '</small>' : '<small>' + (F.ent ? 'Sin promo ese día' : 'Elegí una tarjeta') + (r.cuotas ? ' · ' + r.cuotas.n + ' cuotas s/int.' : '') + '</small>';
        return '<tr class="' + (i === 0 && x.disp ? 'top1' : '') + (x.disp ? '' : ' dim') + '"><td><b>' + esc(tiendaNombre(o)) + '</b>' +
          (o.precio_anterior && o.precio_anterior !== o.precio ? '<br><span class="pill ' + (o.precio_anterior > o.precio ? 'down">▼ antes ' : 'warn">▲ antes ') + $$(o.precio_anterior) + '</span>' : '') +
          (o.nota ? '<br><span class="pill warn">' + esc(o.nota) + '</span>' : '') + htmlPromosTienda(o.tienda, o) + htmlCupones(o.tienda) + '</td>' +
          '<td><span class="p">' + $$(o.precio) + '</span>' + (o.precio_lista ? '<small><s>' + $$(o.precio_lista) + '</s> · ' + o.off + '% OFF</small>' : '') + '</td>' +
          '<td>' + net + '</td>' +
          '<td>' + ((o.talles_disponibles || []).length ? '<span class="pill ok">' + esc(o.talles_disponibles.slice().sort(ordenTalle).join(', ')) + '</span>' : ((o.talles_agotados || []).length ? '<small>Sin talles con stock</small>' : '<small class="sin-talles">Consultar talles en tienda</small>')) +
            (F.talle && !x.disp ? '<br><span class="pill warn">Talle ' + esc(F.talle) + ' agotado</span>' : '') + (x.sinDato ? '<br><span class="pill warn">Talle sin confirmar</span>' : '') + '</td>' +
          '<td>' + btnIr(o, i === 0 ? 'btn-go btn-sm' : 'btn-sm', 'Ir a la tienda') + '</td></tr>';
      }).join('') + '</table></div></section>';

    // Analizador de tarjetas
    var ofsAna = base;
    var r0 = mejorDelProducto(p, ofsAna, F.ent || '*', F.dia);
    var semana = DIAS.map(function (d) { return { d: d, r: mejorDelProducto(p, ofsAna, F.ent || '*', d.id) }; });
    var mejorDia = semana.slice().sort(function (a, b) { return a.r.final - b.r.final; })[0];
    var hayDifDia = semana.some(function (x) { return x.r.final !== semana[0].r.final; });
    // Cuotas que da la tienda a cualquier tarjeta bancaria (para no repetir esa fila en cada banco)
    var csiGeneral = Math.max.apply(null, ofsAna.map(function (o) { var c = cuotasTienda(o, 'galicia'); return c && c.item && (c.item.entidades || []).indexOf('*') > -1 ? c.n : 0; }).concat([0]));
    var todas = entidadesReales().map(function (e) {
      // por entidad: lo más barato, o si iguala, la que tenga reintegro
      var best = null;
      ofsAna.forEach(function (o) { var r = promoOferta(o, p, e.id, hoy); if (!best || r.final < best.final || (r.final === best.final && r.reintegro > best.reintegro)) best = r; });
      var conR = ofsAna.map(function (o) { return promoOferta(o, p, e.id, hoy); }).filter(function (r) { return r.reintegro > 0; }).sort(function (a, b) { return a.final - b.final; })[0];
      return conR && conR.final > best.final ? conR : best;
    });
    var ranking = todas.filter(function (r) { return r.reintegro > 0 || (r.cuotas && r.cuotas.n > csiGeneral); })
      .sort(function (a, b) { return a.final - b.final || (b.cuotas ? b.cuotas.n : 0) - (a.cuotas ? a.cuotas.n : 0); });
    // Reintegro disponible aunque no gane al más barato
    var conReint = ofsAna.map(function (o) { return promoOferta(o, p, F.ent || '*', F.dia); }).filter(function (r) { return r.reintegro > 0; }).sort(function (a, b) { return a.final - b.final; })[0];
    var entLbl = !F.ent || F.ent === '*' ? 'la tarjeta que más conviene' : entNombre(F.ent);
    var ana = '<details class="ficha-sec pdp-more" id="fichaAna"' + (F.anaOpen ? ' open' : '') + '><summary><h3>¿Qué tarjeta y qué día conviene?</h3><span>Ver análisis por banco y por día</span></summary><p class="sub">Reintegro = mín(precio × % / 100, tope). Precio neto estimado = precio − reintegro. Orientativo: el tope puede consumirse con otras compras y cada entidad tiene sus condiciones.</p>' +
      '<div class="ana-ctrl"><label>Banco / tarjeta<select id="anaEnt"><option value="*">Todas las tarjetas</option>' + entidadesReales().map(function (e) { return '<option value="' + esc(e.id) + '"' + (F.ent === e.id ? ' selected' : '') + '>' + esc(e.nombre) + '</option>'; }).join('') + '</select></label>' +
      '<label>Día<select id="anaDia">' + DIAS.map(function (d) { return '<option value="' + d.id + '"' + (d.id === F.dia ? ' selected' : '') + '>' + (d.id === hoy ? 'Hoy (' + d.n.toLowerCase() + ')' : d.n) + '</option>'; }).join('') + '</select></label></div>' +
      (r0 && r0.aplica && r0.reintegro > 0
        ? '<div class="ana-res">Con <b>' + esc(entNombre(r0.entidad)) + '</b> el ' + diaNombre(F.dia).toLowerCase() + ' en <b>' + esc(tiendaNombre(r0.oferta)) + '</b>: pagás ' + $$(r0.precio) + ', te reintegran <b>' + $$(r0.reintegro) + '</b>' + (r0.topeado ? ' (llega al tope)' : '') +
          ' → precio neto <b class="n">' + $$(r0.final) + '</b>' + (r0.cuotas ? ' · ' + r0.cuotas.n + ' cuotas sin interés' : '') + (r0.verificado ? '' : ' <em>(promo a confirmar)</em>') + linkBases(r0.promo && r0.promo.fuente) + '</div>'
        : conReint
          ? '<div class="ana-res none">Con <b>' + esc(entNombre(conReint.entidad)) + '</b> el ' + diaNombre(F.dia).toLowerCase() + ' en ' + esc(tiendaNombre(conReint.oferta)) + ' te reintegran ' + $$(conReint.reintegro) + ' → neto <b>' + $$(conReint.final) + '</b>, pero <b>' + esc(tiendaNombre(r0.oferta)) + '</b> sigue más barato sin promo: <b>' + $$(r0.final) + '</b>' + (r0.cuotas ? ' (' + r0.cuotas.n + ' cuotas sin interés)' : '') + '.' + linkBases(conReint.promo && conReint.promo.fuente) + '</div>'
          : '<div class="ana-res none">El ' + diaNombre(F.dia).toLowerCase() + ' no hay reintegros cargados con ' + esc(entLbl) + ' en las tiendas de este producto' + (r0 && r0.cuotas ? '. Tenés ' + r0.cuotas.n + ' cuotas sin interés en ' + esc(tiendaNombre(r0.oferta)) : '') + '. Precio: ' + $$(barata.precio) + '.</div>') +
      '<div class="ttl">Qué día conviene más con ' + esc(entLbl) + '</div><div class="week">' + semana.map(function (x) {
        var b = hayDifDia && x.d.id === mejorDia.d.id;
        var fs = semana.map(function (y) { return y.r.final; }), mn = Math.min.apply(null, fs), mx = Math.max.apply(null, fs);
        var alto = mx === mn ? 60 : Math.round(30 + (x.r.final - mn) / (mx - mn) * 70);
        return '<button type="button" class="wd' + (b ? ' best' : '') + (x.d.id === F.dia ? ' sel' : '') + '" data-anadia="' + x.d.id + '"><i class="wbar" style="height:' + alto + '%"></i><span>' + x.d.c + (x.d.id === hoy ? ' · hoy' : '') + '</span><b>' + $$(x.r.final) + '</b><small>' + (x.r.reintegro > 0 ? '−' + $$(x.r.reintegro) + (F.ent === '*' ? ' ' + esc(entNombre(x.r.entidad)) : '') : (x.r.cuotas ? x.r.cuotas.n + ' csi' : '')) + '</small></button>';
      }).join('') + '</div>' +
      (hayDifDia && mejorDia.r.final >= semana.filter(function (x) { return x.d.id === hoy; })[0].r.final ? '<p class="note ok">Esta semana no hay un día más barato que hoy.</p>' : '') +
      (hayDifDia ? '<p class="note">Conviene el <b>' + mejorDia.d.n.toLowerCase() + '</b>: ' + $$(mejorDia.r.final) + ' en ' + esc(tiendaNombre(mejorDia.r.oferta)) + '.</p>' : '<p class="note">Con esta tarjeta el precio no cambia según el día (no hay reintegros cargados para estas tiendas).</p>') +
      '<div class="ttl">Qué tarjeta conviene más hoy (' + diaNombre(hoy).toLowerCase() + ')</div>' +
      (ranking.length ? '<table class="cards"><tr><th>Banco / tarjeta</th><th>Tienda</th><th>Reintegro</th><th>Neto</th><th>Cuotas</th></tr>' + ranking.map(function (r, i) {
        return '<tr class="' + (i === 0 ? 'win' : '') + '"><td>' + esc(entNombre(r.entidad)) + (r.verificado ? '' : ' <em>(a confirmar)</em>') + '</td><td>' + esc(tiendaNombre(r.oferta)) + '</td><td>' + (r.reintegro ? $$(r.reintegro) : '—') + '</td><td>' + $$(r.final) + '</td><td>' + (r.cuotas ? r.cuotas.n + ' s/int.' : '—') + linkBases((r.promo || (r.cuotas && r.cuotas.item) || {}).fuente) + '</td></tr>';
      }).join('') + '</table>' + (csiGeneral ? '<p class="note">Además, cualquier tarjeta bancaria tiene hasta ' + csiGeneral + ' cuotas sin interés de la tienda.</p>' : '')
        : '<p class="meta">Hoy ninguna tarjeta tiene reintegro cargado en las tiendas de este producto' + (csiGeneral ? '; cualquier tarjeta bancaria tiene hasta ' + csiGeneral + ' cuotas sin interés de la tienda' : '') + '. Mirá arriba qué día conviene.</p>') +
      '</details>';

    // Historial
    var hist = '<section class="ficha-sec" id="secHist"><h3>Historial de precios y cuándo conviene comprar</h3><p class="sub">Precio de cada tienda por día según nuestros relevamientos (sin promos bancarias).</p>' +
      '<div class="ranges" id="ranges">' + [[30, '1 mes'], [90, '3 meses'], [180, '6 meses'], [365, '1 año']].map(function (r) { return '<button type="button" data-rango="' + r[0] + '" aria-pressed="' + (!F.desde && F.rango === r[0]) + '">' + r[1] + '</button>'; }).join('') +
      '<label>Desde<input type="date" id="hDesde" value="' + esc(F.desde) + '" max="' + HOY_ISO + '"></label><label>Hasta<input type="date" id="hHasta" value="' + esc(F.hasta) + '" max="' + HOY_ISO + '"></label></div>' +
      '<div id="histBody"></div>' +
      '<div class="hist-cta"><span>¿Todavía no es el momento? Te avisamos por email o WhatsApp cuando baje.</span><button class="btn btn-go btn-sm" type="button" data-alerta="' + esc(p.id) + '">🔔 Avisame cuando baje</button></div></section>';

    var sims = similares(p);
    var cat = [p.marca, p.categoria].filter(Boolean);
    var nav = '<nav class="pdp-nav" aria-label="Ruta">' +
      '<span class="pdp-crumbs"><button type="button" class="crumb-home" data-crumb-home>Inicio</button> <i aria-hidden="true">/</i> ' + cat.map(esc).join(' <i aria-hidden="true">/</i> ') + '</span>' +
      '<button class="pdp-back" id="fichaClose" type="button">← Volver al catálogo</button></nav>';
    var aviso = '<div class="pdp-ad">' + htmlAd('producto', 'ad-slot-producto') + '</div>';
    var simHtml = sims.length ? '<section class="ficha-sec pdp-sim"><h3>Ofertas similares · Más de ' + esc(p.marca || 'esta marca') + '</h3><div class="grid pdp-sim-grid">' + sims.map(htmlCard).join('') + '</div></section>' : '';
    $('fichaBody').innerHTML = nav + '<div class="pdp-main">' + top + tabla + ana + '</div>' + hist + aviso + simHtml;
    ajustarPanelFicha();
    montarAds($('fichaBody'));
    renderHistorial(p, base);
  }

  function renderHistorial(p, ofsBase) {
    var desde = F.desde || isoMenos(F.rango), hasta = F.hasta || HOY_ISO;
    var h = historialProducto(p, desde, hasta), pts = h.puntos;
    var box = $('histBody'); if (!box) return;
    if (!pts.length) { box.innerHTML = '<div class="verdict info"><span class="ic">ℹ️</span><div>Todavía no hay historial de este producto en ese período. Se arma solo con cada corrida del scraper.</div></div>'; return; }
    var mins = pts.map(function (x) { return x.min; }), maxs = pts.map(function (x) { return x.max; });
    var minP = Math.min.apply(null, mins), maxP = Math.max.apply(null, maxs);
    var prom = pts.reduce(function (a, x) { return a + x.avg; }, 0) / pts.length;
    var hoyBarato = Math.min.apply(null, p.ofertas.map(function (o) { return o.precio; }));
    var primero = pts[0].min, ultimo = pts[pts.length - 1].min;
    var vari = primero ? (ultimo - primero) / primero * 100 : 0;
    var neto = mejorDelProducto(p, ofsBase, F.ent || '*', hoy);
    var netoHoy = neto ? neto.final : hoyBarato;

    // Indicador "cuándo conviene comprar"
    var v, cls, ic;
    var conTarjeta = neto && neto.reintegro > 0 ? ' con ' + esc(entNombre(neto.entidad)) + ' (' + $$(netoHoy) + ' neto)' : ' (' + $$(netoHoy) + ')';
    if (netoHoy <= minP * 1.01) { cls = 'good'; ic = '✅'; v = '<b>Buen momento para comprar.</b> Hoy' + conTarjeta + ' está en el mínimo registrado del período (' + $$(minP) + ').'; }
    else if (netoHoy < prom * 0.97) { cls = 'good'; ic = '👍'; v = '<b>Buen precio.</b> Hoy' + conTarjeta + ' está ' + Math.round((1 - netoHoy / prom) * 100) + '% debajo del promedio del período (' + $$(prom) + ').'; }
    else if (netoHoy <= prom * 1.03) { cls = 'mid'; ic = '➖'; v = '<b>Precio normal.</b> Hoy' + conTarjeta + ' está en línea con el promedio (' + $$(prom) + '). El mínimo registrado fue ' + $$(minP) + '.'; }
    else { cls = 'bad'; ic = '⏳'; v = '<b>Conviene esperar.</b> Hoy' + conTarjeta + ' está ' + Math.round((netoHoy / prom - 1) * 100) + '% arriba del promedio (' + $$(prom) + ').'; }
    var semana = DIAS.map(function (d) { return { d: d, r: mejorDelProducto(p, ofsBase, F.ent || '*', d.id) }; }).sort(function (a, b) { return a.r.final - b.r.final; });
    if (semana[0].r.final < netoHoy) v += ' Con ' + esc(entNombre(semana[0].r.entidad)) + ' el <b>' + semana[0].d.n.toLowerCase() + '</b> quedaría en ' + $$(semana[0].r.final) + '.';
    if (pts.length < 5) v += ' <br><small>Historial corto (' + pts.length + ' fecha' + (pts.length > 1 ? 's' : '') + '): el indicador gana precisión a medida que el scraper suma días.</small>';

    box.innerHTML = '<div class="kpis">' +
      '<div class="kpi"><span>Hoy, lo más barato</span><b>' + $$(hoyBarato) + '</b><small>' + esc(tiendaNombre(p.ofertas.slice().sort(function (a, b) { return a.precio - b.precio; })[0])) + '</small></div>' +
      '<div class="kpi"><span>Mínimo del período</span><b>' + $$(minP) + '</b><small>' + fechaCorta(pts[mins.indexOf(minP)].fecha) + '</small></div>' +
      '<div class="kpi"><span>Máximo del período</span><b>' + $$(maxP) + '</b><small>' + fechaCorta(pts[maxs.indexOf(maxP)].fecha) + '</small></div>' +
      '<div class="kpi"><span>Variación %</span><b class="' + (vari > 0 ? 'up' : vari < 0 ? 'dn' : '') + '">' + pct(vari) + '</b><small>más barato, ' + fechaCorta(pts[0].fecha) + ' → ' + fechaCorta(pts[pts.length - 1].fecha) + '</small></div></div>' +
      '<div class="chart-box"><canvas id="histChart" aria-label="Gráfico de historial de precios" role="img"></canvas></div>' +
      (h.atipicos ? '<p class="note">Se excluyeron ' + h.atipicos + ' valor(es) atípico(s) (precios muy fuera de lo normal para esa tienda, probablemente errores de lectura).</p>' : '') +
      '<div class="verdict ' + cls + '"><span class="ic">' + ic + '</span><div>' + v + '<br><small>El neto con tarjeta es orientativo: promos, topes y días dependen de cada entidad.</small></div></div>';

    cargarChart().then(function (Chart) {
      var cv = $('histChart'); if (!cv) return;
      if (chartInst) chartInst.destroy();
      Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.color = '#6B7280';
      var labels = pts.map(function (x) { return fechaCorta(x.fecha); });
      chartInst = new Chart(cv, {
        type: 'line',
        data: { labels: labels, datasets: [
          { label: 'Más barato', data: pts.map(function (x) { return x.min; }), borderColor: '#C8102E', backgroundColor: '#C8102E', borderWidth: 3, tension: .25, pointRadius: 4 },
          { label: 'Más caro', data: pts.map(function (x) { return x.max; }), borderColor: '#111111', backgroundColor: '#111111', borderWidth: 2, tension: .25, pointRadius: 4 },
          { label: 'Promedio', data: pts.map(function (x) { return Math.round(x.avg); }), borderColor: '#111111', backgroundColor: '#E10600', pointBorderColor: '#111111', borderDash: [6, 4], tension: .25, pointRadius: 3 }
        ] },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + $$(c.parsed.y); } } } },
          scales: { x: { grid: { color: '#F1F2F4' } }, y: { grid: { color: '#E5E7EB' }, ticks: { callback: function (v) { return $$(v); } } } } }
      });
    }).catch(function () {
      var cv = $('histChart'); if (cv) cv.parentNode.innerHTML = '<table class="cards"><tr><th>Fecha</th><th>Más barato</th><th>Más caro</th><th>Promedio</th></tr>' + pts.map(function (x) { return '<tr><td>' + fechaCorta(x.fecha) + '</td><td>' + $$(x.min) + '</td><td>' + $$(x.max) + '</td><td>' + $$(x.avg) + '</td></tr>'; }).join('') + '</table>';
    });
  }

  /* ---------- 13. CONTROLES ---------- */
  function opciones(sel, vals, actual, todos) {
    sel.innerHTML = '<option value="">' + todos + '</option>' + vals.map(function (v) { var k = typeof v === 'string' ? v : v[0], n = typeof v === 'string' ? v : v[1]; return '<option value="' + esc(k) + '"' + (k === actual ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
  }
  function syncToolbar() {
    $('tbCat').value = S.cat ? 'c:' + S.cat : (S.rubro ? 'r:' + S.rubro : '');
    $('tbMarca').value = S.marca; $('tbTalle').value = S.talle;
  }
  function marcarMenu() {
    var gen = S.gen || (S.extra && S.extra.gen) || '';
    var rub = S.rubro || (S.cat ? (DATA.productos.filter(function (p) { return p.categoria === S.cat; })[0] || {}).rubro : '');
    $('menu').querySelectorAll('.mi > .top').forEach(function (b) {
      var k = b.getAttribute('data-k') || '';
      var act = S.vista === 'home' ? k === 'home'
        : (S.extra && (k === 'dep' || k === 'moda') && String(S.extra.tag || (S.extra.anyTag || [])[0] || '').split(':')[0] === k) || (k === 'sale' && S.extra && (S.extra.off || S.extra.sale)) || (k === 'r:' + rub && !!rub && !gen) || (k === 'g:' + gen && !!gen) || (k === 'marcas' && !!S.marca) || (k === 'sale' && S.extra && S.extra.sale);
      b.setAttribute('aria-current', !!act);
    });
  }

  /* ---------- Menú con desplegables (hover en escritorio, toque en móvil) ---------- */
  var MARCAS_PRINCIPALES = ['Nike', 'adidas', 'Puma', 'Topper', 'Reebok', 'Fila', 'New Balance', 'Under Armour', 'Asics', 'Vans', 'Converse', 'Head'];
  var NOMBRE_RUBRO = { calzado: 'Calzado', indumentaria: 'Indumentaria', accesorios: 'Accesorios' };
  function cumpleMenu(p, f) {
    return (!f.tag || !!(p._t && p._t[f.tag])) && (!f.rubro || p.rubro === f.rubro) && (!f.cat || p.categoria === f.cat) && (!f.gen || p.genero === f.gen) && (!f.marca || p.marca === f.marca);
  }
  function cuenta(f) { return DATA.productos.filter(function (p) { return cumpleMenu(p, f) && cumple(p, f); }).length; }
  function ddLink(txt, f, extraCls) {
    var n = cuenta(f);
    return '<li><button type="button" class="dd-link' + (extraCls || '') + (n ? '' : ' vacio') + '" data-f="' + esc(JSON.stringify(f)) + '"' + (n ? '' : ' title="Sin ofertas hoy"') + '>' + esc(txt) + ' <small>' + n + '</small></button></li>';
  }
  function agrupar(f, campo) {
    var c = {};
    DATA.productos.forEach(function (p) { if (cumpleMenu(p, f) && p[campo]) c[p[campo]] = (c[p[campo]] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); });
  }
  function colHtml(titulo, items) { return items ? '<div class="dd-col"><h4>' + esc(titulo) + '</h4><ul>' + items + '</ul></div>' : ''; }
  function panelRubro(rub) {
    var f = { rubro: rub };
    var cats = agrupar(f, 'categoria').map(function (c) { return ddLink(c, { rubro: rub, cat: c }); }).join('');
    var gens = GENEROS.filter(function (g) { return cuenta({ rubro: rub, gen: g }); }).map(function (g) { return ddLink(g, { rubro: rub, gen: g }); }).join('');
    var marcas = agrupar(f, 'marca').slice(0, 10).map(function (m) { return ddLink(m, { rubro: rub, marca: m }); }).join('');
    return colHtml('Categorías', cats) + colHtml('Por género', gens) + colHtml('Marcas', marcas) +
      '<div class="dd-col dd-cta"><button type="button" class="btn btn-go" data-f="' + esc(JSON.stringify(f)) + '">Ver todo ' + esc(NOMBRE_RUBRO[rub]) + ' (' + cuenta(f) + ')</button></div>';
  }
  function panelGenero(g) {
    var cols = ['calzado', 'indumentaria', 'accesorios'].map(function (rub) {
      var cats = agrupar({ rubro: rub, gen: g }, 'categoria');
      if (!cats.length) return '';
      return colHtml(NOMBRE_RUBRO[rub], ddLink('Todo ' + NOMBRE_RUBRO[rub].toLowerCase(), { rubro: rub, gen: g }, ' dd-strong') + cats.map(function (c) { return ddLink(c, { cat: c, gen: g }); }).join(''));
    }).join('');
    var marcas = agrupar({ gen: g }, 'marca').slice(0, 10).map(function (m) { return ddLink(m, { gen: g, marca: m }); }).join('');
    return cols + colHtml('Marcas', marcas) + '<div class="dd-col dd-cta"><button type="button" class="btn btn-go" data-f="' + esc(JSON.stringify({ gen: g })) + '">Ver todo ' + esc(g) + ' (' + cuenta({ gen: g }) + ')</button></div>';
  }
  function panelMarcas() {
    var todas = agrupar({}, 'marca').sort(function (a, b) { return a.localeCompare(b, 'es', { sensitivity: 'base' }); });
    var princ = MARCAS_PRINCIPALES.slice();
    agrupar({}, 'marca').slice(0, 6).forEach(function (m) { if (princ.indexOf(m) === -1) princ.unshift(m); });
    return '<div class="dd-col"><h4>Principales</h4><ul class="dd-main">' + princ.map(function (m) { return ddLink(m, { marca: m }); }).join('') + '</ul></div>' +
      '<div class="dd-col dd-wide"><h4>Todas las marcas (A–Z)</h4><ul class="dd-brands">' + todas.map(function (m) { return ddLink(m, { marca: m }); }).join('') + '</ul></div>';
  }
  // Mega-menú en columnas (Deportes / Moda) armado con las reglas de assets/clasificacion.js
  function marcaReal(nombre) {
    var n = norm(nombre), hit = '';
    DATA.productos.some(function (p) { if (norm(p.marca) === n) { hit = p.marca; return true; } return false; });
    return hit || nombre;
  }
  function ddTag(txt, f, extraCls, ayuda) {
    var n = cuenta(f), g = {}; Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.t = g.t || txt;
    return '<li><button type="button" class="dd-link' + (extraCls || '') + (n ? '' : ' vacio') + '" data-f="' + esc(JSON.stringify(g)) + '"' + (n ? '' : ' title="Sin ofertas hoy"') + '><span>' + esc(txt) + (ayuda ? '<em class="dd-help">' + esc(ayuda) + '</em>' : '') + '</span> <small>' + n + '</small></button></li>';
  }
  function panelMega(def) {
    if (!def) return '';
    var cols = def.cols.map(function (c) {
      var items = '';
      if (c.marcas) {
        var usadas = {};
        items = c.marcas.map(function (m) { var real = marcaReal(m[1]); usadas[norm(real)] = 1; return ddTag(m[0], { tag: def.tag, marca: real, t: m[0] }); }).join('');
        // el resto de las marcas urbanas / lifestyle que hoy tienen productos de Moda
        items += agrupar({ tag: def.tag }, 'marca').filter(function (m) { return !usadas[norm(m)] && m !== 'Otras'; }).slice(0, 8)
          .map(function (m) { return ddTag(m, { tag: def.tag, marca: m, t: m + ' · Moda' }); }).join('');
      } else {
        items = c.items.map(function (it) { return ddTag(it[0], { tag: it[1], t: (c.t ? c.t + ' · ' : '') + it[0] }, '', it[2]); }).join('');
        if (c.sub) items += '<li class="dd-subt">' + esc(c.sub.t) + '</li>' + c.sub.items.filter(function (it) { return cuenta({ tag: it[1] }); }).map(function (it) { return ddTag(it[0], { tag: it[1], t: c.t + ' · ' + it[0] }); }).join('');
      }
      var head = c.tag ? '<button type="button" class="dd-h" data-f="' + esc(JSON.stringify({ tag: c.tag, t: c.t })) + '">' + esc(c.t) + ' <small>' + cuenta({ tag: c.tag }) + '</small></button>' : esc(c.t);
      return '<div class="dd-col"><h4>' + head + '</h4><ul>' + items + '</ul></div>';
    }).join('');
    return cols + '<div class="dd-foot"><button type="button" class="btn btn-go" data-f="' + esc(JSON.stringify({ tag: def.tag, t: def.titulo })) + '">' + esc(def.pie) + ' (' + cuenta({ tag: def.tag }) + ')</button></div>';
  }
  // Panel limpio (estilo Dash): columnas cortas, sin contadores; enlaces vacíos ocultos, "Ver todo" siempre visible
  function ddLimpio(txt, f, cls) {
    var g = {}; Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.t = g.t || txt;
    return '<li><button type="button" class="dd-link' + (cls || '') + '" data-f="' + esc(JSON.stringify(g)) + '">' + esc(txt) + '</button></li>';
  }
  function panelLimpio(cols, titulo) {
    if (!cols) return '';
    return '<div class="dd-clean">' + cols.map(function (c) {
      var items = c.items.filter(function (it) { return cuenta(it[1]); }).map(function (it) {
        var f = {}; Object.keys(it[1]).forEach(function (k) { f[k] = it[1][k]; }); f.t = [it[1].gen, titulo === it[0] ? '' : titulo, it[0]].filter(Boolean).join(' · ');
        return ddLimpio(it[0], f);
      }).join('');
      if (c.todo) { var ft = {}; Object.keys(c.todo).forEach(function (k) { ft[k] = c.todo[k]; }); ft.t = c.todoT || [c.todo.gen, c.t].filter(Boolean).join(' · '); items += ddLimpio('Ver todo', ft, ' dd-all'); }
      return '<div class="dd-col"><h4>' + esc(c.t) + '</h4><ul>' + items + '</ul></div>';
    }).join('') + '</div>';
  }
  function panelMarcasLimpio() {
    var lista = (window.RadarClasif && window.RadarClasif.MARCAS_MENU) || MARCAS_PRINCIPALES;
    var presentes = lista.map(marcaReal).filter(function (m) { return cuenta({ marca: m }); });
    agrupar({}, 'marca').forEach(function (m) { if (presentes.length < 24 && m !== 'Otras' && presentes.indexOf(m) === -1) presentes.push(m); });
    return '<div class="dd-clean dd-marcas"><div class="dd-col dd-wide"><h4>Marcas</h4><ul class="dd-mgrid">' +
      presentes.map(function (m) { return ddLimpio(m, { marca: m, t: m }); }).join('') + '</ul>' +
      '<ul><li><button type="button" class="dd-link dd-all" data-f="' + esc(JSON.stringify({ t: 'Todas las marcas' })) + '">Ver todas las marcas</button></li></ul></div></div>';
  }
  function montarMenu() {
    var M = (window.RadarClasif && window.RadarClasif.MENUS) || {};
    var it = [
      { k: 'home', t: 'Inicio' },
      { k: 'g:Hombre', t: 'Hombre', dd: panelLimpio(M['g:Hombre']) },
      { k: 'g:Mujer', t: 'Mujer', dd: panelLimpio(M['g:Mujer']) },
      { k: 'g:Niños', t: 'Niños', dd: panelLimpio(M['g:Niños']) },
      { k: 'r:calzado', t: 'Calzado', dd: panelLimpio(M['r:calzado'], 'Calzado') },
      { k: 'r:indumentaria', t: 'Indumentaria', dd: panelLimpio(M['r:indumentaria'], 'Indumentaria') },
      { k: 'dep', t: 'Deportes', dd: panelLimpio(M.dep) },
      { k: 'marcas', t: 'Marcas', dd: panelMarcasLimpio() },
      { k: 'sale', t: 'Sale 🔥', cls: ' sale', dd: panelLimpio(M.sale, 'Sale') }
    ];
    $('menu').innerHTML = it.map(function (x, i) {
      var id = 'dd-' + i;
      return '<div class="mi' + (x.dd ? ' has-dd' : '') + (x.mega ? ' mega' : '') + '">' +
        '<button type="button" class="top' + (x.cls || '') + '" data-k="' + esc(x.k) + '"' + (x.dd ? ' aria-haspopup="true" aria-expanded="false" aria-controls="' + id + '"' : '') + '>' + esc(x.t) + (x.dd ? '<span class="caret" aria-hidden="true">▾</span>' : '') + '</button>' +
        (x.dd ? '<div class="dd" id="' + id + '" role="region" aria-label="' + esc(x.t) + '"><div class="dd-in">' + x.dd + '</div></div>' : '') + '</div>';
    }).join('');
  }
  var ddTimer = null;
  function puedeHover() { return window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches && !esMovil(); }
  function abrirDD(mi) {
    clearTimeout(ddTimer);
    $('menu').querySelectorAll('.mi.open').forEach(function (o) { if (o !== mi) cerrarDD(o); });
    mi.classList.add('open'); mi.querySelector('.top').setAttribute('aria-expanded', 'true');
  }
  function cerrarDD(mi) { if (!mi) return; mi.classList.remove('open'); var b = mi.querySelector('.top'); if (b && b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', 'false'); }
  function cerrarTodos() { $('menu').querySelectorAll('.mi.open').forEach(cerrarDD); }
  function eventosMenu() {
    var m = $('menu');
    m.addEventListener('mouseover', function (e) {
      if (!puedeHover()) return;
      var mi = e.target.closest('.mi.has-dd');
      if (mi) abrirDD(mi); else { clearTimeout(ddTimer); ddTimer = setTimeout(cerrarTodos, 160); }
    });
    m.addEventListener('mouseleave', function () { if (!puedeHover()) return; clearTimeout(ddTimer); ddTimer = setTimeout(cerrarTodos, 160); });
    m.addEventListener('click', function (e) {
      var link = e.target.closest('[data-f]');
      if (link) {
        e.stopPropagation();
        var f = JSON.parse(link.getAttribute('data-f'));
        S.rubro = f.tag || f.anyTag ? (f.rubro || '') : (f.rubro || ''); S.cat = f.cat || ''; S.gen = f.gen || ''; S.marca = f.marca || ''; S.q = ''; $('q').value = '';
        limpiarFacetas();
        var ex = {}; ['tag', 'anyTag', 'off', 'max', 'sale'].forEach(function (k) { if (f[k] != null) ex[k] = f[k]; });
        sincGen(); syncToolbar(); cerrarTodos();
        irListado({ extra: Object.keys(ex).length ? ex : null, titulo: f.t || 'Productos', sort: f.sort });
        return;
      }
      var top = e.target.closest('.mi.has-dd > .top');
      if (!top) { cerrarTodos(); return; }
      var mi = top.parentNode;
      // Táctil/móvil o "Marcas": el toque abre/cierra el desplegable (la navegación está en "Ver todo")
      if (!puedeHover() || top.getAttribute('data-k') === 'marcas') {
        e.stopPropagation();
        if (mi.classList.contains('open')) cerrarDD(mi); else abrirDD(mi);
        return;
      }
      cerrarTodos();   // escritorio: el clic en la categoría navega (lo maneja el listener general)
    });
    m.addEventListener('focusin', function (e) { var mi = e.target.closest('.mi.has-dd'); if (mi && puedeHover()) abrirDD(mi); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var o = m.querySelector('.mi.open'); cerrarTodos(); if (o) o.querySelector('.top').focus(); } });
    document.addEventListener('click', function (e) { if (!e.target.closest('#menu')) cerrarTodos(); });
  }
  function sincGen() { var g = $('fGen'); if (g) Array.prototype.forEach.call(g.children, function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-v') === (S.gen || '')); }); }
  function montarControles() {
    var cats = {}, marcas = {}, talles = {}, gens = {};
    DATA.productos.forEach(function (p) {
      cats[p.categoria] = (cats[p.categoria] || 0) + 1; if (p.marca) marcas[p.marca] = (marcas[p.marca] || 0) + 1; if (p.genero) gens[p.genero] = 1;
      p.ofertas.forEach(function (o) { (o.talles_disponibles || []).forEach(function (t) { talles[t] = 1; }); });
    });
    var catsOrd = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; });
    var marcasOrd = Object.keys(marcas).sort(function (a, b) { return marcas[b] - marcas[a]; });
    // Pastillas de acceso rápido
    renderChipsHome();
    // Menú
    montarMenu();
    // Toolbar
    $('tbCat').innerHTML = '<option value="">Todas</option><optgroup label="Rubro">' + RUBROS.map(function (r) { return '<option value="r:' + r.id + '">' + esc(r.n) + '</option>'; }).join('') + '</optgroup><optgroup label="Categoría">' +
      catsOrd.map(function (c) { return '<option value="c:' + esc(c) + '">' + esc(c) + ' (' + cats[c] + ')</option>'; }).join('') + '</optgroup>';
    opciones($('tbMarca'), marcasOrd.map(function (m) { return [m, m + ' (' + marcas[m] + ')']; }), S.marca, 'Todas');
    opciones($('tbTalle'), Object.keys(talles).sort(ordenTalle), S.talle, 'Todos');
    $('selEntidad').innerHTML = '<option value="">Sin tarjeta</option><option value="*"' + (S.entidad === '*' ? ' selected' : '') + '>Todas las tarjetas (Mejor precio)</option>' +
      entidadesReales().map(function (e) { return '<option value="' + esc(e.id) + '"' + (e.id === S.entidad ? ' selected' : '') + '>' + esc(e.nombre) + '</option>'; }).join('');
    if (S.entidad && S.entidad !== '*' && !entidad(S.entidad)) S.entidad = '';
    $('selDia').innerHTML = DIAS.map(function (d) { return '<option value="' + d.id + '"' + (d.id === S.dia ? ' selected' : '') + '>' + (d.id === hoy ? 'Hoy (' + d.n.toLowerCase() + ')' : d.n) + '</option>'; }).join('');
    // Listado
    $('fGen').innerHTML = ['<button class="chip" type="button" data-v="" aria-pressed="true">Todos</button>'].concat(GENEROS.filter(function (g) { return gens[g]; }).map(function (g) { return '<button class="chip" type="button" data-v="' + esc(g) + '" aria-pressed="false">' + esc(g) + '</button>'; })).join('');
    $('fTiendas').innerHTML = Object.keys(DATA.tiendas).map(function (id) { return '<label class="check"><input type="checkbox" checked data-tienda="' + esc(id) + '" /> ' + esc(DATA.tiendas[id].nombre) + '</label>'; }).join('');
    $('sort').value = S.sort;
    marcarMenu(); notaPago();
  }
  function diaSiguiente(id) { var i = DIAS.findIndex(function (d) { return d.id === id; }); return DIAS[(i + 1) % 7]; }
  function reintegrosDia(dia, ent) {
    return promosBanco().filter(function (p) { return (!ent || ent === '*' || p.entidad === ent) && (p.dias || []).some(function (d) { return norm(d) === dia; }) && pPct(p) > 0; });
  }
  function notaPago() {
    var n = $('payNote'); if (!n) return;
    var sig = diaSiguiente(S.dia), act = reintegrosDia(S.dia, S.entidad);
    var txt = act.length
      ? act.map(function (p) { return entNombre(p.entidad) + ' ' + resumenPromo(p) + ' en ' + p.tiendas.map(function (t) { return t === '*' ? 'todas' : (DATA.tiendas[t] || {}).nombre || t; }).join(', '); }).join(' · ')
      : (S.entidad && S.entidad !== '*' ? 'Sin reintegros de ' + entNombre(S.entidad) + ' · cuotas sin interés de cada tienda' : 'Cuotas sin interés activas en tiendas oficiales');
    n.innerHTML = '<span class="pn-ico" aria-hidden="true">💳</span> <b>' + esc(diaNombre(S.dia)) + ':</b> ' + esc(txt) +
      ' <span class="pn-sep" aria-hidden="true">·</span> <button type="button" class="pn-link" data-dia-ir="' + sig.id + '">Ver promociones bancarias ' + (S.dia === hoy ? 'de mañana (' + sig.n + ')' : 'del ' + sig.n.toLowerCase()) + ' →</button>';
  }
  function refrescar() { notaPago(); render(); if (fichaAbierta()) { F.ent = S.entidad || '*'; F.dia = S.dia; renderFicha(); } if (!$('calendario').hidden) renderCalendario(); }

  var LEGALES = {
    como: ['Cómo funciona', '<p>Relevamos automáticamente precios, talles y stock de tiendas oficiales de Argentina y los agrupamos por modelo para que veas dónde está más barato. Al tocar "Ir a la tienda" vas a la página oficial del producto y comprás ahí.</p><p>El historial de precios se arma con cada relevamiento. El analizador de tarjetas calcula reintegro = mín(precio × % / 100, tope) con las promos que publican tiendas y bancos.</p>'],
    tiendas: ['Tiendas que comparamos', ''],
    aviso: ['Aviso legal', '<p>RadarFlash no vende productos, no tiene carrito y no cobra pagos. Somos un comparador: redirigimos a la tienda oficial, que es responsable del precio, stock, envío, cambios y garantía.</p><p>Los precios se relevan automáticamente y pueden cambiar sin aviso. El precio válido es el que figura en la tienda al comprar. Los cálculos con bancos y billeteras son orientativos.</p><p>Las marcas, logos y nombres comerciales pertenecen a sus respectivos dueños y se mencionan solo para identificar productos. No tenemos relación comercial con las marcas salvo que se indique.</p>'],
    afiliados: ['Enlaces de afiliado', '<p>Algunos enlaces pueden ser de afiliado o llevar parámetros de seguimiento: si comprás a través de ellos podemos recibir una comisión, sin costo extra para vos. Eso no cambia el orden de los resultados, que siempre se ordenan por precio.</p>'],
    privacidad: ['Privacidad', '<p>No pedimos registro para usar el comparador. Favoritos, alertas, tus medios de pago elegidos y la inflación estimada se guardan en este navegador (almacenamiento local).</p><p><b>Avisos por email y WhatsApp:</b> si los activás, guardamos tu email, tu WhatsApp (opcional), los productos o filtros que seguís y los bancos que elegiste, solo para enviarte esos avisos. Lo hacemos con tu consentimiento expreso (Ley 25.326 de Protección de Datos Personales). Las ofertas de comercios aliados se envían solo si marcaste esa casilla, y tus datos no se comparten con ellos. Podés pedir el acceso, la corrección o la baja de tus datos en cualquier momento respondiendo cualquier aviso.</p><p>Medimos clics hacia las tiendas para saber qué ofertas sirven (sin identificarte). Si se activan anuncios o Google Analytics, pueden usar cookies según su propia política.</p>']
  };
  function abrirLegal(k) {
    var L = LEGALES[k]; if (!L) return;
    var body = k === 'tiendas' ? '<ul>' + Object.keys(DATA.tiendas).map(function (t) { var x = DATA.tiendas[t]; return '<li>' + (safeUrl(x.web) ? '<a href="' + esc(x.web) + '" target="_blank" rel="noopener">' + esc(x.nombre) + '</a>' : esc(x.nombre)) + '</li>'; }).join('') + '</ul>' : L[1];
    $('legalBody').innerHTML = '<div class="legal-in"><h2 id="legalTitle">' + esc(L[0]) + '</h2>' + body + '</div>';
    $('legal').showModal ? $('legal').showModal() : $('legal').setAttribute('open', '');
  }

  function eventos() {
    var t;
    $('q').addEventListener('input', function (e) {
      clearTimeout(t);
      t = setTimeout(function () {
        S.q = e.target.value.trim();
        if (S.q) { if (S.vista !== 'list') irListado({ titulo: 'Resultados' }); else renderGrid(); }
        // borrar la búsqueda NO borra los filtros tildados (marca, talle, categoría…): solo vuelve al inicio si no hay ninguno
        else if (S.vista === 'list' && !S.extra && !S.cat && !S.rubro && !S.marca && !hayFacetas()) irInicio(); else renderGrid();
      }, 200);
    });
    $('searchForm').addEventListener('submit', function (e) { e.preventDefault(); S.q = $('q').value.trim(); irListado({ titulo: 'Resultados' }); });
    $('tbCat').addEventListener('change', function (e) { var v = e.target.value; S.cat = v.indexOf('c:') === 0 ? v.slice(2) : ''; S.rubro = v.indexOf('r:') === 0 ? v.slice(2) : ''; irListado({ titulo: S.cat || (RUBROS.filter(function (r) { return r.id === S.rubro; })[0] || {}).n || 'Productos' }); });
    $('tbMarca').addEventListener('change', function (e) { S.marca = e.target.value; irListado({ titulo: S.marca || 'Productos' }); });
    $('tbTalle').addEventListener('change', function (e) { S.talle = e.target.value; render(); });
    $('selEntidad').addEventListener('change', function (e) { S.entidad = e.target.value; guardarLocal(); refrescar(); });
    $('selDia').addEventListener('change', function (e) { S.dia = e.target.value; refrescar(); });
    $('sort').addEventListener('change', function (e) { S.sort = e.target.value; guardarLocal(); renderGrid(); });
    $('btnHome').addEventListener('click', irInicio);
    document.addEventListener('click', function (e) { if (e.target.closest('[data-crumb-home]')) { e.preventDefault(); cerrarFicha(true); irInicio(); } });
    $('fMulti').addEventListener('change', function (e) { S.multi = e.target.checked; syncFiltrosX(); renderGrid(); });
    $('fSale').addEventListener('change', function (e) { S.sale = e.target.checked; renderGrid(); });
    $('btnReset').addEventListener('click', function () { S.q = S.cat = S.rubro = S.marca = S.talle = S.gen = ''; S.extra = null; S.multi = S.sale = false; S.tiendas = {}; S.tienda = ''; S.offMin = 0; S.soloMin = S.conPromo = S.otroDia = false; S.pmin = S.pmax = 0; limpiarFacetas(); syncFiltrosX(); $('q').value = ''; $('fMulti').checked = $('fSale').checked = false; montarControles(); syncToolbar(); renderGrid(); });
    $('fToggle').addEventListener('click', function () { var o = $('filters').classList.toggle('open'); this.setAttribute('aria-expanded', o); });
    $('btnFavs').addEventListener('click', function () { S.soloFavs = !S.soloFavs; this.setAttribute('aria-pressed', S.soloFavs); if (S.soloFavs) irListado({ titulo: 'Tus favoritos' }); else irInicio(); });
    $('btnCal').addEventListener('click', toggleCal);
    eventosChipsFlechas();
    $('heroPrev').addEventListener('click', function () { irSlide(hero.i - 1); autoHero(); });
    $('heroNext').addEventListener('click', function () { irSlide(hero.i + 1); autoHero(); });
    $('heroDots').addEventListener('click', function (e) { var d = e.target.closest('[data-dot]'); if (d) { irSlide(+d.getAttribute('data-dot')); autoHero(); } });
    $('heroTrack').addEventListener('click', function (e) { var d = e.target.closest('.s-dots [data-dot]'); if (d) { irSlide(+d.getAttribute('data-dot')); autoHero(); } });
    var he = document.querySelector('.hero'); he.addEventListener('mouseenter', function () { clearInterval(hero.t); }); he.addEventListener('mouseleave', autoHero);
    // swipe táctil en el carrusel
    var hx = null, hy = null;
    he.addEventListener('touchstart', function (e) { hx = e.touches[0].clientX; hy = e.touches[0].clientY; clearInterval(hero.t); }, { passive: true });
    he.addEventListener('touchend', function (e) {
      if (hx == null) return; var dx = e.changedTouches[0].clientX - hx, dy = e.changedTouches[0].clientY - hy; hx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) irSlide(hero.i + (dx < 0 ? 1 : -1));
      autoHero();
    }, { passive: true });

    document.addEventListener('click', function (e) {
      if (e.target.closest('a[data-out]')) return;
      var x;
      if ((x = e.target.closest('[data-alerta]'))) { abrirAlerta(x.getAttribute('data-alerta')); return; }
      if ((x = e.target.closest('[data-hist]'))) { abrirFicha(x.getAttribute('data-hist')); setTimeout(function () { var h = $('secHist'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80); return; }
      if ((x = e.target.closest('[data-copiar]'))) { var cod = x.getAttribute('data-copiar'); (navigator.clipboard ? navigator.clipboard.writeText(cod) : Promise.reject()).then(function () { x.textContent = '¡Copiado!'; }, function () { x.textContent = cod; }); return; }
      if ((x = e.target.closest('[data-fav]'))) {
        var id = x.getAttribute('data-fav'), on = !store.favs[id]; if (on) store.favs[id] = 1; else delete store.favs[id];
        guardarLocal(); contarFavs();
        document.querySelectorAll('[data-fav="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]').forEach(function (b) {   // solo los botones de ese producto
          b.setAttribute('aria-pressed', String(on));
          if (b.classList.contains('fav')) b.textContent = on ? '♥' : '♡';
          else b.textContent = on ? '♥ Guardado' : '♡ Favorito';
        });
        if (S.soloFavs && S.vista === 'list') renderGrid();   // en "Tus favoritos" sí cambia la lista
        return;
      }
      if ((x = e.target.closest('[data-hthumb]'))) { var sl = x.closest('.s-img'), im = sl && sl.querySelector('.s-shoe img'); if (im) { im.removeAttribute('srcset'); im.src = x.getAttribute('data-hthumb'); } sl.querySelectorAll('[data-hthumb]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === x)); }); return; }
      if ((x = e.target.closest('[data-dia-ir]'))) { var enNota = !!x.closest('#payNote'); S.dia = x.getAttribute('data-dia-ir'); $('selDia').value = S.dia; refrescar(); if (!enNota) { if ($('calendario').hidden) toggleCal(); else renderCalendario(); } return; }
      if ((x = e.target.closest('[data-strip-alertas]'))) { $('btnMisAlertas').click(); return; }
      if ((x = e.target.closest('#btNext'))) { var rl = $('btRail'); rl.scrollBy({ left: rl.scrollLeft + rl.clientWidth >= rl.scrollWidth - 4 ? -rl.scrollWidth : rl.clientWidth, behavior: 'smooth' }); return; }
      if ((x = e.target.closest('[data-close-cal]'))) { e.preventDefault(); cerrarCal(); return; }
      if ((x = e.target.closest('[data-cal-toggle]'))) { e.preventDefault(); if ($('calendario').hidden) toggleCal(); else cerrarCal(); return; }
      if ((x = e.target.closest('[data-open-cal]'))) { e.preventDefault(); if ($('calendario').hidden) toggleCal(); else $('calendario').scrollIntoView({ behavior: 'smooth' }); return; }
      if ((x = e.target.closest('[data-legal]'))) { e.preventDefault(); abrirLegal(x.getAttribute('data-legal')); return; }
      if ((x = e.target.closest('[data-close-legal]'))) { $('legal').close(); return; }
      if ((x = e.target.closest('[data-hc]'))) { S.hc = x.getAttribute('data-hc'); renderChipsHome(); renderHomeGrid(); return; }
      if ((x = e.target.closest('#btnVerTodo'))) { var hc = hcActual(); irListado({ extra: Object.assign({ homeSport: true }, hc.f), titulo: hc.id === 'todo' ? 'Ofertas urbano deportivas' : hc.t }); return; }
      if ((x = e.target.closest('[data-q]'))) {
        var k = x.getAttribute('data-q'); S.cat = S.rubro = S.marca = ''; syncToolbar();
        if (k === 'sale') irListado({ extra: { sale: true }, titulo: 'Sale', sort: 'off' });
        if (k === 'nuevo') irListado({ extra: { nuevo: true }, titulo: 'Nuevos ingresos', sort: 'nuevo' });
        if (k === 'bajo') irListado({ extra: { max: 50000 }, titulo: 'Menos de $50.000', sort: 'precio' });
        if (k === 'multi') { S.multi = true; $('fMulti').checked = true; irListado({ titulo: 'Comparables en 2+ tiendas', sort: 'relevantes' }); }
        return;
      }
      if ((x = e.target.closest('[data-k]'))) {
        var v = x.getAttribute('data-k'); if (v === 'marcas') return; limpiarFacetas(); S.cat = S.rubro = S.marca = ''; S.gen = ''; sincGen();
        if (v === 'marcas') return;
        if (v === 'home') { irInicio(); return; }
        if (v === 'sale') { syncToolbar(); irListado({ extra: { sale: true }, titulo: 'Sale', sort: 'off' }); return; }
        if (v === 'dep' || v === 'moda') { syncToolbar(); irListado({ extra: { tag: v }, titulo: v === 'dep' ? 'Deportes' : 'Moda' }); return; }
        if (v.indexOf('r:') === 0) S.rubro = v.slice(2);
        if (v.indexOf('m:') === 0) S.marca = v.slice(2);
        syncToolbar();
        if (v.indexOf('g:') === 0) { S.gen = v.slice(2); sincGen(); irListado({ titulo: v.slice(2) }); return; }
        irListado({ titulo: x.textContent.replace('▾', '').replace('🔥', '').trim() });
        return;
      }
      if ((x = e.target.closest('[data-htienda]'))) {
        limpiarFacetas(); S.cat = S.rubro = S.marca = ''; S.gen = ''; sincGen(); syncToolbar();
        var tid = x.getAttribute('data-htienda'), cpx = x.getAttribute('data-hcp') || '';
        S.fx.tienda[tid] = 1;
        irListado({ extra: cpx ? { homeSport: true, tienda: tid, cp: cpx } : { homeSport: true, tienda: tid },
          titulo: (DATA.tiendas[tid] ? DATA.tiendas[tid].nombre : tid) + (cpx ? ' · ' + cpx : ''), sort: 'off' });
        return;
      }
      if ((x = e.target.closest('[data-hmarca]'))) {
        limpiarFacetas(); S.cat = S.rubro = ''; S.gen = ''; sincGen(); S.marca = x.getAttribute('data-hmarca'); syncToolbar();
        irListado({ extra: { homeSport: true }, titulo: S.marca }); return;
      }
      if ((x = e.target.closest('[data-marca]'))) { S.cat = S.rubro = ''; S.marca = x.getAttribute('data-marca'); syncToolbar(); irListado({ titulo: S.marca }); return; }
      if ((x = e.target.closest('[data-rubro]'))) { S.cat = S.marca = ''; S.rubro = x.getAttribute('data-rubro'); syncToolbar(); irListado({ titulo: x.querySelector('b').textContent }); return; }
      if ((x = e.target.closest('[data-sec]'))) { var sec = SECCIONES.filter(function (s) { return s.id === x.getAttribute('data-sec'); })[0]; irListado({ extra: Object.assign({ homeSport: true }, sec.f), titulo: sec.t, sort: sec.o }); return; }
      if ((x = e.target.closest('[data-rail]'))) { var r = $('rail-' + x.getAttribute('data-rail')); r.scrollBy({ left: +x.getAttribute('data-dir') * r.clientWidth * 0.9, behavior: 'smooth' }); return; }
      if ((x = e.target.closest('[data-open]'))) abrirFicha(x.getAttribute('data-open'));
    });

    document.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('pb-all')) pbAbierto = e.target.open; }, true);
    $('ficha').addEventListener('click', function (e) {
      if (!e.target.closest('[data-ver-ana]')) return;
      var d = $('fichaAna'); if (!d) return;
      d.open = true; F.anaOpen = true;
      d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('ficha').addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('pdp-more')) F.anaOpen = e.target.open; }, true);
    $('ficha').addEventListener('click', function (e) {
      var x;
      if ((x = e.target.closest('#fichaClose'))) { cerrarFicha(); return; }
      if ((x = e.target.closest('[data-talle]'))) { F.talle = x.getAttribute('data-talle'); renderFicha(); return; }
      if ((x = e.target.closest('[data-img]'))) { verFoto(x); return; }
      if ((x = e.target.closest('[data-anadia]'))) { F.dia = x.getAttribute('data-anadia'); renderFicha(); return; }
      if ((x = e.target.closest('[data-rango]'))) { F.rango = +x.getAttribute('data-rango'); F.desde = F.hasta = ''; renderFicha(); return; }
    });
    $('ficha').addEventListener('change', function (e) {
      if (e.target.id === 'anaEnt') { F.ent = e.target.value; renderFicha(); }
      if (e.target.id === 'tblTalle') { F.talle = e.target.value; renderFicha(); }
      if (e.target.id === 'anaDia') { F.dia = e.target.value; renderFicha(); }
      if (e.target.id === 'hDesde' || e.target.id === 'hHasta') { F.desde = $('hDesde').value; F.hasta = $('hHasta').value; if (F.desde && F.hasta && F.desde > F.hasta) { var tmp = F.desde; F.desde = F.hasta; F.hasta = tmp; } renderFicha(); }
    });
    $('ficha').addEventListener('submit', function (e) {
      if (e.target.id !== 'alertForm') return;
      e.preventDefault();
      var v = parseFloat($('alertVal').value); if (!(v > 0)) { $('alertVal').focus(); return; }
      store.alertas[F.id] = { objetivo: v, visto: BY_ID[F.id].precio_min, nombre: BY_ID[F.id].nombre };
      guardarLocal(); renderFicha(); revisarAlertas();
    });
    window.addEventListener('hashchange', desdeHash);
    window.addEventListener('popstate', desdeHash);
    eventosMenu();
    $('qchips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-linea]'); if (!b) return;
      var v = b.getAttribute('data-linea'); S.linea = S.linea === v ? '' : v; renderGrid();
    });
    $('btnFiltros').addEventListener('click', function () {
      if (esMovil()) { if ($('filters').classList.contains('open')) cerrarDrawer(); else abrirDrawer(); return; }
      S.filtrosVisibles = !S.filtrosVisibles; colsMemo.w = 0;   // cambian las columnas de la grilla
      $('viewList').classList.toggle('sin-filtros', !S.filtrosVisibles);
      this.setAttribute('aria-expanded', S.filtrosVisibles);
      $('btnFiltrosTxt').textContent = S.filtrosVisibles ? 'Ocultar filtros' : 'Mostrar filtros';
      $('sideAds').removeAttribute('data-n'); renderGrid();
    });
    var rz;
    window.addEventListener('resize', function () {
      if (!esMovil() && document.body.classList.contains('drawer-open')) cerrarDrawer();
      if ($('drwPayIn')) ubicarPagos();
      clearTimeout(rz);
      rz = setTimeout(function () {
        if (S.vista !== 'list') return;
        colsMemo.w = 0; var m = esMovil(), c = m ? 1 : colsCache();
        if (m !== gridLayout.movil || c !== gridLayout.cols) { $('sideAds').removeAttribute('data-n'); renderGrid(); }
      }, 200);
    });
  }
  function toggleCal() { var c = $('calendario'); c.hidden = !c.hidden; marcarCal(); if (!c.hidden) { renderCalendario(); c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
  function marcarCal() {
    var abierto = !$('calendario').hidden;
    $('btnCal').setAttribute('aria-expanded', abierto);
    document.querySelectorAll('[data-cal-toggle]').forEach(function (b) { b.textContent = abierto ? 'Cerrar promos bancarias ✕' : 'Ver promos bancarias'; b.setAttribute('aria-expanded', abierto); b.classList.toggle('on', abierto); });
  }
  function cerrarCal() { var c = $('calendario'); if (c.hidden) return; var top = c.getBoundingClientRect().top; c.hidden = true; marcarCal(); if (top < 0) c.scrollIntoView({ block: 'start' }); }
  function contarFavs() { var n = Object.keys(store.favs).filter(function (id) { return BY_ID[id]; }).length; $('favCount').textContent = n || ''; }
  function revisarAlertas() {
    var hits = Object.keys(store.alertas).filter(function (id) { return BY_ID[id] && BY_ID[id].precio_min <= store.alertas[id].objetivo; });
    var b = $('alertBanner'); b.hidden = !hits.length;
    if (hits.length) b.innerHTML = '🔔 Bajó de tu precio objetivo: ' + hits.map(function (id) { return '<button class="btn-link" type="button" data-open="' + esc(id) + '">' + esc(BY_ID[id].nombre) + ' (' + $$(BY_ID[id].precio_min) + ')</button>'; }).join(', ');
  }
  function desdeHash() {
    var m = /#p=([^&]+)/.exec(location.hash);
    if (m) { var id = decodeURIComponent(m[1]); if (!fichaAbierta() || F.id !== id) abrirFicha(id, true); }
    else if (fichaAbierta()) cerrarFicha(true);
  }

  /* =================================================================
     FUNCIONES TRAÍDAS DE "PROYECTO X" (radarflash-ar.github.io/radarflash)
     ================================================================= */

  /* --- Señal de precio: ¿el descuento es real? ¿es buen momento? --- */
  var SENAL_ORDEN = { minimo: 0, justo: 1, estable: 2, sin_datos: 3, caro: 4, suba: 5 };
  var SENAL_TXT = {
    minimo: 'Precio más bajo registrado', justo: 'Precio justo', estable: 'Precio estable',
    caro: 'Más caro que su promedio', suba: 'Subió hace poco', sin_datos: 'Historial en construcción'
  };
  function calcularSenal(p) {
    var h = historialProducto(p, isoMenos(90), HOY_ISO), pts = h.puntos;
    var hoyMin = Math.min.apply(null, p.ofertas.map(function (o) { return o.precio; }));
    var res = { k: 'sin_datos', esMin: false, puntos: pts.length, falsoAntes: false };
    if (pts.length >= 2) {
      var min = Math.min.apply(null, pts.map(function (x) { return x.min; }));
      var prom = pts.reduce(function (a, x) { return a + x.min; }, 0) / pts.length;
      var prev = pts[pts.length - 2].min;
      res.esMin = pts.length >= 3 && hoyMin <= min * 1.005;   // con menos de 3 fechas no afirmamos "mínimo"
      if (hoyMin > prev * 1.15) res.k = 'suba';
      else if (pts.length < 3) res.k = 'sin_datos';
      else if (res.esMin) res.k = 'minimo';
      else if (hoyMin < prom * 0.98) res.k = 'justo';
      else if (hoyMin > prom * 1.05) res.k = 'caro';
      else res.k = 'estable';
      // "Antes" inflado: con 5+ días de historial, el precio de lista nunca se vio como precio real
      var maxReal = Math.max.apply(null, pts.map(function (x) { return x.max; }));
      var lista = Math.max.apply(null, p.ofertas.map(function (o) { return o.precio_lista || 0; }));
      if (pts.length >= 5 && lista && maxReal < lista * 0.8) res.falsoAntes = true;
    }
    res.txt = SENAL_TXT[res.k];
    return res;
  }
  function chipSenal(p, grande) {
    var s = p._senal; if (!s) return '';
    return '<span class="senal senal-' + s.k + (grande ? ' grande' : '') + '" title="Según nuestro historial de precios">' + esc(s.txt) + '</span>' +
      (s.falsoAntes ? '<span class="senal senal-suba' + (grande ? ' grande' : '') + '">El "antes" nunca se vio en el historial</span>' : '');
  }

  /* --- Mini curva de precio para las tarjetas --- */
  function sparkMini(p) {
    var pts = historialProducto(p, isoMenos(90), HOY_ISO).puntos;
    if (pts.length < 2) return '';
    var v = pts.map(function (x) { return x.min; }), mn = Math.min.apply(null, v), mx = Math.max.apply(null, v), w = 72, h = 22;
    var d = v.map(function (y, i) { return (i ? 'L' : 'M') + (i * w / (v.length - 1)).toFixed(1) + ' ' + (mx === mn ? h / 2 : h - 2 - (y - mn) / (mx - mn) * (h - 4)).toFixed(1); }).join(' ');
    var baja = v[v.length - 1] <= v[0];
    return '<svg class="spark ' + (baja ? 'baja' : 'sube') + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* --- ¿Hay otro día de la semana más barato con tus medios de pago? --- */
  function otroDiaMejor(p, ofs) {
    var ent = S.entidad || '*';
    var hoyR = mejorDelProducto(p, ofs, ent, S.dia); if (!hoyR) return null;
    var best = null;
    DIAS.forEach(function (d) {
      if (d.id === S.dia) return;
      var r = mejorDelProducto(p, ofs, ent, d.id);
      if (r && r.final < hoyR.final - 1 && (!best || r.final < best.r.final)) best = { d: d, r: r };
    });
    return best ? { d: best.d, r: best.r, ahorro: hoyR.final - best.r.final } : null;
  }

  /* --- Valor actual de las cuotas (con inflación mensual estimada) --- */
  function valorActualCuotas(total, n, tasaPct) {
    var c = total / n, i = (tasaPct || 0) / 100;
    if (!i) return total;
    var va = 0; for (var k = 1; k <= n; k++) va += c / Math.pow(1 + i, k);   // primera cuota al mes siguiente
    return va;
  }
  function htmlValorCuotas(o, n) {
    var tasa = store.tasa != null ? store.tasa : CONFIG.TASA_MENSUAL;
    var va = valorActualCuotas(o.precio, n, tasa);
    return '<div class="va-cuotas" data-precio="' + o.precio + '" data-n="' + n + '"><label>¿Cuánto valen hoy ' + n + ' cuotas de ' + $$(o.precio / n) + '? Inflación mensual estimada ' +
      '<input type="number" id="tasaInf" min="0" max="30" step="0.1" value="' + tasa + '" inputmode="decimal"> %</label>' +
      '<p id="vaRes">Equivale a pagar hoy <b>' + $$(va) + '</b> en lugar de ' + $$(o.precio) + '. <small>Es una estimación para comparar con el pago de contado, no una oferta.</small></p></div>';
  }

  /* --- Cupones por tienda (promos_bancos.json → "cupones") --- */
  function cuponesDe(t) { return (PROMOS.cupones || []).filter(function (c) { return vigente(c) && (c.tienda === t || c.tienda === '*'); }); }
  function htmlCupones(t) {
    return cuponesDe(t).map(function (c) {
      return '<span class="cupon"><b>' + esc(c.codigo) + '</b> ' + esc(c.descripcion || '') + ' <button type="button" class="btn-txt" data-copiar="' + esc(c.codigo) + '">Copiar</button>' + linkBases(c.fuente) + '</span>';
    }).join('');
  }

  /* --- Medición de clics salientes (GA4 opcional + endpoint propio opcional) --- */
  function cargarGA() {
    if (!CONFIG.GA4_ID || window.gtag) return;
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CONFIG.GA4_ID);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date()); window.gtag('config', CONFIG.GA4_ID, { anonymize_ip: true });
  }
  function track(evento, datos) {
    try { if (window.gtag && CONFIG.GA4_ID) window.gtag('event', evento, datos || {}); } catch (e) { /* sin medición */ }
  }
  function trackOutbound(a) {
    var tienda = a.getAttribute('data-out'), card = a.closest('[data-pid]');
    var datos = { tienda: tienda, producto: card ? card.getAttribute('data-pid') : (F.id || ''), url: a.href, transport_type: 'beacon' };
    track('click_tienda', datos);
    if (CONFIG.TRACK_URL && navigator.sendBeacon) {
      try { navigator.sendBeacon(CONFIG.TRACK_URL, new Blob([JSON.stringify(Object.assign({ fecha: new Date().toISOString() }, datos))], { type: 'text/plain' })); } catch (e) { /* nada */ }
    }
  }

  /* --- ¿Con qué pagás? (varios medios a la vez) --- */
  function renderPay() {
    var box = $('payChips'); if (!box) return;
    var m = store.medios || [];
    box.innerHTML = '<button type="button" class="pchip" data-medio="*" aria-pressed="' + (!m.length) + '">Mostrame todas las promos</button>' +
      entidadesReales().map(function (e) { return '<button type="button" class="pchip" data-medio="' + esc(e.id) + '" aria-pressed="' + (m.indexOf(e.id) > -1) + '">' + esc(e.nombre) + '</button>'; }).join('');
    var nota = $('payHint');
    if (nota) nota.textContent = m.length ? 'Calculamos tu precio final con ' + m.map(entNombre).join(', ') + '.' : 'Elegí tus bancos o billeteras y calculamos tu precio final.';
  }
  function toggleMedio(id) {
    var m = store.medios || [];
    if (id === '*') m = [];
    else if (m.indexOf(id) > -1) m = m.filter(function (x) { return x !== id; });
    else m = m.concat([id]);
    store.medios = m; S.entidad = '*';
    guardarLocal(); renderPay();
    var sel = $('selEntidad'); if (sel) sel.value = '*';
    refrescar();
  }

  /* --- Avisos y alertas --- */
  function emailOk(e) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(e || '').trim()); }
  function telAR(t) {   // código de área sin 0 + número sin 15 → +549XXXXXXXXXX
    var d = String(t || '').replace(/\D/g, '').replace(/^54/, '').replace(/^9/, '').replace(/^0/, '');
    d = d.replace(/^(\d{2,4})15(\d{6,8})$/, '$1$2');
    return d.length === 10 ? '+549' + d : null;
  }
  function contarAlertas() {
    var n = Object.keys(store.alertas).filter(function (id) { return BY_ID[id]; }).length + (store.avisos || []).length;
    var c = $('alertCount'); if (c) c.textContent = n || '';
  }
  function bancosForm(sel) {
    return '<div class="ttl">¿Con qué bancos o billeteras pagás?</div><p class="meta">Elegí todos los que tengas: calculamos tu precio final y te avisamos los días que tengan promo.</p><div class="chips bancos-form">' +
      CONFIG.BANCOS_LISTA.map(function (b) { return '<label class="bchip"><input type="checkbox" name="bancos" value="' + esc(b) + '"' + (sel.indexOf(b) > -1 ? ' checked' : '') + '><span>' + esc(b) + '</span></label>'; }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" name="diasPromo" checked> Avisame los días que mi banco tenga promos en las tiendas de RadarFlash</label>';
  }
  function contactoForm() {
    var c = store.contacto || {};
    return '<div class="form-2"><label>Email<input type="email" name="email" placeholder="tu@email.com" autocomplete="email" value="' + esc(c.email || '') + '"></label>' +
      '<label>WhatsApp' + (CONFIG.TELEFONO_OBLIGATORIO ? '' : ' <small>(opcional)</small>') + '<input type="tel" name="wa" placeholder="341 555 1234" autocomplete="tel-national" value="' + esc(c.waTxt || '') + '"><small>Código de área sin 0 y número sin 15</small></label></div>' +
      '<label class="check legal-check"><input type="checkbox" name="acepto"> Acepto que RadarFlash guarde mi email y mi WhatsApp para avisarme de los productos que sigo, según la <a href="#privacidad" data-legal="privacidad">política de privacidad</a>. Me puedo dar de baja cuando quiera.</label>' +
      '<label class="check legal-check"><input type="checkbox" name="marketing"> Opcional: también quiero recibir ofertas personalizadas de comercios aliados, enviadas por RadarFlash. Mis datos no se comparten con los comercios.</label>' +
      '<p class="form-err" role="alert" hidden></p>';
  }
  function abrirDlg(html) {
    $('dlgBody').innerHTML = html;
    var d = $('dlg'); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
    var f = d.querySelector('input:not([type=checkbox]):not([type=radio]), select'); if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 30);
  }
  function cerrarDlg() { var d = $('dlg'); if (d.open) { if (d.close) d.close(); else d.removeAttribute('open'); } }
  function abrirAvisosGeneral() {
    var marcas = {}; DATA.productos.forEach(function (p) { if (p.marca) marcas[p.marca] = 1; });
    abrirDlg('<form class="dlg-form" id="formAvisos" novalidate><h2>Avisos de ofertas para vos</h2>' +
      '<div class="form-2"><label>Marca<select name="marca"><option value="">Todas las marcas</option>' + Object.keys(marcas).sort().map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select></label>' +
      '<label>Qué buscás<select name="rubro"><option value="">Todo</option>' + RUBROS.map(function (r) { return '<option value="' + r.id + '">' + esc(r.n) + '</option>'; }).join('') + '</select></label>' +
      '<label>Tu talle <small>(opcional)</small><input name="talle" placeholder="Ej.: 42 o M"></label>' +
      '<label>Descuento mínimo<select name="off"><option value="30">30% o más</option><option value="40" selected>40% o más</option><option value="50">50% o más</option></select></label></div>' +
      bancosForm(store.bancosAviso || []) + contactoForm() +
      '<button class="btn btn-go btn-full" type="submit">Quiero los avisos</button><p class="note">Te llega un aviso por email y WhatsApp el día que se cumpla. La primera vez te pedimos confirmar el email.</p></form>');
  }
  function abrirAlerta(id) {
    var p = BY_ID[id]; if (!p) return;
    var o = p.ofertas.slice().sort(function (a, b) { return a.precio - b.precio; })[0], a = store.alertas[id] || {};
    abrirDlg('<form class="dlg-form" id="formAlerta" data-id="' + esc(id) + '" novalidate><h2>Avisame cuando baje</h2>' +
      '<div class="dlg-prod">' + imgTag(p.imagen, '') + '<div><b>' + esc(p.nombre) + '</b><small>Hoy ' + $$(o.precio) + ' en ' + esc(tiendaNombre(o)) + '</small></div></div>' +
      '<div class="ttl">¿Cuándo te avisamos?</div>' +
      '<label class="radio"><input type="radio" name="tipo" value="baja"' + (a.tipo !== 'menos' ? ' checked' : '') + '> Cuando baje de precio</label>' +
      '<label class="radio"><input type="radio" name="tipo" value="menos"' + (a.tipo === 'menos' ? ' checked' : '') + '> Cuando cueste menos de $ <input type="number" name="objetivo" min="1" step="any" value="' + Math.round((a.objetivo || o.precio * 0.9) / 100) * 100 + '"></label>' +
      '<label>Tu talle <small>(opcional)</small><input name="talle" placeholder="Ej.: 42" value="' + esc(a.talle || F.talle || '') + '"></label>' +
      bancosForm(store.bancosAviso || []) + contactoForm() +
      '<button class="btn btn-go btn-full" type="submit">Activar alerta</button>' + (store.alertas[id] ? '<button class="btn btn-full" type="button" data-quitar-alerta="' + esc(id) + '">Quitar esta alerta</button>' : '') +
      '<p class="note">Te llega un aviso por email y WhatsApp el día que se cumpla. La primera vez te pedimos confirmar el email.</p></form>');
  }
  function leerContacto(f) {
    var err = f.querySelector('.form-err'), email = f.email.value.trim(), waTxt = f.wa.value.trim(), wa = waTxt ? telAR(waTxt) : null, msg = '';
    if (!emailOk(email)) msg = 'Revisá el email.';
    else if (waTxt && !wa) msg = 'Revisá el WhatsApp: código de área sin 0 y número sin 15 (10 dígitos).';
    else if (CONFIG.TELEFONO_OBLIGATORIO && !wa) msg = 'Dejanos tu WhatsApp para avisarte.';
    else if (!f.acepto.checked) msg = 'Para avisarte necesitamos que aceptes guardar tu email y WhatsApp.';
    err.hidden = !msg; err.textContent = msg;
    if (msg) return null;
    var bancos = [].slice.call(f.querySelectorAll('input[name=bancos]:checked')).map(function (x) { return x.value; });
    store.contacto = { email: email, waTxt: waTxt }; store.bancosAviso = bancos;
    return { email: email, whatsapp: wa, bancos: bancos, dias_promo: !!(f.diasPromo && f.diasPromo.checked), marketing: !!f.marketing.checked };
  }
  function enviarAlta(payload) {
    if (!CONFIG.ALERTAS_URL) { console.info('[RadarFlash] ALERTAS_URL vacío: la alerta quedó guardada solo en este navegador.', payload); return Promise.resolve(false); }
    // text/plain evita el "preflight" CORS en servicios simples (Apps Script, etc.)
    return fetch(CONFIG.ALERTAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.ok || r.type === 'opaque'; }).catch(function () { return false; });
  }
  function confirmar(titulo, texto) {
    abrirDlg('<div class="dlg-form dlg-ok"><h2>' + esc(titulo) + '</h2><p>' + texto + '</p><button class="btn btn-go btn-full" type="button" data-cerrar-dlg>Listo</button></div>');
  }
  function submitAvisos(f) {
    var c = leerContacto(f); if (!c) return;
    var av = { id: 'a' + Date.now(), marca: f.marca.value, rubro: f.rubro.value, talle: f.talle.value.trim(), off: +f.off.value, creado: HOY_ISO };
    store.avisos = (store.avisos || []).concat([av]); guardarLocal(); contarAlertas();
    track('alta_avisos', { marca: av.marca, rubro: av.rubro, off: av.off });
    enviarAlta(Object.assign({ accion: 'alta', tipo: 'general' }, av, c)).then(function (ok) {
      confirmar('¡Listo!', ok ? 'Te vamos a avisar por email' + (c.whatsapp ? ' y WhatsApp' : '') + ' cuando aparezca una oferta para vos. Revisá tu correo para confirmar el email.'
        : 'Guardamos tu aviso. Cuando vuelvas a entrar te mostramos las ofertas que lo cumplan en "Mis alertas".');
    });
  }
  function submitAlerta(f) {
    var id = f.getAttribute('data-id'), p = BY_ID[id];
    var tipo = f.querySelector('input[name=tipo]:checked').value, obj = parseFloat(f.objetivo.value);
    if (tipo === 'menos' && !(obj > 0)) { var e = f.querySelector('.form-err'); e.hidden = false; e.textContent = 'Poné el precio al que querés que te avisemos.'; return; }
    var c = leerContacto(f); if (!c) return;
    store.alertas[id] = { tipo: tipo, objetivo: tipo === 'menos' ? obj : p.precio_min - 1, visto: p.precio_min, nombre: p.nombre, talle: f.talle.value.trim(), creado: HOY_ISO };
    guardarLocal(); contarAlertas(); revisarAlertas();
    track('alta_alerta', { producto: id, tipo: tipo });
    enviarAlta(Object.assign({ accion: 'alta', tipo: 'producto', producto: id, nombre: p.nombre, urls: p.ofertas.map(function (o) { return o.url; }) }, store.alertas[id], c)).then(function (ok) {
      confirmar('Alerta activada', (tipo === 'menos' ? 'Te avisamos cuando cueste menos de ' + $$(obj) : 'Te avisamos cuando baje de ' + $$(p.precio_min)) + (ok ? ' por email' + (c.whatsapp ? ' y WhatsApp' : '') + '.' : '. Mientras tanto la ves en "Mis alertas" cada vez que entres.'));
      if (fichaAbierta() && F.id === id) renderFicha();
      render();
    });
  }
  function verMisAlertas() {
    var ids = Object.keys(store.alertas).filter(function (id) { return BY_ID[id]; });
    var av = store.avisos || [];
    var html = '<div class="dlg-form"><h2>Mis alertas</h2>';
    if (!ids.length && !av.length) html += '<p>Todavía no tenés alertas. Tocá la campana 🔔 de cualquier producto o activá los avisos de ofertas.</p>';
    if (ids.length) html += '<ul class="mis">' + ids.map(function (id) {
      var a = store.alertas[id], p = BY_ID[id], ok = p.precio_min <= a.objetivo;
      return '<li class="' + (ok ? 'cumplida' : '') + '"><button type="button" class="btn-txt" data-open="' + esc(id) + '">' + esc(p.nombre) + '</button><small>' +
        (a.tipo === 'menos' ? 'Avisar debajo de ' + $$(a.objetivo) : 'Avisar si baja de ' + $$(a.visto || p.precio_min)) + ' · hoy ' + $$(p.precio_min) + (ok ? ' · <b>¡Se cumplió!</b>' : '') + '</small>' +
        '<button type="button" class="btn-txt" data-quitar-alerta="' + esc(id) + '">Quitar</button></li>';
    }).join('') + '</ul>';
    if (av.length) html += '<div class="ttl">Avisos de ofertas</div><ul class="mis">' + av.map(function (a) {
      var n = DATA.productos.filter(function (p) { return (!a.marca || p.marca === a.marca) && (!a.rubro || p.rubro === a.rubro) && maxOff(p) >= a.off && (!a.talle || p.ofertas.some(function (o) { return (o.talles_disponibles || []).indexOf(a.talle) > -1; })); }).length;
      return '<li><span>' + esc([a.marca || 'Todas las marcas', a.rubro ? (RUBROS.filter(function (r) { return r.id === a.rubro; })[0] || {}).n : 'todo', a.talle ? 'talle ' + a.talle : '', a.off + '% OFF o más'].filter(Boolean).join(' · ')) + '</span>' +
        '<small>' + n + ' ofertas lo cumplen hoy</small> <button type="button" class="btn-txt" data-ver-aviso="' + esc(a.id) + '">Ver</button> <button type="button" class="btn-txt" data-quitar-aviso="' + esc(a.id) + '">Quitar</button></li>';
    }).join('') + '</ul>';
    abrirDlg(html + '</div>');
  }
  function eventosX() {
    $('btnAvisos') && $('btnAvisos').addEventListener('click', abrirAvisosGeneral);
    $('btnMisAlertas').addEventListener('click', verMisAlertas);
    $('payChips') && $('payChips').addEventListener('click', function (e) { var b = e.target.closest('[data-medio]'); if (b) toggleMedio(b.getAttribute('data-medio')); });
    $('dlgClose').addEventListener('click', cerrarDlg);
    $('dlg').addEventListener('click', function (e) {
      if (e.target === this) { cerrarDlg(); return; }
      var x;
      if ((x = e.target.closest('[data-cerrar-dlg]'))) { cerrarDlg(); return; }
      if ((x = e.target.closest('[data-quitar-alerta]'))) { delete store.alertas[x.getAttribute('data-quitar-alerta')]; guardarLocal(); contarAlertas(); revisarAlertas(); render(); if (fichaAbierta()) renderFicha(); verMisAlertas(); return; }
      if ((x = e.target.closest('[data-quitar-aviso]'))) { var q = x.getAttribute('data-quitar-aviso'); store.avisos = (store.avisos || []).filter(function (a) { return a.id !== q; }); guardarLocal(); contarAlertas(); verMisAlertas(); return; }
      if ((x = e.target.closest('[data-ver-aviso]'))) {
        var a = (store.avisos || []).filter(function (y) { return y.id === x.getAttribute('data-ver-aviso'); })[0]; if (!a) return;
        cerrarDlg(); S.marca = a.marca || ''; S.rubro = a.rubro || ''; S.cat = ''; S.offMin = a.off; S.talle = a.talle || ''; syncToolbar(); syncFiltrosX(); irListado({ titulo: 'Tu aviso de ofertas' }); return;
      }
      if ((x = e.target.closest('[data-open]'))) { cerrarDlg(); abrirFicha(x.getAttribute('data-open')); }
    });
    $('dlg').addEventListener('submit', function (e) {
      e.preventDefault();
      if (e.target.id === 'formAvisos') submitAvisos(e.target);
      if (e.target.id === 'formAlerta') submitAlerta(e.target);
    });
    // filtros estilo X
    $('fStore').addEventListener('change', function (e) { S.tienda = e.target.value; renderGrid(); });
    $('fOff').addEventListener('change', function (e) { S.offMin = +e.target.value; renderGrid(); });
    document.querySelector('#viewList .xbar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tg]'); if (!b) return;
      var k = b.getAttribute('data-tg'); S[k] = !S[k]; b.setAttribute('aria-pressed', S[k]);
      if (k === 'multi') $('fMulti').checked = S.multi;
      renderGrid();
    });
    // clics salientes
    document.addEventListener('click', function (e) { var a = e.target.closest('a[data-out]'); if (a) trackOutbound(a); }, true);
    // valor actual de cuotas
    $('ficha').addEventListener('input', function (e) {
      if (e.target.id !== 'tasaInf') return;
      var box = e.target.closest('.va-cuotas'), t = parseFloat(String(e.target.value).replace(',', '.'));
      if (isNaN(t) || t < 0) return;
      store.tasa = t; guardarLocal();
      var va = valorActualCuotas(+box.getAttribute('data-precio'), +box.getAttribute('data-n'), t);
      $('vaRes').innerHTML = 'Equivale a pagar hoy <b>' + $$(va) + '</b> en lugar de ' + $$(+box.getAttribute('data-precio')) + '. <small>Es una estimación para comparar con el pago de contado, no una oferta.</small>';
    });
  }
  function syncFiltrosX() {
    if ($('fStore')) $('fStore').value = S.tienda;
    if ($('fOff')) $('fOff').value = String(S.offMin || 0);
    document.querySelectorAll('#viewList .xbar [data-tg]').forEach(function (b) { b.setAttribute('aria-pressed', !!S[b.getAttribute('data-tg')]); });
  }
  function montarX() {
    // "Actualizado" en la cabecera
    var m = /(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/.exec(DATA.generado || '');
    if (m && $('lastUpd')) $('lastUpd').textContent = 'Actualizado ' + (m[1] + '-' + m[2] + '-' + m[3] === HOY_ISO ? '' : m[3] + '/' + m[2] + ' ') + m[4] + ' h';
    $('fStore').innerHTML = '<option value="">Todas las tiendas</option>' + Object.keys(DATA.tiendas).map(function (t) { return '<option value="' + esc(t) + '">' + esc(DATA.tiendas[t].nombre) + '</option>'; }).join('');
    syncFiltrosX(); renderPay(); contarAlertas(); cargarGA();
    // aviso si promos_bancos.json trae datos de ejemplo vigentes
    var ej = promosBanco().some(function (p) { return /ejemplo/i.test(p.medio || '') || /ejemplo/i.test(pTexto(p)); });
    if ($('payWarn')) $('payWarn').hidden = !ej;
  }


  /* =================================================================
     MOOV (listado) + COMPARAYA (tarjetas e información del inicio)
     ================================================================= */
  // Barra de promos del día (como la franja azul de Moov), armada con promos_bancos.json
  function renderPromoBar() {
    var bar = $('promoBar'); if (!bar) return;
    var hoyP = promosBanco().filter(function (p) { return p.tiendas.some(function (t) { return t === '*' || DATA.tiendas[t]; }) && (p.dias || []).some(function (d) { return norm(d) === S.dia; }) && (+p.pct_reintegro || 0) > 0; })
      .sort(function (a, b) { return (+b.pct_reintegro || 0) - (+a.pct_reintegro || 0); })[0];
    var cuo = null;
    (PROMOS.financiacion || []).filter(function (f) { return vigente(f) && DATA.tiendas[f.tienda]; }).forEach(function (f) { var n = pCuotas(f); if (n && (!cuo || n > cuo.n)) cuo = { n: n, f: f }; });
    var tiendas = Object.keys(DATA.tiendas).length;
    var celdas = [];
    if (hoyP) celdas.push('<span class="pb-ic">💳</span><span><b>' + esc(entNombre(hoyP.entidad)) + ' ' + hoyP.pct_reintegro + '% de reintegro</b><small>' + (diaNombre(S.dia)) + ' en ' + esc(hoyP.tiendas.map(function (t) { return t === '*' ? 'todas las tiendas' : (DATA.tiendas[t] || {}).nombre || t; }).join(', ')) + (hoyP.tope_reintegro_ars ? ' · tope ' + $$(hoyP.tope_reintegro_ars) : '') + '</small></span>');
    else celdas.push('<span class="pb-ic">💳</span><span><b>Sin reintegros cargados para el ' + diaNombre(S.dia).toLowerCase() + '</b><small>Mirá qué día conviene en "Promos"</small></span>');
    if (cuo) celdas.push('<span class="pb-ic">🗓️</span><span><b>Hasta ' + cuo.n + ' cuotas sin interés</b><small>en ' + esc((DATA.tiendas[cuo.f.tienda] || {}).nombre || cuo.f.tienda) + (cuo.f.minimo_compra ? ' desde ' + $$(cuo.f.minimo_compra) : '') + '</small></span>');
    celdas.push('<span class="pb-ic">🔎</span><span><b>' + DATA.productos.length + ' productos en ' + tiendas + ' tiendas oficiales</b><small>Precios reales, sin recargos</small></span>');
    bar.innerHTML = celdas.map(function (c) { return '<div class="pb-cell">' + c + '</div>'; }).join('') + htmlTodasTarjetas();
  }
  // Desplegable: todas las tarjetas, bancos y billeteras con sus beneficios (cualquier día) + cuotas de cada tienda
  var pbAbierto = false;
  function htmlTodasTarjetas() {
    var porEnt = {};
    promosBanco().filter(function (p) { p.tiendas = p.tiendas || ['*']; return !p.ejemplo && p.tiendas.some(function (t) { return t === '*' || DATA.tiendas[t]; }); }).forEach(function (p) { (porEnt[p.entidad] = porEnt[p.entidad] || []).push(p); });
    var ents = Object.keys(porEnt).sort(function (a, b) { return entNombre(a).localeCompare(entNombre(b)); });
    var hoyId = hoy;
    var filas = ents.map(function (e) {
      return porEnt[e].map(function (p, i) {
        var esHoy = (p.dias || []).some(function (d) { return norm(d) === hoyId; }) || !(p.dias || []).length;
        return '<tr>' + (i === 0 ? '<th rowspan="' + porEnt[e].length + '" scope="rowgroup">' + esc(entNombre(e)) + '</th>' : '') +
          '<td>' + esc(resumenPromo(p)) + (p.verificado ? '' : ' <em>(a confirmar)</em>') + '</td><td>' + esc(diasTxt(p.dias)) + (esHoy ? ' <span class="pb-hoy">Hoy</span>' : '') + '</td>' +
          '<td>' + esc(p.tiendas.map(function (t) { return t === '*' ? 'Todas' : (DATA.tiendas[t] || {}).nombre || t; }).join(', ')) + '</td></tr>';
      }).join('');
    }).join('');
    var fin = (PROMOS.financiacion || []).filter(function (f) { return vigente(f) && DATA.tiendas[f.tienda] && pCuotas(f); })
      .sort(function (a, b) { return ((DATA.tiendas[a.tienda] || {}).nombre || '').localeCompare((DATA.tiendas[b.tienda] || {}).nombre || '') || pCuotas(a) - pCuotas(b); })
      .map(function (f) { return '<tr><th scope="row">' + esc((DATA.tiendas[f.tienda] || {}).nombre || f.tienda) + '</th><td>' + pCuotas(f) + ' cuotas sin interés' + (f.minimo_compra ? ' desde ' + $$(f.minimo_compra) : '') + '</td><td colspan="2">' + esc(f.medios || '') + '</td></tr>'; }).join('');
    return '<details class="pb-all"' + (pbAbierto ? ' open' : '') + '><summary>Ver todas las tarjetas, bancos y cuotas</summary><div class="pb-all-in">' +
      (filas ? '<h4>Reintegros y promos por banco o billetera</h4><div class="pb-tbl"><table><tr><th>Banco / billetera</th><th>Beneficio</th><th>Días</th><th>Tiendas</th></tr>' + filas + '</table></div>' : '<p>No hay promos bancarias cargadas en este momento.</p>') +
      (fin ? '<h4>Cuotas sin interés de cada tienda</h4><div class="pb-tbl"><table><tr><th>Tienda</th><th>Cuotas</th><th colspan="2">Con qué medios</th></tr>' + fin + '</table></div>' : '') +
      '<p class="pb-foot">Promos sujetas a topes y condiciones de cada entidad. <button type="button" class="btn-txt" data-open-cal>Ver calendario por día</button></p></div></details>';
  }
  // Filtros laterales desplegables (estilo Moov)
  var DESC_OPC = [0, 20, 30, 40, 50];
  function ckHtml(facet, val, txt, n, on, extra) {
    return '<label class="ck' + (n || on ? '' : ' vacio') + '"><input type="checkbox" data-facet="' + facet + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + ' />' +
      '<span class="ck-box" aria-hidden="true"></span>' + (extra || '') + '<span class="ck-t">' + esc(txt) + '</span><small>' + (n || 0) + '</small></label>';
  }
  function contar(lista, fn) { var c = {}; lista.forEach(function (p) { [].concat(fn(p) || []).forEach(function (k) { if (k) c[k] = (c[k] || 0) + 1; }); }); return c; }
  function syncSidebar() {
    var mBox = $('fMarcas'); if (!mBox) return;
    // Lo que viene del menú o de la barra de arriba también aparece tildado
    if (S.marca) { S.fx.marca[S.marca] = 1; S.marca = ''; }
    if (S.gen) { S.fx.gen[S.gen] = 1; S.gen = ''; sincGen(); }
    if (S.cat) { S.fx.cat[S.cat] = 1; S.cat = ''; }
    if (S.talle) { S.fx.talle[S.talle] = 1; S.talle = ''; }
    syncToolbar();
    function lista(k, fn, orden) {
      var c = contar(filtrar(k), fn);
      Object.keys(S.fx[k] || {}).forEach(function (v) { if (!c[v]) c[v] = 0; });
      return Object.keys(c).sort(orden || function (a, b) { return c[b] - c[a] || a.localeCompare(b); }).map(function (v) { return [v, c[v]]; });
    }
    var CPS = (window.RadarClasif && window.RadarClasif.CAT_PRINCIPALES) || ['Running', 'Training', 'Futbol', 'Moda'];
    var ccp = contar(filtrar('cp'), function (p) { return p._cp; });
    var cpLista = CPS.concat(ccp['Otros deportes'] || S.fx.cp['Otros deportes'] ? ['Otros deportes'] : []);
    if ($('fCatP')) $('fCatP').innerHTML = cpLista.map(function (k) { return (k === 'Otros deportes' ? '<hr class="ck-sep">' : '') + ckHtml('cp', k, k, ccp[k], S.fx.cp[k]); }).join('');
    $('fCats').innerHTML = lista('cat', function (p) { return p.categoria; }).map(function (x) { return ckHtml('cat', x[0], x[0], x[1], S.fx.cat[x[0]]); }).join('');
    $('fGen').innerHTML = lista('gen', function (p) { return p.genero; }, function (a, b) { return GENEROS.indexOf(a) - GENEROS.indexOf(b); }).map(function (x) { return ckHtml('gen', x[0], x[0], x[1], S.fx.gen[x[0]]); }).join('');
    mBox.innerHTML = lista('marca', function (p) { return String(p.marca || '').trim(); }, function (a, b) { return (a === 'Otras') - (b === 'Otras') || a.localeCompare(b, 'es', { sensitivity: 'base' }); }).map(function (x) { return ckHtml('marca', x[0], x[0], x[1], S.fx.marca[x[0]]); }).join('');
    var cBox = $('fColores');
    if (cBox && window.RadarClasif && window.RadarClasif.COLORES) {
      var cc = contar(filtrar('color'), function (p) { return p._col; });
      var hay = window.RadarClasif.COLORES.filter(function (c) { return cc[c.n] || S.colores[c.n]; });
      cBox.innerHTML = hay.length ? hay.map(function (c) { return ckHtml('color', c.n, c.n, cc[c.n], S.colores[c.n], '<i class="ck-sw" style="background:' + c.hex + '"></i>'); }).join('')
        : '<small class="meta">Ningún producto de esta lista indica su color.</small>';
    }
    var tl = contar(filtrar('talle'), function (p) { var t = []; ofertasVisibles(p, '').forEach(function (o) { (o.talles_disponibles || []).forEach(function (x) { if (t.indexOf(x) === -1) t.push(x); }); }); return t; });
    Object.keys(S.fx.talle).forEach(function (v) { if (!tl[v]) tl[v] = 0; });
    $('fTalles').innerHTML = Object.keys(tl).sort(ordenTalle).map(function (x) { return ckHtml('talle', x, x, tl[x], S.fx.talle[x]); }).join('') || '<small class="meta">Sin datos de talles</small>';
    var dl = filtrar('desc');
    $('fDesc').innerHTML = RANGOS_DESC.map(function (r) { var n = dl.filter(function (p) { var m = maxOff(p); return m >= r[2] && m < r[3]; }).length; return ckHtml('desc', r[0], r[1], n, S.fx.desc[r[0]]); }).join('');
    var ts = contar(filtrar('tienda'), function (p) { var t = []; ofertasVisibles(p).forEach(function (o) { t.push(o.tienda); }); return t; });
    $('fTiendas').innerHTML = Object.keys(DATA.tiendas).sort(function (a, b) { return (ts[b] || 0) - (ts[a] || 0) || DATA.tiendas[a].nombre.localeCompare(DATA.tiendas[b].nombre); })
      .map(function (id) { return ckHtml('tienda', id, DATA.tiendas[id].nombre, ts[id], S.fx.tienda[id]); }).join('');
    if (document.activeElement !== $('pMin')) $('pMin').value = S.pmin || '';
    if (document.activeElement !== $('pMax')) $('pMax').value = S.pmax || '';
  }
  function eventosSidebar() {
    $('fBody').addEventListener('change', function (e) {
      var x = e.target; if (!x.matches || !x.matches('input[data-facet]')) return;
      var k = x.getAttribute('data-facet'), v = x.value, set = k === 'color' ? S.colores : S.fx[k];
      if (x.checked) set[v] = 1; else delete set[v];
      renderGrid();
    });
    $('fPrecio').addEventListener('submit', function (e) {
      e.preventDefault();
      var a = Math.max(0, +$('pMin').value || 0), b = Math.max(0, +$('pMax').value || 0);
      if (a && b && a > b) { var tmp = a; a = b; b = tmp; }
      S.pmin = a; S.pmax = b; renderGrid();
    });
  }
  // Bloques informativos del inicio (estilo ComparaYa): por qué comparar, qué podés comparar y preguntas frecuentes
  var FAQ = [
    ['¿RadarFlash es gratis?', 'Sí. No hace falta registrarse para comparar. Solo pedimos tu email si querés recibir avisos de precio.'],
    ['¿Puedo comprar directamente en RadarFlash?', 'No. RadarFlash no vende: te mostramos dónde está el mejor precio y te llevamos a la página oficial de la tienda para que compres ahí, con su garantía y sus medios de pago.'],
    ['¿Cada cuánto se actualizan los precios?', 'Cada vez que corre nuestro relevamiento (arriba ves la hora de la última actualización). Si al entrar a la tienda el precio cambió, vale siempre el de la tienda.'],
    ['¿Cómo calculan el precio con mi banco?', 'Usamos las promos que publican bancos y billeteras: reintegro = mínimo entre (precio × % de reintegro) y el tope. Es orientativo: el tope puede estar usado por otras compras y cada entidad tiene sus condiciones.'],
    ['¿Cómo sé si un descuento es real?', 'Guardamos el precio de cada producto todos los días. Si el precio de hoy es el más bajo de nuestro historial, lo marcamos; si el precio "antes" nunca se vio, también te lo avisamos.'],
    ['¿Ganan algo si compro?', 'Algunos enlaces son de afiliado: la tienda nos puede pagar una comisión, sin costo extra para vos. No cambia el orden ni los precios que mostramos.']
  ];
  function htmlInfoHome() {
    var tiendas = Object.keys(DATA.tiendas).map(function (t) { return DATA.tiendas[t].nombre; });
    var dif = DATA.productos.filter(function (p) { return p.ofertas.length > 1; }).map(function (p) { var a = p.ofertas[0].precio, b = p.ofertas[p.ofertas.length - 1].precio; return b > 0 ? (b - a) / b * 100 : 0; });
    var maxDif = dif.length ? Math.round(Math.max.apply(null, dif)) : 0;
    var cats = {}; DATA.productos.forEach(function (p) { cats[p.categoria] = (cats[p.categoria] || 0) + 1; });
    var topCats = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }).slice(0, 6);
    return '<section class="info-x">' +
      '<div class="info-card"><h2>¿Por qué comparar precios antes de comprar?</h2>' +
        '<p>El mismo par de zapatillas puede costar muy distinto según la tienda' + (maxDif ? ': hoy encontramos diferencias de hasta <b>' + maxDif + '%</b> por el mismo producto' : '') + '. Sumale que cada banco da reintegros distintos según el día, y el precio final cambia todavía más.</p>' +
        '<p>RadarFlash compara <b>' + DATA.productos.length + ' productos</b> en <b>' + tiendas.length + ' tiendas oficiales</b> (' + esc(tiendas.join(', ')) + ') para mostrarte todas las opciones en un solo lugar. No vendemos: te mostramos dónde está el mejor precio y te llevamos a la tienda oficial.</p></div>' +
      '<div class="info-card"><h2>¿Qué podés comparar?</h2><div class="info-cats">' + topCats.map(function (c) {
        return '<button type="button" class="info-cat" data-cat-home="' + esc(c) + '"><b>' + esc(c) + '</b><small>' + cats[c] + ' productos</small></button>';
      }).join('') + '</div><p class="meta">Compará por talle, marca, tienda y medio de pago, con historial de precios de cada producto.</p></div>' +
      '<div class="info-card" id="faq"><h2>Preguntas frecuentes</h2>' + FAQ.map(function (f) { return '<details class="faq"><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>'; }).join('') + '</div>' +
      '</section>';
  }
  function eventosInfo() {
    document.addEventListener('click', function (e) {
      var x;
      if ((x = e.target.closest('[data-cat-home]'))) { S.rubro = S.marca = ''; S.cat = x.getAttribute('data-cat-home'); syncToolbar(); irListado({ titulo: S.cat }); return; }
      if ((x = e.target.closest('[data-faq]'))) {
        e.preventDefault();
        var go = function () { var f = $('faq'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); var d = f.querySelector('details'); if (d) d.open = true; } };
        if (S.vista !== 'home') { irInicio(); setTimeout(go, 120); } else go();
      }
    });
  }

  /* ---------- 14. CARGA ---------- */
  var FUERA_RUBRO = /\b(mesas?|sillas?|sillon(es)?|banquetas?|desayunador|muebles?|decoracion|bazar|vajilla|vasos?|tazas?|colchon(es)?|colchonetas?|carpas?|shelter|bolsa de dormir|conservadoras?|heladeras?|mat (de )?(yoga|pilates)|piso (de )?goma|goma eva|rolos?|rodillos?|foam roller|bandas? elasticas?|mancuernas?|pesas?|kettlebells?|arcos? de futbol|paletas?|raquetas?|palos? de hockey|bicicletas?|timbres?|manubrio|pastillas? de (cambio|freno)|adaptador(es)?|cascos?|infladores?|luz (led|bicicleta)|mini led|soportes? (para )?(celular|bicicleta|bajo)|snowboard|patinetas?|monopatin(es)?|auriculares?|parlantes?|porta ?celular(es)?|linternas?|herramientas?|repuestos?|ventiladores?|termos?|protector bucal|jibbitz)\b/;
  var PRENDA_RX = /\b(remeras?|buzos?|camperas?|camisetas?|chombas?|camisas?|pantalon(es)?|joggers?|shorts?|bermudas?|calzas?|leggings?|musculosas?|vestidos?|polleras?|sudaderas?|zapatillas?|botines|ojotas|sandalias?|botas|zapatos?|mochilas?|bolsos?|gorras?|gorros?|medias)\b/;
  function getJSON(u) { return fetch(u + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }
  function preparar(d) {
    DATA = d; DATA.tiendas = DATA.tiendas || {};
    // Validación de rubro también al cargar (espejo de exclusiones.py): solo calzado, indumentaria y accesorios
    DATA.productos = (DATA.productos || []).filter(function (p) {
      if (!p.ofertas || !p.ofertas.length) return false;
      if (['calzado', 'indumentaria', 'accesorios'].indexOf(p.rubro) === -1) return false;
      var n = norm(p.nombre);
      return !(FUERA_RUBRO.test(n) && !PRENDA_RX.test(n));
    });
    DATA.productos.forEach(function (p) {
      p.ofertas.sort(function (a, b) { return a.precio - b.precio; });
      p.ofertas.forEach(function (o) { if (!DATA.tiendas[o.tienda]) DATA.tiendas[o.tienda] = { nombre: o.tienda_nombre || o.tienda }; });
      p._linea = lineaDe(p);
      p._t = window.RadarClasif ? window.RadarClasif.clasificar(p) : {};
      p._cp = p.categoria_principal || (window.RadarClasif && window.RadarClasif.catPrincipal ? window.RadarClasif.catPrincipal(p) : 'Moda');
      // Texto donde busca el buscador: nombre, marca (con sus apodos), categoría (con sinónimos), deporte,
      // género y el nombre que le pone cada tienda. Sin tildes, sin mayúsculas y sin signos.
      p._busca = ' ' + textoBusqueda([p.nombre, p.marca, ALIAS_MARCA[p.marca] || '', p.categoria, SINONIMOS_CAT[p.categoria] || '', p._cp, p.genero]
        .concat(p.ofertas.map(function (o) { return o.producto_tienda + ' ' + tiendaNombre(o); })).join(' ')) + ' ';
      p._col = window.RadarClasif && window.RadarClasif.colores ? window.RadarClasif.colores(p) : [];
      BY_ID[p.id] = p;
    });
    aplicarHistorial();
    MEMO = {};
    if (DATA.generado) $('lastUpdate').textContent = 'Precios actualizados el ' + fechaLinda(DATA.generado) + '.';
  }
  // Buscador: texto corto en pantallas chicas para que no se corte
  function placeholderBuscador() { var q = $('q'); if (q) q.placeholder = window.innerWidth < 768 ? 'Buscar marca, modelo o talle...' : 'Buscar zapatillas, ropa, marcas, modelos, talles...'; }
  placeholderBuscador(); window.addEventListener('resize', placeholderBuscador, { passive: true });
  // Datos que dependen del historial de precios (se recalculan cuando llega historial_precios.json, que carga después)
  function aplicarHistorial() {
    HIST_INICIO = '0000';
    Object.keys(HIST.series || {}).forEach(function (k) { var f = (HIST.series[k].puntos[0] || {}).fecha; if (f && (HIST_INICIO === '0000' || f < HIST_INICIO)) HIST_INICIO = f; });
    DATA.productos.forEach(function (p) {
      p._primera = p.ofertas.reduce(function (m, o) { var s = HIST.series[claveUrl(o.url)]; var f = s && s.puntos && s.puntos[0] ? s.puntos[0].fecha : '9999'; return f < m ? f : m; }, '9999');
      p._senal = calcularSenal(p);
    });
    MEMO = {};
  }
  // Primer pintado con featured.json mientras baja el catálogo completo
  function pintarRapido(d) {
    if (!d || !d.productos || DATA.productos.length || !$('homeGrid')) return;
    var g = $('homeGrid');
    d.productos.forEach(function (p) {
      p.ofertas.sort(function (a, b) { return a.precio - b.precio; });
      p._busca = ''; p._t = {}; p._col = []; p._primera = '9999'; BY_ID[p.id] = BY_ID[p.id] || p;
      p.ofertas.forEach(function (o) { if (!DATA.tiendas[o.tienda]) DATA.tiendas[o.tienda] = { nombre: o.tienda_nombre || o.tienda }; });
    });
    cardPrio = esMovil() ? 2 : 4;
    try { g.innerHTML = d.productos.slice(0, cantHome()).map(function (p, i) { return htmlCard(p, i); }).join(''); } catch (e) { /* se completa con el catálogo */ }
    cardPrio = 0;
  }
  function iniciar() {
    montarAds(document);
    if (location.protocol === 'file:') { $('homeBody').innerHTML = '<div class="empty">Abrí el sitio con un servidor: en la carpeta <b>sitio</b> ejecutá <code>python -m http.server 8000</code> y entrá a http://localhost:8000</div>'; return; }
    $('homeBody').innerHTML = '<section class="sec"><div class="rail">' + new Array(6).join('<div class="skeleton"></div>') + '</div></section>';
    var pPromos = getJSON(CONFIG.PROMOS_URL).catch(function () { return { entidades: [], promos: [] }; });
    var pDatos = getJSON(CONFIG.DATA_URL);
    var listo = false;
    // 1) inicio rápido con featured.json (si llega antes que el catálogo)
    Promise.all([getJSON(CONFIG.FEATURED_URL), pPromos]).then(function (r) { if (!listo) { PROMOS = r[1] || PROMOS; pintarRapido(r[0]); } }).catch(function () {});
    // 2) catálogo completo; 3) historial de precios en segundo plano
    Promise.all([pDatos, pPromos]).then(function (r) {
      listo = true;
      PROMOS = r[1] || PROMOS;
      preparar(r[0]); montarControles(); eventos(); montarX(); eventosX(); eventosSidebar(); montarDrawer(); eventosMenuLateral(); eventosBarrasMoviles(); eventosInfo(); contarFavs(); revisarAlertas(); contarFranja(); renderHero(); renderHome(); desdeHash();
      var cargarHist = function () {
        getJSON(CONFIG.HIST_URL).then(function (h) {
          HIST = h || HIST; HIST.series = HIST.series || {}; aplicarHistorial();
          if (S.vista === 'home' && !fichaAbierta()) renderHome(); else if (S.vista === 'list') renderGrid();
          if (fichaAbierta()) renderFicha();
        }).catch(function () {});
      };
      if (window.requestIdleCallback) requestIdleCallback(cargarHist, { timeout: 1500 }); else setTimeout(cargarHist, 300);
    }).catch(function (e) { console.error(e); $('homeBody').innerHTML = '<div class="empty">No se pudieron cargar las ofertas. Probá recargar.</div>'; });
  }
  iniciar();
})();
