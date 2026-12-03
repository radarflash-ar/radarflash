"""RadarFlash · Lectores por API: VTEX (catálogo por mayor descuento), Vaypol (Next.js) y Zara (Special prices)
Código real copiado de scraper_ofertas.py. Requiere: re, urllib.parse (urlparse, urljoin),
Playwright (page.evaluate) y las constantes del scraper (DESCUENTO_MINIMO, MAX_IMAGENES…)."""

def _agregar_oferta(tienda, titulo, p_lista, p_of, img, url, ahora, estado_anterior, estado_actual, hallazgos,
                    imagenes=None, talles=None):
    """Arma el ítem estándar y lo suma (devuelve 1 si entró, 0 si no)."""
    titulo = re.sub(r"\s+", " ", titulo or "").strip()[:80]
    if not titulo_valido(titulo) or not (p_lista > p_of > 0):
        return 0
    off = round((p_lista - p_of) / p_lista * 100)
    if off < DESCUENTO_MINIMO or off > DESCUENTO_MAXIMO:
        return 0
    clave = f"{tienda}_{titulo}"
    if clave in estado_actual:
        return 0
    est = "NUEVA" if clave not in estado_anterior else ("CAMBIO_PRECIO" if estado_anterior[clave]["Costo_Oferta"] != p_of else "ACTIVA")
    p_cli = round(p_of * MARGEN_GANANCIA, -2)
    item = {"Origen": tienda, "Producto": titulo, "Lista": p_lista, "Costo_Oferta": p_of, "OFF": off,
            "Precio_Venta": p_cli, "Ganancia": p_cli - p_of, "Modalidad_Promo": "ENVIO_ESTANDAR",
            "Imagen": img or "", "URL_Compra": url, "Estado": est, "Ultima_Revision": ahora}
    if imagenes:
        item["imagenes"] = deduplicar_imagenes([x for x in imagenes if x], url)
    if talles:
        item["talles_todos"] = talles
        item["talles_disponibles"] = [t["talle"] for t in talles if t["disponible"]]
        item["talles_agotados"] = [t["talle"] for t in talles if not t["disponible"]]
        item["talles_fuente"] = "api_tienda"
    if imagenes or talles:
        item["talles_revisado"] = ahora
    hallazgos.append(item)
    estado_actual[clave] = item
    return 1


JS_VTEX_API = r"""
async ([desde, hasta, fq]) => {
  const q = `/api/catalog_system/pub/products/search?O=OrderByBestDiscountDESC&_from=${desde}&_to=${hasta}` + (fq ? `&fq=${encodeURIComponent(fq)}` : '');
  const r = await fetch(q, {headers: {accept: 'application/json'}});
  if (!r.ok && r.status !== 206) return null;
  const data = await r.json();
  return data.map(p => {
    const disp = p.items.filter(i => (i.sellers[0]||{}).commertialOffer && i.sellers[0].commertialOffer.AvailableQuantity > 0);
    const it = disp[0] || p.items[0];
    const o = (it.sellers[0]||{}).commertialOffer || {};
    const lista = Math.max(o.ListPrice||0, o.PriceWithoutDiscount||0);
    const talles = p.items.map(i => ({
      talle: String((i.Talle||i.TALLE||i.Talla||i.Tamaño||[])[0] || ''),
      disponible: ((i.sellers[0]||{}).commertialOffer||{}).AvailableQuantity > 0
    })).filter(t => t.talle);
    return {titulo: p.productName, lista, oferta: o.Price||0, hay: disp.length > 0,
            url: p.link, imgs: (it.images||[]).map(x => x.imageUrl), talles};
  });
}
"""


async def raspar_vtex_api(page, fuente, ahora, estado_anterior, estado_actual, hallazgos):
    """Tiendas VTEX: lee el catálogo público ordenado por mayor descuento (precio de lista vs. oferta)."""
    tienda, c = fuente["tienda"], 0
    tope = int(fuente.get("max_productos") or 600)
    await page.goto(fuente["url"], timeout=55000, wait_until="domcontentloaded")
    await page.wait_for_timeout(3000)
    for desde in range(0, tope, 50):
        filas = await page.evaluate(JS_VTEX_API, [desde, desde + 49, fuente.get("fq") or ""])
        if not filas:
            break
        bajo_minimo = 0
        for r in filas:
            if not r["hay"] or not r["lista"]:
                continue
            if r["lista"] and (r["lista"] - r["oferta"]) / r["lista"] * 100 < DESCUENTO_MINIMO:
                bajo_minimo += 1
                continue
            c += _agregar_oferta(tienda, r["titulo"], r["lista"], r["oferta"], (r["imgs"] or [""])[0], r["url"],
                                 ahora, estado_anterior, estado_actual, hallazgos, r["imgs"], r["talles"])
        if bajo_minimo == len(filas):   # ya no quedan descuentos de 10 % o más
            break
        await page.wait_for_timeout(400)
    return c


JS_VAYPOL = r"""
async (pag) => {
  const b = window.__NEXT_DATA__ && window.__NEXT_DATA__.buildId;
  if (!b) return null;
  const r = await fetch(`/_next/data/${b}/productos/o/ofertas/p/${pag}.json`);
  if (!r.ok) return null;
  const j = await r.json();
  const buscar = (o, d) => {
    if (!o || typeof o !== 'object' || d > 9) return null;
    if (Array.isArray(o) && o.length && o[0] && o[0].all_prices) return o;
    for (const k in o) { const x = buscar(o[k], d + 1); if (x) return x; }
    return null;
  };
  const a = buscar(j, 0) || [];
  return a.map(p => ({
    titulo: p.name, lista: (p.all_prices||{}).original || 0, oferta: (p.all_prices||{}).sale_price || 0,
    hay: (p.sizes_on_stock||0) > 0,
    url: 'https://www.vaypol.com.ar/' + String(p.url||'').replace(/-\d+$/, ''),
    imgs: (p.dummy_images||[]).map(i => i.url)
  }));
}
"""


async def raspar_vaypol(page, fuente, ahora, estado_anterior, estado_actual, hallazgos):
    """Vaypol (Next.js): lee /productos/o/ofertas, ordenado de mayor a menor descuento."""
    tienda, c = fuente["tienda"], 0
    await page.goto("https://www.vaypol.com.ar/productos/o/ofertas/p/1", timeout=55000, wait_until="domcontentloaded")
    await page.wait_for_timeout(3000)
    for pag in range(1, int(fuente.get("max_paginas") or 10) + 1):
        filas = await page.evaluate(JS_VAYPOL, pag)
        if not filas:
            break
        for r in filas:
            if r["hay"]:
                c += _agregar_oferta(tienda, r["titulo"], r["lista"], r["oferta"], (r["imgs"] or [""])[0], r["url"],
                                     ahora, estado_anterior, estado_actual, hallazgos, r["imgs"])
        await page.wait_for_timeout(400)
    return c


JS_ZARA = r"""
async () => {
  const cat = await fetch('/ar/es/categories?ajax=true').then(r => r.json());
  const ids = [];
  const walk = cs => { for (const c of cs || []) {
    const k = (c.name || '') + ' ' + ((c.seo || {}).keyword || '');
    if (/special prices|precios-especiales|precios especiales|sale|rebajas/i.test(k) && !(c.subcategories || []).length) ids.push(c.id);
    walk(c.subcategories); } };
  walk(cat.categories);
  const out = [];
  for (const id of [...new Set(ids)]) {
    const j = await fetch(`/ar/es/category/${id}/products?ajax=true`).then(r => r.json()).catch(() => null);
    if (!j) continue;
    for (const g of j.productGroups || []) for (const e of g.elements || []) for (const p of e.commercialComponents || []) {
      const c = ((p.detail || {}).colors || [])[0] || {};
      const viejo = p.oldPrice || c.oldPrice || 0, precio = p.price || c.price || 0;
      if (!viejo || !precio || !p.seo) continue;
      out.push({
        titulo: p.name, lista: viejo / 100, oferta: precio / 100,
        hay: p.availability !== 'out_of_stock',
        url: `https://www.zara.com/ar/es/${p.seo.keyword}-p${p.seo.seoProductId}.html?v1=${c.productId || p.id}`,
        imgs: (c.xmedia || p.xmedia || []).map(m => String(m.url || '').replace('{width}', '750')).filter(u => /\.(jpe?g|png|webp)/i.test(u))
      });
    }
  }
  return out;
}
"""


async def raspar_zara(page, fuente, ahora, estado_anterior, estado_actual, hallazgos):
    """Zara: busca sola las secciones 'Special prices' del menú (cambian de código cada temporada)."""
    tienda, c = fuente["tienda"], 0
    await page.goto("https://www.zara.com/ar/es/", timeout=55000, wait_until="domcontentloaded")
    await page.wait_for_timeout(4000)
    for r in await page.evaluate(JS_ZARA) or []:
        if r["hay"]:
            c += _agregar_oferta(tienda, r["titulo"].title(), r["lista"], r["oferta"], (r["imgs"] or [""])[0], r["url"],
                                 ahora, estado_anterior, estado_actual, hallazgos, r["imgs"])
    return c


