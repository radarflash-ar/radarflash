"""RadarFlash · Normalización, filtrado y deduplicación de imágenes + extracción desde tarjetas
Código real copiado de scraper_ofertas.py. Requiere: re, urllib.parse (urlparse, urljoin),
Playwright (page.evaluate) y las constantes del scraper (DESCUENTO_MINIMO, MAX_IMAGENES…)."""

PALABRAS_IMG_RUIDO = re.compile(
    r"(logo|icon|icono|sprite|favicon|banner|placeholder|loading|loader|spinner|badge|"
    r"flag|bandera|payment|tarjeta|medios-de-pago|whatsapp|facebook|instagram|"
    r"tiktok|youtube|arrow|flecha|star|rating|size-?guide|guia-de-talles|blank|pixel|1x1|/brands?/|/marcas?/)",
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


