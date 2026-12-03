/* =====================================================================
   RadarFlash · Panel de filtros (drawer) + contador del botón FILTROS
   Código real del proyecto (web/assets/app.js). Depende de helpers del sitio:
   $ (getElementById), S (estado de filtros), filtrar(), esMovil(), etc.
   Para otro proyecto: copiá la estructura y reemplazá esos helpers por los tuyos.
   ===================================================================== */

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
