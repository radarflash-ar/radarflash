import asyncio
import time, json, os, re, sys
from datetime import datetime, timedelta, timezone
HORA_AR = timezone(timedelta(hours=-3))   # Argentina: UTC-3 todo el año
from urllib.parse import urljoin, urlparse, quote
from playwright.async_api import async_playwright
import pandas as pd
from historial_precios import actualizar_historial
from exclusiones import motivo_baja
from imagenes_propias import fotos_propias, limpiar_lote
from talles_categoria import filtrar as filtrar_talles

DESCUENTO_MINIMO = 10   # se muestran todas las ofertas desde 10% OFF; la web filtra por % y por marca
DESCUENTO_MAXIMO = 75
MARGEN_GANANCIA = 1.15
ARCHIVO_ESTADO = "estado_stock.json"

# --- Detalle de producto (galería + talles) -------------------------------
# Las fotos extra y los talles casi nunca están en el listado del outlet:
# hay que entrar a la página de cada producto. Esto se hace en una 2ª pasada.
REVISAR_DETALLE = True          # False = no entra a cada producto (más rápido, sin galería ni talles)
MAX_DETALLES_POR_CORRIDA = 300  # tope de páginas de producto a abrir por pasada (prioriza nunca revisados)
MAX_DETALLES_API = 400          # tope aparte para tiendas con API rápida (VTEX, Zara, adidas)
DETALLE_MAX_MINUTOS = 18        # la pasada de detalle no puede pasar de esto (la búsqueda entera tiene 80 min)
DETALLE_MAX_SEG_PRODUCTO = 45   # un producto que se cuelga no frena al resto
HORAS_REUSO_DETALLE = 20        # lo revisado hace menos de esto (con datos) se reutiliza
CONCURRENCIA_DETALLE = 4        # pestañas en paralelo para la 2ª pasada
MAX_IMAGENES = 20               # fotos máximas por producto (frente, dorso, detalles…)
TAMANIO_VTEX = "800-auto"       # tamaño pedido a las imágenes VTEX (ancho-alto)

# Incluir "Origen" en ofertas_web.json (lo usa el modo interno de la web).
# Ponelo en False para que el JSON público no revele la tienda fuente.
INCLUIR_ORIGEN_EN_WEB = True

URLS_OBJETIVO = [
    # --- Tiendas propias (sitio de la tienda) ---
    {"tienda": "Moov", "url": "https://www.moov.com.ar/sale"},
    {"tienda": "Dash Deportes", "url": "https://www.dashdeportes.com.ar/black-friday-2026?map=productClusterNames&order=OrderByReleaseDateDESC"},
    {"tienda": "Adidas AR", "url": "https://www.adidas.com.ar/zapatillas-outlet"},
    {"tienda": "Nike AR", "url": "https://www.nike.com.ar/oportunidades"},
    {"tienda": "Puma AR", "url": "https://ar.puma.com/outlet.html"},
    {"tienda": "Cero 26", "url": "https://www.cero26.com.ar/sale"},
    {"tienda": "Stock Center", "url": "https://www.stockcenter.com.ar/sale"},          # verificar que /sale sea la sección de ofertas
    # Candidatas con programa de afiliados: confirmá la URL de su sección sale y descomentalas
    # {"tienda": "Fotter", "url": "https://www.fotter.com.ar/sale"},
    # {"tienda": "Champion AR", "url": "https://URL-DE-CHAMPION-ARGENTINA/sale"},
    # {"tienda": "Devre", "url": "https://URL-DE-DEVRE/sale"},

    # --- Tiendas oficiales en Mercado Libre (comisión vía Mercado Libre Afiliados) ---
    {"tienda": "Moov (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/moov", "tipo": "mercadolibre"},
    {"tienda": "Stock Center (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/stock-center", "tipo": "mercadolibre"},
    {"tienda": "Open Sports (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/open-sports", "tipo": "mercadolibre"},
    {"tienda": "Sportline (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/sportline", "tipo": "mercadolibre"},
    {"tienda": "On Sports (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/on-sports", "tipo": "mercadolibre"},
    {"tienda": "Punto Deportivo (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/punto-deportivo", "tipo": "mercadolibre"},
    {"tienda": "The Trekking Store (Mercado Libre)", "url": "https://www.mercadolibre.com.ar/tienda/the-trekking-store", "tipo": "mercadolibre"},
]

# Programas de afiliados encontrados (30/11/2026). Se copia a comparador.json para la web.
# Confirmá comisión y condiciones al registrarte: pueden cambiar.
AFILIADOS_TIENDAS = {
    "Stock Center": {"programa": "Indoleads", "comision": "7,35 %", "cookie": "30 días"},
    "Nike AR": {"programa": "Indoleads (CPA)", "comision": "a confirmar", "cookie": "1 día"},
    "Adidas AR": {"programa": "Shopper.com / FlexOffers", "comision": "5–10 %", "cookie": "30 días"},
    "Fotter": {"programa": "a confirmar (figura en directorios de afiliados)", "comision": "a confirmar", "cookie": "30 días"},
    "Champion AR": {"programa": "Affluxo", "comision": "a confirmar", "cookie": "a confirmar"},
    "Devre": {"programa": "Sale Gains / Affluxo", "comision": "a confirmar", "cookie": "30 días"},
    "*(Mercado Libre)": {"programa": "Mercado Libre Afiliados", "comision": "hasta 15 % según categoría", "cookie": "24 h"},
}

# La lista de tiendas vive en tiendas.json (más fácil de editar). Si existe, reemplaza la lista de arriba.
ARCHIVO_TIENDAS = "tiendas.json"
PROBAR_TIENDAS = False


def cargar_tiendas():
    try:
        with open(ARCHIVO_TIENDAS, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return
    todas = data.get("tiendas", [])
    activas = [t for t in todas if t.get("activa", True) and t.get("url")]
    if activas:
        URLS_OBJETIVO[:] = [{**t, "tipo": t.get("tipo", "web"), "urls_extra": t.get("urls_extra") or []} for t in activas]
    for t in todas:
        af = t.get("afiliado") or {}
        if af.get("estado") in ("si", "posible"):
            AFILIADOS_TIENDAS[t["tienda"]] = {"programa": af.get("red", ""), "comision": af.get("comision", ""),
                                              "cookie": af.get("cookie", ""), "fuente": af.get("fuente", "")}


cargar_tiendas()

def limpiar_precio(texto):
    if not texto:
        return 0.0
    limpio = re.sub(r"[^\d,\.]", "", texto)
    if "," in limpio and "." in limpio:
        limpio = limpio.replace(".", "").replace(",", ".")
    elif "." in limpio and len(limpio.split(".")[-1]) == 3:
        limpio = limpio.replace(".", "")
    elif "," in limpio:
        limpio = limpio.replace(",", ".")
    try:
        return float(limpio)
    except ValueError:
        return 0.0

def titulo_valido(titulo):
    if not titulo:
        return False
    limpio = re.sub(r"\s+", " ", titulo).strip()
    if len(limpio) < 12:
        return False
    malos = [
        "ultima unidad", "última unidad", "envio gratis", "envío gratis",
        "sin interes", "sin interés", "cuotas", "ver mas", "ver más",
        "comprar", "outlet", "sale", "black friday", "precio sin impuestos",
        "agregar al carrito"
    ]
    baja = limpio.lower()
    if any(baja == m or baja.startswith(m + " ") or m in baja for m in malos):
        return False
    return True

def extraer_precios_sin_cuotas(texto_card):
    lineas_validas = []
    palabras_excluir = [
        "cuota", "cuotas", "sin interés", "sin interes", "c/u", "x $", "x$",
        "envío", "envio", "reintegro", "hasta ", "en 3", "en 6", "en 12",
        "impuestos nacionales", "sin impuestos", "ahorrás", "ahorras"
    ]
    for linea in texto_card.splitlines():
        l_low = linea.lower().strip()
        if not l_low or any(p in l_low for p in palabras_excluir):
            continue
        linea_sin_cuotas = re.sub(
            r"\b\d{1,2}\s*(?:x|cuotas?)\s*(?:de\s*)?\$\s*[\d\.]+(?:,\d{2})?",
            "",
            linea,
            flags=re.IGNORECASE
        )
        lineas_validas.append(linea_sin_cuotas)
    texto_limpio = "\n".join(lineas_validas)
    montos = re.findall(r"\$\s*[\d\.]+(?:,\d{2})?", texto_limpio)
    # Filtramos montos muy chicos que suelen ser restos de cuotas o impuestos
    return [limpiar_precio(m) for m in montos if limpiar_precio(m) >= 4000]

def cargar_estado_anterior():
    if os.path.exists(ARCHIVO_ESTADO):
        try:
            with open(ARCHIVO_ESTADO, "r", encoding="utf-8") as f:
                est = json.load(f)
        except Exception:
            return {}
        # lo dado de baja o fuera de rubro no se arrastra de corridas anteriores (exclusiones.py)
        return {k: v for k, v in est.items() if not motivo_baja(v.get("Origen"), v.get("Producto"), v.get("URL_Compra"))}
    return {}


# ==========================================================================
#  IMÁGENES: validación, normalización y deduplicado
# ==========================================================================
PALABRAS_IMG_RUIDO = re.compile(
    r"(logo|icon|icono|sprite|favicon|banner|placeholder|loading|loader|spinner|badge|"
    r"flag|bandera|payment|tarjeta|medios-de-pago|whatsapp|facebook|instagram|"
    r"tiktok|youtube|arrow|flecha|star|rating|size-?guide|guia-de-talles|blank|pixel|1x1|/brands?/|/marcas?/|"
    r"/pagos/|metodos-?de-?pago|metodos-pago|/wysiwyg/|-library/|/upload/f_auto$)",
    re.IGNORECASE,
)

def normalizar_img(url, base=""):
    """Devuelve la URL absoluta y 'limpia' de una imagen, o '' si no sirve."""
    if not url:
        return ""
    url = url.strip().split(" ")[0]           # por si viene un trozo de srcset
    if url.startswith("data:") or url.startswith("blob:"):
        return ""
    if url.startswith("//"):
        url = "https:" + url
    if base:
        url = urljoin(base, url)
    if not url.startswith("http"):
        return ""
    ruta = urlparse(url).path.lower()
    if ruta.endswith((".svg", ".gif", ".ico")):
        return ""
    if PALABRAS_IMG_RUIDO.search(ruta):
        return ""
    # Digital Sport: la grilla trae 280x280 / 80x80; la ficha usa 500x500
    if "digitalsport.com.ar/files/products/" in url:
        url = re.sub(r"-(?:80x80|280x280)(\.\w+)$", r"-500x500\1", url)
    # VTEX: pedimos un tamaño de galería consistente (y sirve para deduplicar)
    if "/arquivos/ids/" in url:
        url = re.sub(r"/arquivos/ids/(\d+)(?:-\d+-(?:\d+|auto))?(?=[/?]|$)",
                     r"/arquivos/ids/\1-" + TAMANIO_VTEX, url)
        url = re.sub(r"[?&](width|height|aspect)=[^&]*", "", url).replace("?&", "?").rstrip("?&")
    return url

def clave_img(url):
    """Clave para detectar la misma foto en distintos tamaños."""
    p = urlparse(url)
    ruta = p.path
    m = re.search(r"/arquivos/ids/(\d+)", ruta)          # VTEX
    if m:
        return "vtex:" + m.group(1)
    if "images.puma.com" in p.netloc:                      # Cloudinary de Puma: ignora transformaciones
        m = re.search(r"/global/(.+)$", ruta)
        if m:
            return "puma:" + m.group(1)
    if "demandware.static" in ruta or "/dw/image/" in ruta:  # Salesforce (Moov): sin query de tamaño
        return "sfcc:" + re.sub(r"^.*?/(on/demandware\.static/.+)$", r"\1", ruta)
    return p.netloc + ruta

def deduplicar_imagenes(urls, base=""):
    vistas, salida = set(), []
    for u in urls:
        n = normalizar_img(u, base)
        if not n:
            continue
        k = clave_img(n)
        if k in vistas:
            continue
        vistas.add(k)
        salida.append(n)
        if len(salida) >= MAX_IMAGENES:
            break
    return salida


# ==========================================================================
#  TALLES: normalización
# ==========================================================================
TALLES_LETRA = {"XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "XXXXL", "2XL", "3XL", "4XL", "5XL"}
_UNICO = re.compile(r"^(u|unico|único|tu|t\.?\s?u\.?|talle unico|talle único|talla unica|talla única|one size|os|unica|única|unisize|único talle)$", re.I)

def normalizar_talle(texto):
    """Lleva cada talle a una forma estable sin perder opciones válidas.
    'Talle 40' -> '40' · ' m ' -> 'M' · 'AR 39 | UK 6' -> '39' · 'EU 36 (23,4cm)' -> 'EU 36'
    'T.U.' -> 'Único' · 'XS/S' -> 'XS/S' · 'M / L' -> 'M/L' · '10 años' -> '10 años'
    '13-14 años' -> '13-14 años' · '12-18 meses' -> '12-18 meses'. Devuelve '' si no parece un talle."""
    if texto is None:
        return ""
    t = re.sub(r"\s+", " ", str(texto)).strip()
    # 'AR 39 | UK 6' / 'AR 39 - US 7' -> nos quedamos con la parte argentina
    m = re.search(r"\bAR\s?(\d{1,2}(?:[.,]5)?)\b", t, re.I)
    if m and re.search(r"\b(UK|US|EU|BR|CM)\b", t, re.I):
        return m.group(1).replace(",", ".")
    t = re.sub(r"^(talle|talla|size|tamanho|tam\.?)\s*[:\-]?\s*(?=\S)", "", t, flags=re.IGNORECASE) if not _UNICO.match(t) else t
    t = re.sub(r"\s*(\(.*?\)|-?\s*sin stock|-?\s*agotado|-?\s*no disponible|-?\s*últimas? unidad(es)?|-?\s*avisame.*)\s*$", "", t, flags=re.IGNORECASE)
    t = t.strip(" .-|")
    if not t or len(t) > 16:
        return ""
    if _UNICO.match(t):
        return "Único"
    # niños: '10 años', '13-14 años', '4a', '12-18 meses', '6M' (meses)
    m = re.fullmatch(r"(\d{1,2})(?:\s?[-/a]\s?(\d{1,2}))?\s?(años|anos|a|y|yrs?)", t, re.I)
    if m:
        return (f"{m.group(1)}-{m.group(2)}" if m.group(2) else m.group(1)) + " años"
    m = re.fullmatch(r"(\d{1,2})(?:\s?[-/a]\s?(\d{1,2}))?\s?(meses|m)", t, re.I)
    if m and (m.group(2) or m.group(3).lower() == "meses"):
        return (f"{m.group(1)}-{m.group(2)}" if m.group(2) else m.group(1)) + " meses"
    up = t.upper().replace(",", ".")
    up = re.sub(r"\s*/\s*", "/", up)
    if up in TALLES_LETRA:
        return up
    if re.fullmatch(r"(XXS|XS|S|M|L|XL|XXL|2XL|3XL)/(XS|S|M|L|XL|XXL|2XL|3XL|XXXL)", up):   # XS/S, M/L
        return up
    if re.fullmatch(r"(US|UK|EU|AR|BR)?\s?\d{1,2}(\.5)?(\s?(US|UK|EU|AR|BR))?", up):
        return re.sub(r"\bAR\b", "", up).strip() if "AR" in up else up
    if re.fullmatch(r"\d{1,2}\s?[-/]\s?\d{1,2}", up):          # 35-38, 39/42 (medias)
        return up.replace(" ", "")
    if re.fullmatch(r"\d{2,3}", up) and 20 <= int(up) <= 130:      # cintura 28-48 / ropa interior 85-120
        return up
    return ""

def armar_talles(lista):
    """lista: [(talle, disponible:bool)] en orden de página -> dict con los 3 campos."""
    todos, visto = [], {}
    for talle, disp in lista:
        t = normalizar_talle(talle)
        if not t:
            continue
        if t in visto:
            # si el mismo talle aparece disponible en algún lado, gana "disponible"
            todos[visto[t]]["disponible"] = todos[visto[t]]["disponible"] or bool(disp)
            continue
        visto[t] = len(todos)
        todos.append({"talle": t, "disponible": bool(disp)})
    return {
        "talles_todos": todos,
        "talles_disponibles": [x["talle"] for x in todos if x["disponible"]],
        "talles_agotados": [x["talle"] for x in todos if not x["disponible"]],
    }

def talles_vacios(fuente="sin_datos"):
    return {"talles_todos": [], "talles_disponibles": [], "talles_agotados": [], "talles_fuente": fuente}


# ==========================================================================
#  DETALLE POR PLATAFORMA
# ==========================================================================
async def detalle_vtex(context, url):
    """Nike AR, Dash y otras VTEX: la API pública del catálogo trae TODOS los
    SKUs (talles) con su stock, así que los agotados son explícitos."""
    p = urlparse(url)
    m = re.search(r"/([^/]+)/p/?$", p.path)
    if not m:
        return None
    api = f"{p.scheme}://{p.netloc}/api/catalog_system/pub/products/search/{quote(m.group(1))}/p"
    r = await context.request.get(api, timeout=25000, headers={"Accept": "application/json"})
    if not r.ok:
        return None
    data = await r.json()
    if not data:
        return None
    prod = data[0]
    imgs, lista = [], []
    for it in prod.get("items", []):
        for im in it.get("images", []):
            imgs.append(im.get("imageUrl", ""))
        # nombre del talle: variación declarada (Talle / Tamaño / Size) o fin del nombre del SKU
        talle = ""
        for var in it.get("variations", []) or []:
            nombre = var if isinstance(var, str) else var.get("name", "")
            val = it.get(nombre)
            if isinstance(val, list) and val:
                talle = val[0]
                if re.search(r"talle|talla|size|tama", nombre, re.IGNORECASE):
                    break
        if not talle:
            talle = (it.get("name") or "").split(" ")[-1]
        disp = False
        for s in it.get("sellers", []):
            co = s.get("commertialOffer", {}) or {}
            if (co.get("AvailableQuantity") or 0) > 0 or co.get("IsAvailable"):
                disp = True
                break
        lista.append((talle, disp))
    res = armar_talles(lista)
    res["talles_fuente"] = "vtex_api" if res["talles_todos"] else "sin_datos"
    res["imagenes"] = deduplicar_imagenes(imgs, url)
    return res

async def detalle_adidas(context, url):
    """adidas.com.ar: API de disponibilidad por artículo (si no la bloquea el antibot)."""
    m = re.search(r"/([A-Z0-9]{6})\.html", url)
    if not m:
        return None
    art = m.group(1)
    base = "https://www.adidas.com.ar"
    res = talles_vacios()
    imgs = []
    r = await context.request.get(f"{base}/api/products/{art}", timeout=20000)
    if r.ok:
        d = await r.json()
        for v in d.get("view_list", []) or []:
            if (v.get("type") or "").lower() not in ("video",):
                imgs.append(v.get("image_url", ""))
    r = await context.request.get(f"{base}/api/products/{art}/availability", timeout=20000)
    if r.ok:
        d = await r.json()
        lista = [(v.get("size"), (v.get("availability_status") or "").upper() == "IN_STOCK" or (v.get("availability") or 0) > 0)
                 for v in d.get("variation_list", []) or []]
        if lista:
            res = armar_talles(lista)
            res["talles_fuente"] = "adidas_api"
    if not imgs and res["talles_fuente"] == "sin_datos":
        return None
    res["imagenes"] = deduplicar_imagenes(imgs, url)
    return res

_ZARA_PAGE = {}
JS_ZARA_DET = r"""
async (u) => {
  const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'ajax=true');
  if (!r.ok) return null;
  const j = await r.json();
  const cs = ((j.product || {}).detail || {}).colors || [];
  const v1 = new URL(u).searchParams.get('v1');
  const c = cs.find(x => String(x.productId) === v1) || cs[0];
  if (!c) return null;
  return {
    sizes: (c.sizes || []).map(s => [s.name, /in_stock|low_on_stock/.test(s.availability || '')]),
    imgs: (c.xmedia || []).filter(m => (m.type || 'image') === 'image').map(m =>
      ((m.extraInfo || {}).deliveryUrl || String(m.url || '').replace('{width}', '1024')))
  };
}
"""

async def detalle_zara(context, url):
    """zara.com/ar: la misma URL del producto con &ajax=true devuelve talles y disponibilidad.
    Hay que pedirla desde una página de Zara (con sus cookies); fuera del navegador da 403."""
    pg = _ZARA_PAGE.get(id(context))
    if pg is None or pg.is_closed():
        pg = await context.new_page()
        await pg.goto("https://www.zara.com/ar/es/", timeout=45000, wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)
        _ZARA_PAGE[id(context)] = pg
    d = await pg.evaluate(JS_ZARA_DET, url)
    if not d:
        return None
    res = armar_talles(d.get("sizes") or [])
    res["talles_fuente"] = "zara_api" if res["talles_todos"] else "sin_datos"
    imgs = [u if "?" in u or not u else u + "?w=1024" for u in d.get("imgs") or []]
    res["imagenes"] = deduplicar_imagenes(imgs, url)
    return res

# JS que corre DENTRO de la página del producto (fallback genérico: Moov, Puma, Cero 26…)
JS_DETALLE = r"""
() => {
  const out = { jsonld_imgs: [], jsonld_offers: [], og: '', gal: [], sizes: [] };
  // 1) JSON-LD Product
  const prods = [];
  const visit = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(visit); return; }
    const t = [].concat(o['@type'] || []);
    if (t.some(x => /Product|ProductGroup/i.test(x))) prods.push(o);
    if (o['@graph']) visit(o['@graph']);
    if (o.hasVariant) visit(o.hasVariant);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach(s => { try { visit(JSON.parse(s.textContent)); } catch (e) {} });
  prods.forEach(p => {
    [].concat(p.image || []).forEach(i => out.jsonld_imgs.push(typeof i === 'string' ? i : (i && (i.url || i.contentUrl)) || ''));
    [].concat(p.offers || []).forEach(of => {
      [].concat(of.offers || of).forEach(o => {
        if (!o || !o.availability) return;
        out.jsonld_offers.push({ size: o.size || o.name || p.size || o.sku || '', avail: String(o.availability) });
      });
    });
    if (p.size && p.offers) {
      const o = [].concat(p.offers)[0];
      if (o && o.availability) out.jsonld_offers.push({ size: p.size, avail: String(o.availability) });
    }
  });
  const og = document.querySelector('meta[property="og:image"]');
  out.og = og ? og.content : '';

  // 2) Galería: imágenes del área de producto, sin recomendados/header/footer
  const fuera = '[class*="related" i],[class*="recommend" i],[class*="similar" i],[class*="shelf" i],[class*="upsell" i],[class*="crosssell" i],[class*="cross-sell" i],[class*="you-may" i],[class*="also" i],[id*="recommend" i],header,footer,nav,[class*="header" i],[class*="footer" i],[class*="minicart" i],[class*="mini-cart" i]';
  const cont = '[class*="gallery" i],[class*="carousel" i],[class*="slider" i],[class*="swiper" i],[class*="product-image" i],[class*="productImage" i],[class*="primary-images" i],[class*="pdp" i],[class*="zoom" i],[data-testid*="image" i],[class*="product_center" i],[class*="product-center" i],[class*="product-detail" i],[class*="productDetail" i],[class*="product-main" i]';
  // closest() que ignora <html>/<body>: hay tiendas que ponen "light-header" en <html> y se descartaba toda la galería
  const dentro = (el, q) => { const c = el.closest(q); return !!c && c !== document.documentElement && c !== document.body; };
  const seen = new Set();
  // tarjeta de OTRO producto: la foto está dentro de un link a otra página (no a una imagen ampliada)
  const aOtroProducto = (el) => {
    const a = el.closest('a[href]');
    if (!a) return false;
    try {
      const u = new URL(a.href, location.href);
      if (/\.(jpe?g|png|webp|avif)$/i.test(u.pathname) || u.href.startsWith('javascript')) return false;
      return u.pathname.replace(/\/$/, '') !== location.pathname.replace(/\/$/, '');
    } catch (e) { return false; }
  };
  const widgets = '[class*="widget" i][class*="products" i],[class*="complete-the-look" i],[class*="completa-el-look" i],[class*="te-puede-interesar" i],[class*="tambien" i]';
  document.querySelectorAll(`:is(${cont}) img, :is(${cont}) source`).forEach(el => {
    if (dentro(el, fuera) || dentro(el, widgets) || aOtroProducto(el)) return;
    let src = el.currentSrc || el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('data-zoom-image') || el.getAttribute('data-lazy') || '';
    const ss = el.getAttribute('srcset') || el.getAttribute('data-srcset');
    if (ss) {   // el candidato más grande del srcset
      const c = ss.split(',').map(x => x.trim().split(/\s+/)).map(([u, w]) => [u, parseFloat(w) || 1]).sort((a, b) => b[1] - a[1]);
      if (c.length) src = c[0][0];
    }
    if (!src || seen.has(src)) return;
    seen.add(src);
    const w = el.naturalWidth || parseInt(el.getAttribute('width')) || 0;
    const h = el.naturalHeight || parseInt(el.getAttribute('height')) || 0;
    out.gal.push({ src, w, h });
  });

  // 3) Talles: botones / ítems / opciones de selects de talle (no tablas de guía)
  const sel = [
    '[class*="size" i] button', '[class*="size" i] li', '[class*="size" i] a',
    '[class*="talle" i] button', '[class*="talle" i] li', '[class*="talle" i] a',
    '[class*="sku-selector" i] [class*="item" i]', '[class*="skuSelector" i] [class*="item" i]',
    '[data-attr="size"] [data-attr-value]', '[data-attr-value]', '[data-testid*="size" i]',
    'select[name*="talle" i] option', 'select[id*="talle" i] option', 'select[name*="size" i] option',
    'select[id*="size" i] option', 'select[class*="size" i] option',
    '[class*="size" i] label', '[class*="talle" i] label', '[variation-available]',
    '[class*="size" i] [role="option"]', '[class*="dropdown-option" i]',
    'input[type="radio"][name*="talle" i] + label', 'input[type="radio"][name*="size" i] + label',
    '.js-insta-variant', '[data-option-value]', '.swatch-option[option-label]', 'label.sizeLbl'
  ].join(',');
  // OJO: no excluir por "recommend" a secas: Stock Center pone los talles dentro de
  // "attribute-popup-recommendation" (recomendador de talle), y se perdían todos.
  const noEsGrilla = '[class*="guide" i],[class*="guia" i],table,[class*="chart" i],[class*="recommendations" i],[class*="recommended-products" i],[class*="product-recommend" i],[class*="related" i],[class*="carousel-products" i],[class*="shelf" i],header,footer,nav';
  const malo = /unavailable|unselectable|not-?selectable|disabled|out-?of-?stock|outofstock|sin-?stock|agotad|crossed|strike|not-?available|nostock|no-stock|soldout|sold-out|is-empty/i;
  document.querySelectorAll(sel).forEach(el => {
    if (dentro(el, noEsGrilla)) return;
    // oculto -> se descarta, salvo opciones de un desplegable cerrado o selects
    const desplegable = el.matches('[class*="dropdown-option" i],[role="option"],[variation-available]');
    if (el.tagName !== 'OPTION' && !desplegable && !el.getClientRects().length) return;
    const visible = (el.textContent || '').trim().replace(/\s+/g, ' ');
    // algunas tiendas: data-value="6" es el talle UK; el texto visible "AR 39 | UK 6" trae el argentino
    let txt = /\bAR\s?\d/i.test(visible) && visible.length <= 24 ? visible
      : (el.getAttribute('data-attr-value') || el.getAttribute('option-label') || el.getAttribute('data-option-value') || el.getAttribute('data-value') || el.getAttribute('aria-label') || visible || '').trim();
    // Digital Sport: <label class="sizeLbl nostock">38<div class="bubble">SIN STOCK…</div></label>
    if (el.matches('label.sizeLbl') && el.firstChild) txt = (el.firstChild.textContent || '').trim();
    if (!txt || txt.length > 24) return;
    if (/\n|\t/.test(el.textContent || '') && el.children.length > 2) return;   // contenedor, no un talle
    if (el.tagName === 'OPTION' && (!el.value || /eleg|selec|choose/i.test(txt))) return;
    let off = el.disabled === true || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled');
    let n = el;
    for (let i = 0; i < 3 && n && !off; i++, n = n.parentElement) {
      if (malo.test(n.className && n.className.baseVal !== undefined ? n.className.baseVal : (n.className || ''))) off = true;
    }
    if (!off && el.tagName !== 'OPTION') {
      const d = getComputedStyle(el).textDecorationLine || '';
      if (d.includes('line-through')) off = true;
      const inner = el.querySelector('s,del,strike');
      if (inner) off = true;
    }
    if (/sin stock|agotad|no disponible/i.test(el.getAttribute('aria-label') || '') ) off = true;
    out.sizes.push({ txt, off });
  });
  // 4) Tiendanube: todas las variantes con stock en data-variants
  // Ojo: en la página puede haber varias (tarjetas de "relacionados" con compra rápida).
  // Vale la del formulario principal del producto, no la de otra tarjeta.
  const dvs = [...document.querySelectorAll('[data-variants]')];
  const enTarjeta = (el) => !!el.closest('.js-item-product,.item-product,[data-store^="product-item"],[class*="related" i],[class*="quickshop" i],[class*="recommend" i],[class*="similar" i]');
  const dv = dvs.find(el => el.closest('#product_form,.js-product-form,[data-store^="product-form"],form[action*="cart"]') && !enTarjeta(el))
          || dvs.find(el => !enTarjeta(el));
  if (dv) { try {
    out.tn = JSON.parse(dv.getAttribute('data-variants')).map(v => ({
      o: [v.option0, v.option1, v.option2], ok: v.available !== false && (v.stock === null || v.stock === undefined || v.stock > 0),
      img: v.image_url || '' }));
  } catch (e) {} }
  return out;
}
"""

async def detalle_dom(context, url, img_card=""):
    page = await context.new_page()
    try:
        # no cargamos fuentes ni videos: más rápido
        await page.route("**/*", lambda r: r.abort() if r.request.resource_type in ("font", "media") else r.continue_())
        await page.goto(url, timeout=40000, wait_until="domcontentloaded")
        await page.wait_for_timeout(3500)
        await page.mouse.wheel(0, 600)            # dispara imágenes "lazy"
        await page.wait_for_timeout(1200)
        d = await page.evaluate(JS_DETALLE)
    finally:
        await page.close()

    # Imágenes: JSON-LD (orden oficial) + og + galería (descarta miniaturas < 200 px)
    gal = [g["src"] for g in d.get("gal", []) if not (0 < (g.get("w") or 0) < 200 and 0 < (g.get("h") or 0) < 200)]
    candidatas = list(d.get("jsonld_imgs", [])) + [d.get("og", "")] + gal
    # Seguridad: si el código del producto (Digital Sport ...-759570/, Moov PU410189-06, Puma 406164,
    # Reebok ...-rbk1100225472) aparece en las URLs de las fotos, solo quedan esas (imagenes_propias.py)
    imgs = deduplicar_imagenes(fotos_propias(url, [normalizar_img(u, url) for u in candidatas if u]), url)

    # Talles: 0) Tiendanube data-variants (todas las variantes con stock real)
    tn = d.get("tn") or []
    idx_talle = None
    if tn:
        mejor = 0
        for i in range(3):
            n = sum(1 for v in tn if normalizar_talle((v.get("o") or [None] * 3)[i]))
            if n > mejor:
                mejor, idx_talle = n, i
    # 1) JSON-LD por talle con availability (explícito)
    of = [o for o in d.get("jsonld_offers", []) if normalizar_talle(o.get("size"))]
    if idx_talle is not None:
        res = armar_talles([(v["o"][idx_talle], v.get("ok")) for v in tn])
        res["talles_fuente"] = "tiendanube"
    elif len(of) >= 2:
        res = armar_talles([(o["size"], "InStock" in o["avail"] or "LimitedAvailability" in o["avail"]) for o in of])
        res["talles_fuente"] = "jsonld"
    else:
        lista = [(s["txt"], not s["off"]) for s in d.get("sizes", [])]
        res = armar_talles(lista)
        if res["talles_agotados"]:
            res["talles_fuente"] = "dom_grilla"            # la página marca los agotados
        elif res["talles_todos"]:
            # La tienda solo lista lo disponible: NO inventamos agotados
            res["talles_fuente"] = "dom_solo_disponibles"
            res["talles_agotados"] = []
        else:
            res = talles_vacios()
    res["imagenes"] = imgs
    return res

async def obtener_detalle(context, item):
    url = item.get("URL_Compra") or ""
    if not url.startswith("http"):
        return None
    host = urlparse(url).netloc
    res = None
    try:
        if re.search(r"/p/?$", urlparse(url).path):                 # VTEX (Nike AR, Dash, …)
            res = await detalle_vtex(context, url)
        elif "adidas.com.ar" in host:
            res = await detalle_adidas(context, url)
        elif "zara.com" in host:
            res = await detalle_zara(context, url)
    except Exception:
        res = None
    if res is None or (not res.get("imagenes") and res.get("talles_fuente") == "sin_datos"):
        try:
            res = await detalle_dom(context, url, item.get("Imagen", ""))
        except Exception as e:
            print(f"   (sin detalle) {item['Producto'][:40]}: {str(e)[:80]}")
            return None
    return res

async def enriquecer_detalles(context, hallazgos, estado_anterior, ahora):
    """2ª pasada: galería + talles para cada oferta (prioriza mayor % OFF)."""
    # Antes revisaba siempre los de mayor % OFF, así que los mismos 250 se repasaban
    # en cada corrida y el resto nunca tenía fotos completas ni talles.
    # Ahora: 1º los nunca revisados, 2º los que quedaron "sin_datos", 3º los más viejos.
    # Lo revisado hace menos de HORAS_REUSO_DETALLE con datos se reutiliza tal cual.
    def previo(x):
        return estado_anterior.get(f"{x['Origen']}_{x['Producto']}") or {}
    def antiguedad(x):
        rev = previo(x).get("talles_revisado") or ""
        try:
            return (datetime.strptime(ahora, "%Y-%m-%d %H:%M") - datetime.strptime(rev, "%Y-%m-%d %H:%M")).total_seconds() / 3600
        except Exception:
            return 1e9                        # nunca revisado
    def prioridad(x):
        pv = previo(x)
        nunca = not pv.get("talles_revisado")
        vacio = (pv.get("talles_fuente") or "sin_datos").startswith("sin_datos") or len(pv.get("imagenes") or []) < 2
        # calzado con talles de ropa (S/M/L/XL): se leyeron mal, hay que volver a revisarlo pronto
        if re.search(r"zapatill|botin|botín|ojota|sandalia", x.get("Producto") or "", re.I) and \
                len(filtrar_talles(pv.get("talles_disponibles") or [], "calzado")) < len(pv.get("talles_disponibles") or []):
            vacio = True
        return (0 if nunca else 1 if vacio else 2, -antiguedad(x), -x["OFF"])
    candidatos = [x for x in hallazgos if x.get("talles_fuente") != "api_tienda"
                  and not (antiguedad(x) < HORAS_REUSO_DETALLE and not prioridad(x)[0] < 2)]
    candidatos.sort(key=prioridad)
    # los lectores por API (VTEX, Zara, adidas) son rápidos: tienen tope propio
    rapido = lambda x: bool(re.search(r"/p/?$|zara\.com|adidas\.com\.ar", x.get("URL_Compra") or ""))
    a_revisar = [x for x in candidatos if rapido(x)][:MAX_DETALLES_API] + \
                [x for x in candidatos if not rapido(x)][:MAX_DETALLES_POR_CORRIDA]
    a_revisar.sort(key=prioridad)            # mezcla rápidos y páginas, por prioridad
    sem = asyncio.Semaphore(CONCURRENCIA_DETALLE)
    hechos = {"ok": 0, "fallo": 0, "sin_tiempo": 0}
    t0 = time.monotonic()

    async def una(item):
        async with sem:
            if time.monotonic() - t0 > DETALLE_MAX_MINUTOS * 60:
                hechos["sin_tiempo"] += 1       # quedan para la próxima corrida (siguen primeros en la fila)
                return
            try:
                res = await asyncio.wait_for(obtener_detalle(context, item), DETALLE_MAX_SEG_PRODUCTO)
            except Exception:
                res = None
            if res:
                aplicar_detalle(item, res, ahora)
                hechos["ok"] += 1
            else:
                hechos["fallo"] += 1

    print(f"Revisando detalle (fotos y talles) de {len(a_revisar)} productos...")
    await asyncio.gather(*(una(i) for i in a_revisar))

    # Los que no se pudieron revisar esta vez conservan lo de la corrida anterior
    for item in hallazgos:
        if item.get("talles_revisado"):
            continue
        prev = estado_anterior.get(f"{item['Origen']}_{item['Producto']}")
        if prev and prev.get("imagenes"):
            for k in ("imagenes", "talles_todos", "talles_disponibles", "talles_agotados", "talles_fuente", "talles_revisado"):
                if k in prev:
                    item[k] = prev[k]
            if item.get("talles_fuente") and item["talles_fuente"] != "sin_datos":
                item["talles_fuente"] = item["talles_fuente"].replace("_anterior", "") + "_anterior"
    print(f" -> detalle OK en {hechos['ok']} productos, sin datos en {hechos['fallo']}, para la próxima corrida {hechos['sin_tiempo']} ({(time.monotonic() - t0) / 60:.1f} min)")

def aplicar_detalle(item, res, ahora):
    imgs = deduplicar_imagenes([item.get("Imagen", "")] + res.get("imagenes", []), item.get("URL_Compra", ""))
    # si la galería trae fotos, usamos el orden de la galería (foto principal primero)
    if res.get("imagenes"):
        imgs = deduplicar_imagenes(res["imagenes"] + [item.get("Imagen", "")], item.get("URL_Compra", ""))
    imgs = fotos_propias(item.get("URL_Compra", ""), imgs, normalizar_img(item.get("Imagen", ""), item.get("URL_Compra", "")))
    item["imagenes"] = imgs
    if imgs:
        item["Imagen"] = imgs[0]
    for k in ("talles_todos", "talles_disponibles", "talles_agotados", "talles_fuente"):
        item[k] = res.get(k, [] if k != "talles_fuente" else "sin_datos")
    item["talles_revisado"] = ahora

def completar_campos_detalle(item):
    """Garantiza que todas las ofertas tengan los campos nuevos (aunque vacíos)."""
    item.setdefault("imagenes", [item["Imagen"]] if item.get("Imagen") else [])
    item.setdefault("talles_todos", [])
    item.setdefault("talles_disponibles", [])
    item.setdefault("talles_agotados", [])
    item.setdefault("talles_fuente", "sin_datos")
    item.setdefault("talles_revisado", "")
    item["imagen"] = item.get("Imagen", "")      # alias en minúscula (compatibilidad)


# Lector genérico: parte de cada imagen y sube hasta el bloque que tiene 2 precios con $.
# Sirve para tiendas con diseños propios (Tiendanube, Shopify, VTEX viejo, Magento, etc.).
JS_FOTOS_TARJETA = r"""
(card) => {
  const real = (el) => {
    for (const at of ['big', 'data-src', 'data-original', 'data-lazy', 'data-srcset', 'srcset', 'src']) {
      let v = (el.getAttribute(at) || '').trim();
      if (at.includes('srcset')) v = v.split(',')[0].trim().split(' ')[0];
      if (v && !v.startsWith('data:')) { try { return new URL(v, location.href).href; } catch (e) {} }
    }
    return '';
  };
  const out = [];
  for (const im of card.querySelectorAll('img')) { const u = real(im); if (u && !out.includes(u)) out.push(u); }
  return out;
}
"""

JS_GENERICO = r"""
() => {
  const rx = /\$\s?\d{1,3}(?:[.\s]\d{3})+|\$\s?\d{4,}/g;
  const vistos = new Set(), out = [];
  for (const img of document.querySelectorAll('img')) {
    let el = img, ok = null;
    for (let k = 0; k < 7 && el && el !== document.body; k++) {
      el = el.parentElement;
      if (!el) break;
      const t = el.innerText || '';
      if (t.length > 900) break;
      if ((t.match(rx) || []).length >= 2 && el.querySelector('a[href]')) { ok = el; break; }
    }
    if (!ok || vistos.has(ok)) continue;
    vistos.add(ok);
    const a = ok.querySelector('a[href]');
    const h = ok.querySelector('h2,h3,h4,[class*="name"],[class*="title"],[class*="nombre"]');
    // fotos reales (no el gif vacío de carga diferida) + galería de la tarjeta (atributo "big", data-src, srcset…)
    const real = (el) => {
      for (const at of ['big', 'data-src', 'data-original', 'data-lazy', 'data-srcset', 'srcset', 'src']) {
        let v = (el.getAttribute(at) || '').trim();
        if (at.includes('srcset')) v = v.split(',')[0].trim().split(' ')[0];
        if (v && !v.startsWith('data:')) { try { return new URL(v, location.href).href; } catch (e) {} }
      }
      return (el.currentSrc && !el.currentSrc.startsWith('data:')) ? el.currentSrc : '';
    };
    const fotos = [];
    for (const im of ok.querySelectorAll('img')) { const u = real(im); if (u && !fotos.includes(u)) fotos.push(u); }
    out.push({
      texto: ok.innerText,
      titulo: (h ? h.innerText : (a.getAttribute('title') || img.getAttribute('alt') || '')).trim(),
      href: a.href,
      img: real(img) || fotos[0] || '',
      imgs: fotos
    });
  }
  return out;
}
"""


JS_MERCADOLIBRE = r"""
() => {
  const num = el => el ? parseInt((el.textContent || '').replace(/[^0-9]/g, ''), 10) || 0 : 0;
  const cards = document.querySelectorAll('.poly-card, li.ui-search-layout__item, .ui-search-result__wrapper, .andes-carousel-snapped__slide');
  const out = [];
  cards.forEach(c => {
    const t = c.querySelector('.poly-component__title, .ui-search-item__title, h2, h3, a[title]');
    const a = c.querySelector('a.poly-component__title, a[href*="mercadolibre.com.ar"], a[href]');
    const prev = c.querySelector('.andes-money-amount--previous .andes-money-amount__fraction, s .andes-money-amount__fraction');
    const cur = c.querySelector('.poly-price__current .andes-money-amount__fraction, .andes-money-amount--cents-superscript .andes-money-amount__fraction, .ui-search-price__second-line .andes-money-amount__fraction');
    const img = c.querySelector('img');
    if (!t || !cur) return;
    out.push({
      titulo: (t.textContent || t.getAttribute('title') || '').trim(),
      lista: num(prev), oferta: num(cur),
      url: a ? a.href.split('#')[0] : '',
      img: img ? (img.getAttribute('data-src') || img.currentSrc || img.src || '') : ''
    });
  });
  return out;
}
"""


async def raspar_mercadolibre(page, fuente, ahora, estado_anterior, estado_actual, hallazgos):
    """Tiendas oficiales de Mercado Libre: lee precio actual y precio tachado de cada tarjeta."""
    tienda, c = fuente["tienda"], 0
    m = re.search(r"mercadolibre\.com\.ar/(?:tienda|pagina)/([\w-]+)", fuente["url"])
    urls = []
    if m:   # listado de la tienda con filtro de descuento mínimo, ordenado por relevancia
        urls.append(f"https://listado.mercadolibre.com.ar/_Tienda_{m.group(1)}_Discount_{DESCUENTO_MINIMO}-100_NoIndex_True")
    urls.append(fuente["url"])
    filas = []
    for u in urls:
        try:
            await page.goto(u, timeout=55000, wait_until="domcontentloaded")
            await page.wait_for_timeout(5000)
            for _ in range(8):
                await page.mouse.wheel(0, 1500)
                await page.wait_for_timeout(1000)
            filas = await page.evaluate(JS_MERCADOLIBRE)
        except Exception as e:
            print(f"   ({u[:60]}… no cargó: {str(e)[:50]})")
            filas = []
        if filas:
            break
    vistos = set()
    for r in filas:
        titulo = re.sub(r"\s+", " ", r["titulo"]).strip()[:80]
        p_lista, p_of = r["lista"], r["oferta"]
        if not titulo_valido(titulo) or titulo in vistos or not (p_lista > p_of > 0):
            continue
        vistos.add(titulo)
        off = round((p_lista - p_of) / p_lista * 100)
        if off < DESCUENTO_MINIMO or off > DESCUENTO_MAXIMO:
            continue
        clave = f"{tienda}_{titulo}"
        est = "NUEVA" if clave not in estado_anterior else ("CAMBIO_PRECIO" if estado_anterior[clave]["Costo_Oferta"] != p_of else "ACTIVA")
        p_cli = round(p_of * MARGEN_GANANCIA, -2)
        item = {"Origen": tienda, "Producto": titulo, "Lista": p_lista, "Costo_Oferta": p_of, "OFF": off,
                "Precio_Venta": p_cli, "Ganancia": p_cli - p_of, "Modalidad_Promo": "ENVIO_ESTANDAR",
                "Imagen": r["img"], "URL_Compra": r["url"], "Estado": est, "Ultima_Revision": ahora}
        hallazgos.append(item)
        estado_actual[clave] = item
        c += 1
    return c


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
        # mismo nombre pero otro link = otro color/variante: antes se perdía; ahora entra con su propia clave
        otro = estado_actual[clave].get("URL_Compra", "")
        if not url or not otro or url.split("#")[0] == otro.split("#")[0]:
            return 0
        sufijo = re.sub(r"\.html?$", "", [x for x in url.split("?")[0].rstrip("/").split("/") if x and x != "p"][-1])[-30:]
        m_color = re.search(r"[?&]color=(\w+)", url)
        if m_color:
            sufijo += "-" + m_color.group(1)
        clave = f"{tienda}_{titulo} #{sufijo}"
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


# Listados paginados leídos desde la propia página (fetch + DOMParser): mucho más rápido que abrir cada página
# y sin depender de cuánto se muestra en pantalla. Lo usan Moov, Dexter, Stock Center, Digital Sport, Solo Deportes…
JS_HTML_PAGINADO = r"""
async ({plantilla, desde, paso, max_paginas, card, en_paralelo}) => {
  const vistos = new Set(), out = [];
  const textoDe = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const t = []; let n;
    while ((n = w.nextNode())) { const s = n.nodeValue.replace(/\s+/g, ' ').trim(); if (s) t.push(s); } return t.join('\n'); };
  let fin = false;
  for (let i = 0; i < max_paginas && !fin; i += en_paralelo) {
    const urls = [];
    for (let k = 0; k < en_paralelo && i + k < max_paginas; k++) urls.push(plantilla.replace('{n}', String(desde + (i + k) * paso)));
    const htmls = await Promise.all(urls.map(u => fetch(u, {credentials: 'include'}).then(r => r.ok ? r.text() : '').catch(() => '')));
    for (const h of htmls) {
      const d = new DOMParser().parseFromString(h, 'text/html');
      d.querySelectorAll('script,style,noscript').forEach(x => x.remove());
      let nuevos = 0;
      for (const c of d.querySelectorAll(card)) {
        const a = c.matches('a[href]') ? c : c.querySelector('a[href]');
        if (!a) continue;
        const href = new URL(a.getAttribute('href'), location.href).href.split('#')[0];
        if (vistos.has(href)) continue;
        vistos.add(href); nuevos++;
        const t = c.getAttribute('data-title') || (c.querySelector('.pdp-link a, .product-item-link, h3, h2, [class*="name" i], [class*="title" i]') || {}).textContent || a.getAttribute('title') || '';
        const imgs = [...c.querySelectorAll('img, source')].map(x => x.getAttribute('big') || x.getAttribute('data-src') || x.getAttribute('data-srcset') || x.getAttribute('srcset') || x.getAttribute('src') || '')
          .map(u => u.split(',')[0].trim().split(' ')[0]).filter(u => u && !u.startsWith('data:')).map(u => new URL(u, location.href).href);
        out.push({href, titulo: t.replace(/\s+/g, ' ').trim(), texto: textoDe(c), imgs});
      }
      if (!nuevos) { fin = true; }
    }
  }
  return out;
}
"""


async def raspar_html_paginado(page, fuente, ahora, estado_anterior, estado_actual, hallazgos):
    """Recorre TODO el listado de ofertas de la tienda (config "paginado" en tiendas.json) leyendo cada página con fetch."""
    tienda, c = fuente["tienda"], 0
    cfg = fuente["paginado"]
    await page.goto(fuente["url"], timeout=55000, wait_until="domcontentloaded")
    await page.wait_for_timeout(4000)
    for plantilla in cfg["plantillas"]:
        filas = await page.evaluate(JS_HTML_PAGINADO, {
            "plantilla": plantilla, "desde": int(cfg.get("desde", 0)), "paso": int(cfg.get("paso", 1)),
            "max_paginas": int(cfg.get("max_paginas", 50)), "card": cfg["card"], "en_paralelo": int(cfg.get("en_paralelo", 4))})
        print(f"   {plantilla[:70]}: {len(filas)} productos en el listado")
        for g in filas:
            nums = extraer_precios_sin_cuotas(g["texto"])
            if len(nums) < 2:
                continue
            nums_ord = sorted(set(nums), reverse=True)
            p_lista, p_of = nums_ord[0], nums_ord[1]
            if not (p_lista > p_of > 0):
                continue
            off = round((p_lista - p_of) / p_lista * 100)
            if off < DESCUENTO_MINIMO or off > DESCUENTO_MAXIMO:
                continue
            titulo = g["titulo"]
            if not titulo_valido(titulo):
                lineas = [l.strip() for l in g["texto"].splitlines() if titulo_valido(l) and "$" not in l and "%" not in l]
                titulo = lineas[0] if lineas else ""
            imgs = fotos_propias(g["href"], deduplicar_imagenes(g["imgs"], g["href"]))
            c += _agregar_oferta(tienda, titulo, p_lista, p_of, (imgs or [""])[0], g["href"],
                                 ahora, estado_anterior, estado_actual, hallazgos, imgs if len(imgs) > 1 else None, None)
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


async def raspar_dash_directo(page, tienda, ahora, estado_anterior, estado_actual, hallazgos):
    c = 0
    rutas_dash = [
        "https://www.dashdeportes.com.ar/black-friday-2026?map=productClusterNames&order=OrderByReleaseDateDESC",
        "https://www.dashdeportes.com.ar/calzado/zapatillas?order=OrderByBestDiscountDESC",
        "https://www.dashdeportes.com.ar/indumentaria?order=OrderByBestDiscountDESC"
    ]
    for ruta in rutas_dash:
        if c >= 120:
            break
        try:
            await page.goto(ruta, timeout=45000, wait_until="domcontentloaded")
            await page.wait_for_timeout(6500)
            for _ in range(7):
                await page.mouse.wheel(0, 1500)
                await page.wait_for_timeout(1300)

            # Solo contenedores individuales de producto VTEX para no mezclar precios de distintas tarjetas
            bloques = await page.query_selector_all("article.vtex-product-summary-2-x-element, .vtex-product-summary-2-x-container, section.vtex-product-summary-2-x-container")
            for b in bloques:
                if c >= 120:
                    break
                try:
                    txt = (await b.inner_text()).strip()
                    if "$" not in txt or len(txt) < 15 or len(txt) > 650:
                        continue

                    nums = extraer_precios_sin_cuotas(txt)
                    off_badge = 0
                    m_pct = re.search(r"-\s*(\d{2})\s*%", txt)
                    if m_pct:
                        off_tag = int(m_pct.group(1))
                        if DESCUENTO_MINIMO <= off_tag <= DESCUENTO_MAXIMO:
                            off_badge = off_tag

                    if len(nums) >= 2:
                        # Ordenamos de mayor a menor; en VTEX el primero suele ser lista y el segundo oferta
                        nums_ord = sorted(list(set(nums)), reverse=True)
                        p_lista = nums_ord[0]
                        p_of = nums_ord[1]
                        calc_off = round(((p_lista - p_of) / p_lista) * 100)
                        if not (DESCUENTO_MINIMO <= calc_off <= DESCUENTO_MAXIMO):
                            continue
                        # Si hay badge visible y difiere mucho del calculado (>4%), descartamos por lectura ambigua
                        if off_badge > 0 and abs(calc_off - off_badge) > 4:
                            continue
                        off = off_badge if off_badge > 0 else calc_off
                    elif len(nums) == 1 and off_badge > 0:
                        p_of = nums[0]
                        p_lista = round(p_of / (1 - off_badge / 100))
                        off = off_badge
                    else:
                        continue

                    # Extraer título desde el nodo específico de nombre en VTEX
                    t_el = await b.query_selector(".vtex-product-summary-2-x-productBrand, .vtex-product-summary-2-x-nameContainer, h2, h3")
                    nom = (await t_el.inner_text()).strip() if t_el else ""
                    nom = re.sub(r"\s+", " ", nom).strip()
                    if not titulo_valido(nom):
                        lineas = [
                            re.sub(r"\s+", " ", l).strip() for l in txt.splitlines()
                            if titulo_valido(l) and "$" not in l and "%" not in l
                        ]
                        nom = lineas[0] if lineas else ""
                    if not titulo_valido(nom):
                        continue

                    nom = nom[:80]
                    clave = f"{tienda}_{nom}"
                    if clave in estado_actual:
                        continue

                    href = await b.get_attribute("href") or ""
                    if not href:
                        l_el = await b.query_selector("a[href]")
                        href = await l_el.get_attribute("href") if l_el else ""
                    if href and href.startswith("/"):
                        href = "https://www.dashdeportes.com.ar" + href

                    i_el = await b.query_selector("img")
                    img_url = (await i_el.get_attribute("src") or await i_el.get_attribute("data-src") or "") if i_el else ""

                    p_cli = round(p_of * MARGEN_GANANCIA, -2)
                    est = "NUEVA" if clave not in estado_anterior else ("CAMBIO_PRECIO" if estado_anterior[clave]["Costo_Oferta"] != p_of else "ACTIVA")
                    item = {
                        "Origen": tienda, "Producto": nom, "Lista": p_lista,
                        "Costo_Oferta": p_of, "OFF": off, "Precio_Venta": p_cli,
                        "Ganancia": p_cli - p_of, "Modalidad_Promo": "ENVIO_ESTANDAR",
                        "Imagen": img_url, "URL_Compra": href, "Estado": est,
                        "Ultima_Revision": ahora
                    }
                    hallazgos.append(item)
                    estado_actual[clave] = item
                    c += 1
                except Exception:
                    continue
        except Exception:
            continue
    return c

async def correr_buscador():
    estado_anterior = cargar_estado_anterior()
    hallazgos, estado_actual = [], {}
    ahora = datetime.now(HORA_AR).strftime("%Y-%m-%d %H:%M")   # hora argentina, corra en la PC o en GitHub
    print(f"Iniciando rastreo ({ahora})...")
    async with async_playwright() as p:
        # Navegador completo (no el "headless shell", que algunas tiendas como Adidas bloquean):
        # primero Chrome instalado en la PC, si no Chromium completo, si no el de siempre.
        browser = None
        for canal in ("chrome", "chromium", None):
            try:
                kw = {"channel": canal} if canal else {}
                browser = await p.chromium.launch(
                    headless=True,
                    args=["--disable-blink-features=AutomationControlled", "--no-sandbox"], **kw)
                print(f"Navegador: {canal or 'por defecto'}")
                break
            except Exception as e:
                print(f" (navegador {canal} no disponible: {str(e)[:80]})")
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            viewport={"width": 1366, "height": 768},
            locale="es-AR",
            extra_http_headers={"Accept-Language": "es-AR,es;q=0.9,en;q=0.8"}
        )
        await context.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
        page = await context.new_page()

        selectores_cards = ", ".join([
            ".product-tile", ".product", ".tile-body", ".js-item-product",
            ".product-item", ".gl-product-card", ".glass-product-card",
            "[data-auto-id='glass-hockeycard-link']", "[data-testid='product-card']",
            ".vtex-product-summary-2-x-container",
            "[class*='product-summary']", "[class*='ProductCard']", "article"
        ])

        conteo = {}
        for fuente in URLS_OBJETIVO:
            tienda = fuente["tienda"]
            print(f"Analizando {tienda}...")
            c = 0
            try:
                if fuente.get("paginado"):
                    c = await raspar_html_paginado(page, fuente, ahora, estado_anterior, estado_actual, hallazgos)
                    print(f" -> {c} ofertas reales en {tienda}")
                    conteo[tienda] = c
                    continue
                if tienda == "Dash Deportes" and fuente.get("tipo") != "vtex_api":
                    c = await raspar_dash_directo(page, tienda, ahora, estado_anterior, estado_actual, hallazgos)
                    print(f" -> {c} ofertas reales en {tienda}")
                    conteo[tienda] = c
                    continue
                if fuente.get("tipo") in ("vtex_api", "zara"):
                    lector = {"vtex_api": raspar_vtex_api, "zara": raspar_zara}[fuente["tipo"]]
                    c = await lector(page, fuente, ahora, estado_anterior, estado_actual, hallazgos)
                    print(f" -> {c} ofertas reales en {tienda}")
                    conteo[tienda] = c
                    continue
                if fuente.get("tipo") == "mercadolibre":
                    c = await raspar_mercadolibre(page, fuente, ahora, estado_anterior, estado_actual, hallazgos)
                    print(f" -> {c} ofertas reales en {tienda}")
                    conteo[tienda] = c
                    continue

                # una tienda puede tener varias páginas de ofertas: "url" + "urls_extra".
                # Con "paginar" (tiendas Salesforce: Moov, Dexter, Puma…) recorre ?start=0,48,96… hasta que una página
                # no traiga ofertas nuevas: antes solo se leía la primera página (24-48 productos de cientos).
                pag = fuente.get("paginar")
                urls_t = [fuente["url"]] + list(fuente.get("urls_extra") or [])
                if pag:
                    paso, maxp = int(pag.get("paso", 48)), int(pag.get("max_paginas", 20))
                    base = re.sub(r"[?&](start|sz)=\d+", "", fuente["url"])
                    sep = "&" if "?" in base else "?"
                    urls_t = [f"{base}{sep}start={i * paso}&sz={paso}" for i in range(maxp)]
                for u in urls_t:
                  c_ini = c
                  try:
                    await page.goto(u, timeout=55000, wait_until="domcontentloaded")
                    await page.wait_for_timeout(6000)
                    for _ in range(5):
                        await page.mouse.wheel(0, 1300)
                        await page.wait_for_timeout(1200)

                    cards = await page.query_selector_all(selectores_cards)
                    for card in cards:
                        try:
                            texto_card = await card.inner_text()
                            nums = extraer_precios_sin_cuotas(texto_card)
                            if len(nums) < 2:
                                continue

                            nums_ord = sorted(list(set(nums)), reverse=True)
                            p_lista, p_of = nums_ord[0], nums_ord[1]
                            if not (p_lista > p_of > 0):
                                continue

                            off = round(((p_lista - p_of) / p_lista) * 100)
                            if off < DESCUENTO_MINIMO or off > DESCUENTO_MAXIMO:
                                continue

                            t_el = await card.query_selector(".js-item-name, .pdp-link a, .link, .product-name, .gl-product-card__name, [data-auto-id='product-card-title'], .vtex-product-summary-2-x-productBrand, [class*='productBrand'], h2, h3, a[title]")
                            titulo = (await t_el.inner_text()).strip() if t_el else ""
                            if not titulo_valido(titulo):
                                lineas = [l.strip() for l in texto_card.splitlines() if titulo_valido(l) and "$" not in l and "%" not in l]
                                titulo = lineas[0] if lineas else ""
                            if not titulo_valido(titulo):
                                continue

                            l_el = await card.query_selector("a[href]")
                            href = await l_el.get_attribute("href") if l_el else ""
                            if not href:
                                href = await card.get_attribute("href") or ""
                            if href and href.startswith("/"):
                                href = "/".join(u.split("/")[:3]) + href

                            i_el = await card.query_selector("img")
                            img_url = ""
                            if i_el:   # las fotos diferidas (Tiendanube, etc.) traen un gif vacío en src
                                for attr in ("src", "data-src", "data-srcset", "srcset"):
                                    v = (await i_el.get_attribute(attr) or "").strip()
                                    if v and not v.startswith("data:"):
                                        img_url = v.split(",")[0].split(" ")[0]
                                        if img_url.startswith("//"):
                                            img_url = "https:" + img_url
                                        break

                            p_cli = round(p_of * MARGEN_GANANCIA, -2)
                            nom = re.sub(r"\s+", " ", titulo.splitlines()[0]).strip()[:80]
                            clave = f"{tienda}_{nom}"
                            if clave in estado_actual:
                                continue

                            modalidad = "REVISAR_RETIRO_SUCURSAL" if tienda == "Moov" else "ENVIO_ESTANDAR"
                            est = "NUEVA" if clave not in estado_anterior else ("CAMBIO_PRECIO" if estado_anterior[clave]["Costo_Oferta"] != p_of else "ACTIVA")
                            item = {
                                "Origen": tienda, "Producto": nom, "Lista": p_lista,
                                "Costo_Oferta": p_of, "OFF": off, "Precio_Venta": p_cli,
                                "Ganancia": p_cli - p_of, "Modalidad_Promo": modalidad,
                                "Imagen": img_url, "URL_Compra": href, "Estado": est,
                                "Ultima_Revision": ahora
                            }
                            try:   # todas las fotos que ya trae la tarjeta (galería, carga diferida)
                                fotos_card = fotos_propias(href, deduplicar_imagenes(await card.evaluate(JS_FOTOS_TARJETA), href or u))  # sin logos ni rellenos ni fotos de otros artículos
                                if fotos_card:
                                    if not normalizar_img(item["Imagen"], href or u):   # la 1ª imagen era un logo/relleno
                                        item["Imagen"] = fotos_card[0]
                                    if len(fotos_card) > 1:
                                        item["imagenes"] = fotos_card
                            except Exception:
                                pass
                            hallazgos.append(item)
                            estado_actual[clave] = item
                            c += 1
                        except Exception:
                            continue
                    if c == c_ini:
                        print(f"   0 tarjetas en {u[:70]} · título de la página: {(await page.title())[:70]!r}")
                    if c == c_ini:   # plan B: lector genérico
                        for g in await page.evaluate(JS_GENERICO):
                            nums = extraer_precios_sin_cuotas(g["texto"])
                            if len(nums) < 2:
                                continue
                            nums_ord = sorted(set(nums), reverse=True)
                            p_lista, p_of = nums_ord[0], nums_ord[1]
                            off = round((p_lista - p_of) / p_lista * 100) if p_lista else 0
                            if not (p_lista > p_of > 0) or off < DESCUENTO_MINIMO or off > DESCUENTO_MAXIMO:
                                continue
                            titulo = g["titulo"]
                            if not titulo_valido(titulo):
                                lineas = [l.strip() for l in g["texto"].splitlines() if titulo_valido(l) and "$" not in l and "%" not in l]
                                titulo = lineas[0] if lineas else ""
                            if not titulo_valido(titulo):
                                continue
                            nom = re.sub(r"\s+", " ", titulo.splitlines()[0]).strip()[:80]
                            clave = f"{tienda}_{nom}"
                            if clave in estado_actual:
                                continue
                            p_cli = round(p_of * MARGEN_GANANCIA, -2)
                            est = "NUEVA" if clave not in estado_anterior else ("CAMBIO_PRECIO" if estado_anterior[clave]["Costo_Oferta"] != p_of else "ACTIVA")
                            item = {"Origen": tienda, "Producto": nom, "Lista": p_lista, "Costo_Oferta": p_of, "OFF": off,
                                    "Precio_Venta": p_cli, "Ganancia": p_cli - p_of, "Modalidad_Promo": "ENVIO_ESTANDAR",
                                    "Imagen": g["img"], "URL_Compra": g["href"], "Estado": est, "Ultima_Revision": ahora}
                            if len(g.get("imgs") or []) > 1:   # la tarjeta ya trae su galería (Digital Sport, etc.)
                                item["imagenes"] = fotos_propias(g["href"], deduplicar_imagenes(g["imgs"], g["href"]))
                            hallazgos.append(item)
                            estado_actual[clave] = item
                            c += 1
                    if pag:
                        print(f"   página {u[-24:]}: {c - c_ini} ofertas nuevas")
                        if c == c_ini:      # se terminó el listado
                            break
                  except Exception as e:
                    print(f"   ({u[:70]} no cargó: {str(e)[:60]})")
                    if pag:
                        break
                print(f" -> {c} ofertas reales en {tienda}")
                conteo[tienda] = c
            except Exception as e:
                print(f" Error en {tienda}: {e}")
                conteo[tienda] = f"error: {str(e)[:120]}"

        if PROBAR_TIENDAS:   # diagnóstico: no toca estado, historial ni archivos de la web
            await browser.close()
            with open("diagnostico_tiendas.csv", "w", encoding="utf-8") as f:
                f.write("tienda;url;ofertas_encontradas;que_hacer\n")
                for fu in URLS_OBJETIVO:
                    v = conteo.get(fu["tienda"], "sin datos")
                    hacer = ("OK" if isinstance(v, int) and v > 0 else
                             "Revisar la URL de la sección sale o los selectores" if isinstance(v, int) else
                             "La página no cargó: revisar URL o bloqueo")
                    f.write(f'{fu["tienda"]};{fu["url"]};{v};{hacer}\n')
            ok = sum(1 for v in conteo.values() if isinstance(v, int) and v > 0)
            print(f"\nDiagnóstico: {ok} de {len(URLS_OBJETIVO)} tiendas trajeron ofertas → diagnostico_tiendas.csv")
            return

        # ---- 2ª pasada: galería de fotos + talles disponibles / agotados ----
        if REVISAR_DETALLE and hallazgos:
            await enriquecer_detalles(context, hallazgos, estado_anterior, ahora)
        await browser.close()

    # Filtro final del catálogo (exclusiones.py): tiendas/marcas dadas de baja, fuera de rubro, publicaciones rotas
    descartes = {}
    for item in list(hallazgos):
        m = motivo_baja(item.get("Origen"), item.get("Producto"), item.get("URL_Compra"))
        if m:
            descartes[m] = descartes.get(m, 0) + 1
            hallazgos.remove(item)
    for k in [k for k, v in estado_actual.items() if motivo_baja(v.get("Origen"), v.get("Producto"), v.get("URL_Compra"))]:
        del estado_actual[k]
    if descartes:
        print(f"Descartados del catálogo: {descartes}")

    for item in hallazgos:
        completar_campos_detalle(item)
    # Fotos de otros artículos (relacionados, banners, logos de pago): fuera de todas las galerías
    r_img = limpiar_lote(hallazgos)
    print(f"Fotos ajenas quitadas: {r_img['fotos_quitadas']} en {r_img['productos_corregidos']} productos")

    # Historial de precios, movimientos y estadisticas_web.json (antes de pisar el estado)
    try:
        movs = actualizar_historial(hallazgos, estado_anterior, ahora, MARGEN_GANANCIA)
        bajas = sum(1 for m in movs if m["tipo"] == "baja")
        print(f"Historial: {len(movs)} movimientos ({bajas} bajas de precio) · estadisticas_web.json actualizado")
    except Exception as e:
        print(f" Aviso: no se pudo actualizar el historial: {e}")

    with open(ARCHIVO_ESTADO, "w", encoding="utf-8") as f:
        json.dump(estado_actual, f, indent=2, ensure_ascii=False)

    if hallazgos:
        df = pd.DataFrame(hallazgos).sort_values(by=["OFF", "Ganancia"], ascending=[False, False])

        # Excel interno: las listas se guardan como texto legible
        df_x = df.copy()
        for col in ("imagenes", "talles_disponibles", "talles_agotados"):
            df_x[col] = df_x[col].apply(lambda v: " | ".join(v) if isinstance(v, list) else v)
        df_x["talles_todos"] = df_x["talles_todos"].apply(
            lambda v: ", ".join(f"{t['talle']}{'' if t['disponible'] else ' (agotado)'}" for t in v) if isinstance(v, list) else v)
        df_x["cant_fotos"] = df["imagenes"].apply(lambda v: len(v) if isinstance(v, list) else 0)
        df_x.to_excel("ofertas_interno.xlsx", index=False)

        # JSON público para la web (sin costo ni ganancia)
        cols_web = ["Origen", "Producto", "Lista", "OFF", "Precio_Venta", "Modalidad_Promo", "Imagen", "imagen",
                    "imagenes", "talles_disponibles", "talles_agotados", "talles_todos", "talles_fuente",
                    "Estado", "Ultima_Revision", "historial", "min_60d", "dias_historial", "semaforo"]
        cols_web = [c for c in cols_web if c in df.columns]
        if not INCLUIR_ORIGEN_EN_WEB:
            cols_web.remove("Origen")
        df[cols_web].to_json("ofertas_web.json", orient="records", indent=2, force_ascii=False)

        con_fotos = int((df["imagenes"].apply(len) > 1).sum())
        con_talles = int((df["talles_todos"].apply(len) > 0).sum())
        con_agot = int((df["talles_agotados"].apply(len) > 0).sum())
        print(f"LISTO: {len(df)} ofertas reales guardadas en ofertas_interno.xlsx y ofertas_web.json")
        print(f"       {con_fotos} con galería (2+ fotos) · {con_talles} con talles · {con_agot} con talles agotados marcados")
    else:
        print("Sin ofertas reales en esta pasada.")

    # Comparador: agrupa el mismo modelo entre tiendas → comparador.json
    try:
        import armar_comparador
        armar_comparador.main()
    except Exception as e:
        print(f" Aviso: no se pudo armar comparador.json: {e}")


async def probar_detalle(url):
    """Prueba rápida: python scraper_ofertas.py --detalle URL_DEL_PRODUCTO"""
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--disable-blink-features=AutomationControlled", "--no-sandbox"])
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            viewport={"width": 1366, "height": 768}, locale="es-AR")
        res = await obtener_detalle(context, {"URL_Compra": url, "Producto": url, "Imagen": ""})
        await browser.close()
    print(json.dumps(res, indent=2, ensure_ascii=False))

if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--detalle":
        asyncio.run(probar_detalle(sys.argv[2]))
    else:
        if "--sin-detalle" in sys.argv:
            REVISAR_DETALLE = False
        if "--probar-tiendas" in sys.argv:   # prueba rápida de todas las tiendas, sin tocar datos
            PROBAR_TIENDAS, REVISAR_DETALLE = True, False
        if "--solo" in sys.argv:             # ej.: --solo "Digital Sport"
            nombre = sys.argv[sys.argv.index("--solo") + 1].lower()
            URLS_OBJETIVO[:] = [u for u in URLS_OBJETIVO if nombre in u["tienda"].lower()]
        asyncio.run(correr_buscador())
