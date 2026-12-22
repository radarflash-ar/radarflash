# -*- coding: utf-8 -*-
"""
Fotos propias de cada producto: evita que la galería muestre fotos de OTROS artículos.

Por qué hace falta: muchas tiendas tienen, en la misma página del producto, carruseles de
"Productos relacionados", "Completá el look", logos de medios de pago o banners. Si el lector
toma esas imágenes, la ficha termina mostrando remeras, buzos o zapatillas de otras marcas.

Dos reglas, en este orden:
  1. CÓDIGO DEL ARTÍCULO: si el link del producto trae un código (Digital Sport ...-759570/,
     Moov PU410189-06.html, Reebok ...-rbk1100225472, VTEX ...-1201a476108-000/p) y alguna foto
     lo repite en su nombre, se quedan SOLO las fotos que lo repiten.
  2. FOTOS COMPARTIDAS: una misma foto que aparece en 3 o más productos distintos de la misma
     tienda no es de ninguno (relacionados, banners, logos). Se saca de todos, salvo del producto
     cuya foto principal (la de la tarjeta del listado) es esa misma.

Lo usan el buscador (scraper_ofertas.py), el armado del comparador (armar_comparador.py) y
la limpieza de datos (limpiar_imagenes.py).
"""
import re
from collections import defaultdict
from urllib.parse import urlparse

MIN_PRODUCTOS_COMPARTIDA = 3
_PALABRAS_SLUG = {"p", "prod", "producto", "productos", "products", "pd", "item"}


def codigos_url(url):
    """Códigos de artículo del link: partes del último tramo con números y 5+ caracteres."""
    partes = [x for x in urlparse(url or "").path.lower().split("/") if x and x not in _PALABRAS_SLUG]
    if not partes:
        return []
    ultimo = re.sub(r"\.html?$", "", partes[-1])
    return [t for t in re.split(r"[-_.]+", ultimo) if len(t) >= 5 and re.search(r"\d", t)]


def _plano(u):
    return re.sub(r"[^a-z0-9]", "", (u or "").split("?")[0].lower())


def _coincide(img, patron):
    tipo, c = patron
    if tipo == "num":       # enteros, aunque la foto los parta con - o _ (1369771-001_2.jpg)
        return bool(re.search(r"(?<!\d)" + "[-_]?".join(c) + r"(?!\d)", (img or "").split("?")[0].lower()))
    return c in _plano(img)  # sin separadores: UBU07FB068 ≈ UB_U07FB068


def patrones(codigos, imgs):
    """Para cada código del link, la forma más larga que aparece en alguna foto:
    - solo números (Digital Sport 759570, Puma 633102, Sporting 1369771001): enteros;
    - letras + números (Moov PU410189, Reebok RBK2100AR7676): enteros y, si ninguna foto los trae,
      recortando el final de a un carácter (la URL dice N2T0003652XL425 y la foto N2T000365425),
      pero NUNCA más corto que lo necesario: así RBK2100AR7676 no termina aceptando cualquier RBK2100…;
    - letra + número largo (Zara p13009710 → 13009710709-a1.jpg): también solo la parte numérica."""
    out = []
    for c in codigos:
        if c.isdigit():
            if any(_coincide(u, ("num", c)) for u in imgs):
                out.append(("num", c))
            continue
        for n in range(len(c), max(6, len(c) - 6) - 1, -1):
            if any(_coincide(u, ("txt", c[:n])) for u in imgs):
                out.append(("txt", c[:n]))
                break
        num = re.sub(r"^[a-z]+", "", c)
        if num != c and num.isdigit() and len(num) >= 7 and any(_coincide(u, ("txt", num)) for u in imgs):
            out.append(("txt", num))
    return out


def foto_tiene_codigo(img, pats):
    return any(_coincide(img, p) for p in pats)


def foto_anonima(img):
    """Fotos cuyo nombre no dice de qué artículo son (VTEX .../arquivos/ids/495923-800-auto):
    no se pueden juzgar por código, así que la regla 1 no las saca."""
    return bool(re.search(r"/arquivos/ids/\d+(?:-\d+-(?:\d+|auto))?/?$", (img or "").split("?")[0]))


def fotos_propias(url, imgs, principal=""):
    """Regla 1. Devuelve las fotos del mismo artículo; si ninguna trae el código, las deja como están."""
    imgs = [u for u in (imgs or []) if u]
    cods = codigos_url(url)
    if not cods or not imgs:
        return imgs
    pats = patrones(cods, imgs)
    propias = [u for u in imgs if foto_tiene_codigo(u, pats)]
    if not propias:
        # Digital Sport a veces usa para las fotos el número de otra variante (link ...-747386/, fotos
        # ...-747387-500x500): ahí valen solo las del mismo número que la foto principal.
        ids = [re.search(r"/files/products/[0-9a-f]+-(\d+)-", u) for u in imgs]
        if all(ids):
            ref = re.search(r"/files/products/[0-9a-f]+-(\d+)-", principal or "") or ids[0]
            return [u for u, m in zip(imgs, ids) if m.group(1) == ref.group(1)]
        return imgs
    propias = [u for u in imgs if u in propias or foto_anonima(u)]   # mismo orden de la galería
    if principal and principal in propias:          # la foto de la tarjeta, primero
        propias.remove(principal)
        propias.insert(0, principal)
    return propias


def clave_foto(u):
    """La misma foto en otro tamaño / con otro ?v= cuenta como la misma."""
    base = (u or "").split("?")[0].split("#")[0].lower()
    m = re.search(r"/arquivos/ids/(\d+)", base)
    if m:
        return "vtex:" + m.group(1)
    base = re.sub(r"-\d{2,4}x\d{2,4}(?=\.\w+$)", "", base)            # Digital Sport -500x500
    base = re.sub(r"-(?:\d{2,4}-\d{1,4}|\d{2,4})(?=\.\w+$)", "", base) if "mitiendanube" in base else base  # Tiendanube -480-0
    return base


def limpiar_lote(items, campo_tienda="Origen", campo_url="URL_Compra", campo_fotos="imagenes", campo_principal="Imagen"):
    """Aplica las dos reglas a una lista de productos (dicts) y los corrige en el lugar.
    Devuelve {'productos_corregidos': n, 'fotos_quitadas': n}."""
    quitadas, corregidos = 0, 0
    # Regla 1: código del artículo
    for it in items:
        antes = list(it.get(campo_fotos) or [])
        despues = fotos_propias(it.get(campo_url), antes, it.get(campo_principal) or "")
        if len(despues) != len(antes):
            it[campo_fotos] = despues
            quitadas += len(antes) - len(despues)
            corregidos += 1
    # Regla 2: fotos repetidas en 3+ productos distintos de la misma tienda
    usos = defaultdict(set)      # (tienda, clave) -> productos que la tienen
    duenio = defaultdict(set)    # (tienda, clave) -> productos que la tienen como foto principal
    for i, it in enumerate(items):
        t = it.get(campo_tienda) or ""
        for u in it.get(campo_fotos) or []:
            usos[(t, clave_foto(u))].add(i)
        if it.get(campo_principal):
            duenio[(t, clave_foto(it[campo_principal]))].add(i)
    for i, it in enumerate(items):
        t = it.get(campo_tienda) or ""
        fotos = list(it.get(campo_fotos) or [])
        pats = patrones(codigos_url(it.get(campo_url)), fotos)
        buenas = []
        for u in fotos:
            k = (t, clave_foto(u))
            compartida = len(usos[k]) >= MIN_PRODUCTOS_COMPARTIDA
            es_suya = duenio[k] == {i} or (pats and foto_tiene_codigo(u, pats))
            if compartida and not es_suya:
                continue
            buenas.append(u)
        if len(buenas) != len(fotos):
            quitadas += len(fotos) - len(buenas)
            corregidos += 1
            it[campo_fotos] = buenas
    # La foto principal siempre sale de su galería (si la galería quedó vacía, se conserva la de la tarjeta)
    for it in items:
        fotos = it.get(campo_fotos) or []
        if fotos:
            it[campo_principal] = fotos[0]
            if "imagen" in it:
                it["imagen"] = fotos[0]
        elif it.get(campo_principal):
            it[campo_fotos] = [it[campo_principal]]
    return {"productos_corregidos": corregidos, "fotos_quitadas": quitadas}
