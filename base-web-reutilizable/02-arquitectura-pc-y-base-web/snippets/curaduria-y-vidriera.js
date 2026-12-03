/* =====================================================================
   RadarFlash · Curaduría de portada (esHomeSport) + vidriera mezclada (ordenVidriera)
   Código real copiado de web/assets/app.js. Depende de helpers del sitio ($, esc, norm,
   DATA, S, ofertasVisibles, mejorOferta, maxOff…): adaptalos en otro proyecto.
   ===================================================================== */

  /* ---------- Curaduría del inicio: urbano deportivo / sport-streetwear ----------
     El inicio muestra solo marcas deportivas y urbanas (o productos de tiendas deportivas), siempre con foto.
     Las marcas de moda clásica o de vestir siguen en "Moda", el buscador y el filtro de marcas. */
  var HOME_MARCAS = ['Adidas', 'Nike', 'Jordan', 'Asics', 'Under Armour', 'Puma', 'New Balance', 'Converse', 'Vans', 'Reebok',
    'Fila', 'Topper', 'Saucony', 'Kappa', 'Umbro', 'Champion', 'Le Coq Sportif', 'Diadora', 'Skechers', 'Mitchell & Ness', 'NBA',
    'On Running', 'Hoka', 'Salomon', 'Head', 'DC Shoes', 'Atlét', 'Lotto', 'Penalty', 'Joma', 'Mizuno', 'Crocs',
    'Kamp', 'Olympikus', 'Addnice', 'Athix', 'Wilson', 'Babolat', 'Everlast', 'Merrell', 'The North Face', 'Hi-Tec', 'Gola', 'John Foos'];
  var HOME_EXCLUIR = ['lacoste', 'tommy hilfiger', 'tommy', 'polo', 'polo ralph lauren', 'ralph lauren', 'la martina', 'kevingston',
    'zara', 'levi\'s', 'levis', 'wrangler', 'legacy', 'gant', 'calvin klein', 'hush puppies', 'prune', 'mishka', 'paula cahen d\'anvers'];
  var HOME_TIENDAS = ['digitalsport', 'moov', 'dash', 'grid', 'stockcenter', 'nike', 'puma', 'fila-ar', 'reebok-ar', 'new-balance-ar',
    'asics-ar', 'vans', 'saucony-ar', 'adidas', 'under-armour', 'sporting', 'vaypol', 'open-sports', 'solo-deportes', 'solo-urbano',
    'solo-futbol', 'newsport', 'cero26', 'in-store', 'seven-sport', 'templo-del-futbol', 'nba-store-ar', 'dexter', 'champion-ar',
    'nike-ml', 'moov-ml', 'stock-center-ml', 'open-sports-ml'];
  var HOME_TIENDAS_DEST = ['digitalsport', 'moov', 'dash', 'grid', 'stockcenter', 'sporting', 'vaypol', 'open-sports', 'solo-deportes',
    'nike', 'puma', 'reebok-ar', 'new-balance-ar', 'vans', 'fila-ar', 'adidas'];
  var RX_FUERA_RUBRO = /\b(linga|candado|inflador|casco|botella|termo|vaso|llavero|parlante|auricular|reloj|cubre ?asiento|portabicicleta|luz led|pedal|camara de bici|bicicleta)\b/i;
  function esMarcaClasica(m) { return HOME_EXCLUIR.indexOf(norm(m).trim()) !== -1; }
  function esHomeSport(p) {
    if (!p.imagen || esMarcaClasica(p.marca) || RX_FUERA_RUBRO.test(norm(p.nombre))) return false;
    if (HOME_MARCAS.indexOf(p.marca) !== -1) return true;
    return ofertasVisibles(p).some(function (o) { return HOME_TIENDAS.indexOf(o.tienda) !== -1; }) &&
      !(window.RadarClasif && p._cp === 'Moda' && /zapato|vestido|blazer|camisa de vestir|saco|mocasin/i.test(norm(p.nombre)));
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
