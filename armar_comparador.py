"""
armar_comparador.py — Arma comparador.json (lo que lee comparador.html).

Junta lo que ya genera el scraper:
  - estado_stock.json      → ofertas actuales (precio REAL de la tienda = Costo_Oferta)
  - historial_precios.json → historial por tienda (historial_precios.py)
y agrupa el MISMO modelo vendido en varias tiendas en un solo producto.

Uso (después de cada corrida del scraper, o al final de correr_buscador):
  python armar_comparador.py
"""
import json
import re
import unicodedata
from datetime import datetime, timedelta, timezone

from historial_precios import detectar_marca, _leer, _guardar
from exclusiones import motivo_baja

ARCHIVO_ESTADO = "estado_stock.json"
ARCHIVO_HISTORIAL = "historial_precios.json"
ARCHIVO_SALIDA = "comparador.json"
ARCHIVO_PATROCINADOS = "patrocinados.json"   # lista de nombres/ids pagados (opcional)
ARCHIVO_COMERCIAL = "tiendas_comercial.csv"   # afiliados, cupones y patrocinios por tienda (lo editás vos)
CAMPOS_COMERCIALES = ["tienda", "base_url", "tracking_template", "tracking_params", "coupon_code", "coupon_texto",
                      "coupon_vence", "is_sponsored", "sponsor_desde", "sponsor_vence", "sponsor_cupos", "utm_campaign", "notas"]
PATROCINADOS_POR_TIENDA = 3   # cuántos productos destaca una tienda patrocinada (los de mayor descuento)
DIAS_VENTANA = 60
MIN_OFF = 10   # igual que DESCUENTO_MINIMO del scraper

# Mismas reglas de exclusión que la web de RadarFlash (index.html)
MARCAS_EXCLUIDAS = []   # ahora se muestran todas las marcas
PALABRAS_EXCLUIDAS = ["botella", "vaso", "llavero"]
# Modelos que son zapatillas aunque el nombre no diga "zapatillas"
RE_MODELO_ZAPATILLA = re.compile(r"\b(air ?max|air force|dunk|pegasus|vomero|zoom|revolution|killshot|jordan|samba|gazelle|"
                                 r"campus|forum|superstar|stan smith|ultraboost|galaxy|suede|rs-?x|cali|caven|court|"
                                 r"runner|gel-|nitro|deviate|velocity|cortez|blazer|p-6000|vl court|grand court|shox|metcon|total 90|tiempo|phantom|mercurial|predator)\b", re.I)

# Palabras que no ayudan a reconocer el modelo entre tiendas
RUIDO = {"zapatillas", "zapatilla", "botines", "botin", "remera", "camiseta", "buzo", "campera", "short",
         "pantalon", "calza", "de", "para", "con", "en", "el", "la", "los", "las", "y", "sportswear",
         "running", "training", "urbanas", "originals", "unisex"}
GENEROS = [("nino", "Niños"), ("nina", "Niños"), ("ninos", "Niños"), ("junior", "Niños"), ("juvenil", "Niños"),
           ("juveniles", "Niños"), ("kids", "Niños"), ("infantil", "Niños"),
           ("mujer", "Mujer"), ("dama", "Mujer"), ("hombre", "Hombre"), ("unisex", "Unisex")]
CATEGORIAS = [("botin", "Botines"), ("zapatill", "Zapatillas"), ("ojota", "Ojotas"), ("remera", "Remeras"),
              ("camiseta", "Remeras"), ("buzo", "Buzos"), ("campera", "Camperas"), ("short", "Shorts"),
              ("pantalon", "Pantalones"), ("calza", "Calzas"), ("jean", "Jeans"), ("bermuda", "Bermudas"),
              ("boardshort", "Mallas"), ("malla", "Mallas"), ("traje de bano", "Mallas"), ("camisa", "Camisas"),
              ("chomba", "Chombas"), ("polo", "Chombas"), ("vestido", "Vestidos"), ("pollera", "Polleras"),
              ("sweater", "Sweaters"), ("cardigan", "Sweaters"), ("musculosa", "Musculosas"), ("hoodie", "Buzos"),
              ("chaleco", "Camperas"), ("parka", "Camperas"), ("chinela", "Ojotas"), ("sandalia", "Ojotas"),
              ("mochila", "Accesorios"), ("bolso", "Accesorios"), ("rinonera", "Accesorios"), ("gorra", "Accesorios"),
              ("gorro", "Accesorios"), ("guantes", "Accesorios"), ("cap ", "Accesorios"), ("medias", "Medias"), ("boxer", "Ropa interior")]


def norm(s):
    s = unicodedata.normalize("NFD", str(s or "").lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", s)


def detectar(lista, n, defecto):
    for clave, valor in lista:
        if re.search(r"\b" + clave, n):
            return valor
    return defecto


def clave_modelo(nombre, marca, genero):
    """Misma marca + mismo género + mismas palabras de modelo = mismo producto."""
    toks = [t for t in norm(nombre).split() if t not in RUIDO and t not in norm(marca).split()
            and not any(t == g for g, _ in GENEROS) and t != "hombre"]
    return f"{norm(marca)}|{genero}|{' '.join(sorted(set(toks)))}"


# ---------- limpieza final (nombres, fotos, ofertas repetidas de la misma tienda) ----------
RE_NOMBRE_BASURA = re.compile(r"^(precio reducido|talles con stock|mujer - moda|hombre - moda|nuevo|sale|oferta)", re.I)
RE_IMG_MALA = re.compile(r"(\.svg($|\?)|/brands?/|-brand\.|/labels/|cucarda|whatsapp\.net|logo)", re.I)


def nombre_desde_url(url, minimo=3):
    """'.../zapatillas-puma-mayze-lth-moda-mujer-9611496/p' → 'Zapatillas Puma Mayze Lth Moda Mujer'"""
    from urllib.parse import urlparse
    partes = [x for x in urlparse(url).path.split("/") if x and x not in ("p", "prod", "sale", "producto", "pd")]
    if not partes:
        return ""
    slug = re.sub(r"\.html?$", "", partes[-1] if len(partes[-1]) > 12 else max(partes, key=len))
    pal = [w for w in re.split(r"[-_]+", slug) if w and not re.search(r"\d{4,}", w) and not re.fullmatch(r"[a-z]{0,3}\d+[a-z0-9]*", w.lower())]
    return " ".join(w.capitalize() for w in pal) if len(pal) >= minimo else ""


def nombre_generico(nombre, marca):
    toks = [t for t in norm(nombre).split() if t not in RUIDO and t not in norm(marca).split()
            and not any(t == g for g, _ in GENEROS) and t not in ("moda", "nike", "mujer")]
    return bool(RE_NOMBRE_BASURA.search(nombre.strip())) or len(toks) < 1 or norm(nombre).strip() in ("nike sportswear", "nike")


def arreglar_imagen(img, url):
    from urllib.parse import urlparse
    if not img or RE_IMG_MALA.search(img):
        return ""
    img = img.strip()
    if img.startswith(("data:", "blob:")) or re.search(r"\.(gif|ico)($|\?)|placeholder|no-?image|sin-?foto|spacer|blank\.", img, re.I):
        return ""   # gif vacío de carga diferida o imagen de relleno
    if img.startswith("//"):
        return "https:" + img
    if img.startswith("/"):
        u = urlparse(url)
        return f"{u.scheme}://{u.netloc}{img}" if u.netloc else ""
    return img


TIENDA_MARCA = {"Nike AR": "Nike", "Puma AR": "Puma", "Adidas AR": "Adidas", "New Balance AR": "New Balance",
                "Vans AR": "Vans", "Under Armour AR": "Under Armour", "Le Coq Sportif AR": "Le Coq Sportif",
                "Reebok AR": "Reebok", "Asics AR": "Asics", "Converse AR": "Converse",
                "Montagne": "Montagne", "Nike (Mercado Libre)": "Nike", "Billabong (Mercado Libre)": "Billabong",
                "O'Neill (Mercado Libre)": "O'Neill", "Element (Mercado Libre)": "Element", "Zara AR": "Zara", "Kevingston (Mercado Libre)": "Kevingston", "Rusty (Mercado Libre)": "Rusty", "Saucony AR": "Saucony",
                "NBA Store AR": "NBA", "Rip Curl AR": "Rip Curl", "Quiksilver AR": "Quiksilver", "Rusty AR": "Rusty"}


def limpiar_productos(productos):
    """Un producto = una cosa concreta. Si la misma tienda aparece 2 veces con links distintos,
    son productos distintos (ej. buzo y short 'Messi'): se separan con el nombre de su link."""
    out = []
    for p in productos:
        ofertas = [o for o in p["ofertas"] if o.get("url", "").startswith("http") and
                   not re.search(r"whatsapp|facebook|twitter|instagram", o["url"])]
        if not ofertas:
            continue
        por_tienda = {}
        for o in ofertas:
            por_tienda.setdefault(o["tienda"], []).append(o)
        tok_nombre = set(norm(p["nombre"]).split())
        principal, sueltas = [], []
        for t, lst in por_tienda.items():
            lst.sort(key=lambda o: -len(tok_nombre & set(norm(o["url"]).split())))
            principal.append(lst[0])
            sueltas += lst[1:]
        grupos = [(p["nombre"], principal)] + [("", [o]) for o in sueltas]
        for i, (nombre, ofs) in enumerate(grupos):
            ofs.sort(key=lambda o: o["precio"])
            q = dict(p)
            q["ofertas"] = ofs
            if not nombre or nombre_generico(nombre, p["marca"]):
                desde_url = nombre_desde_url(ofs[0]["url"])
                if desde_url:
                    nombre = desde_url
                elif nombre and not RE_NOMBRE_BASURA.search(nombre):
                    extra = nombre_desde_url(ofs[0]["url"], minimo=1)
                    nombre = f"{nombre} {extra}".strip() if extra and norm(extra) not in norm(nombre) else nombre
                elif not nombre_generico(nombre_desde_url(ofs[0]["url"], minimo=2) or "x", "") and nombre_desde_url(ofs[0]["url"], minimo=2):
                    nombre = nombre_desde_url(ofs[0]["url"], minimo=2)
                else:
                    marca_txt = p["marca"] if p["marca"] != "Otras" else TIENDA_MARCA.get(ofs[0]["tienda"], "")
                    cat = detectar(CATEGORIAS, norm(ofs[0]["url"]), p["categoria"])
                    gen = detectar(GENEROS, norm(ofs[0]["url"]), p["genero"])
                    nombre = " ".join(x for x in (cat if cat != "Otros" else "Producto", marca_txt, gen) if x)
            q["nombre"] = nombre
            n = norm(nombre)
            if i > 0:   # producto separado: recalcular datos propios
                cod_i = ofs[0].get("cod") or ""
                q["id"] = (p["id"] + "-" + (re.sub(r"[^a-z0-9]+", "", cod_i) if cod_i and not cod_i.startswith("dash:") else str(i)))[:90]
                q["categoria"] = detectar(CATEGORIAS, n, p["categoria"])
                q["historial"] = {ofs[0]["tienda"]: [[ofs[0].get("actualizado", "")[:10], ofs[0]["precio"]]]}
                q["stats"] = {**p["stats"], "min60": ofs[0]["precio"], "max60": ofs[0]["precio"], "prom60": ofs[0]["precio"]}
            else:
                q["historial"] = {t: v for t, v in p["historial"].items() if t in {o["tienda"] for o in ofs}}
            if q["marca"] == "Otras":
                q["marca"] = TIENDA_MARCA.get(ofs[0]["tienda"], "Otras")
            if q["marca"] == "Otras":
                m = detectar_marca(nombre + " " + ofs[0]["url"].replace("-", " "))
                if m != "Otras":
                    q["marca"] = m
            if any(norm(q["marca"]).strip() == norm(m).strip() for m in MARCAS_EXCLUIDAS):
                continue
            # todas las fotos del producto: primero las de la oferta más barata, después las de las otras tiendas
            fotos, claves = [], set()
            def clave_foto(u):   # solo duplicados exactos: misma foto con otro "?v=" o tamaño
                base = u.split("?")[0].split("#")[0]
                m = re.search(r"/arquivos/ids/(\d+)", base)
                if m:   # VTEX: mismo archivo subido con otro id/tamaño → mismo nombre de archivo
                    return "vtex:" + base.rsplit("/", 1)[-1].lower()
                return base.lower()
            # Galería = solo la variante principal: fotos de la oferta más barata; si no trae, las de la siguiente
            # (mismo artículo y color por construcción). Se descartan fotos con otro código de artículo en el nombre.
            cod = codigo_oferta(ofs[0]["url"], ofs[0].get("_imgs"))
            for o in ofs:
                for y in (o.get("_imgs") or []):
                    x = arreglar_imagen(y, o["url"])
                    if x and clave_foto(x) not in claves and not foto_de_otra_variante(x, cod):
                        claves.add(clave_foto(x))
                        fotos.append(x)
                if fotos:
                    break
            q["imagenes"] = fotos[:24]
            q["imagen"] = fotos[0] if fotos else ""
            out.append(q)
    out.sort(key=lambda p: (-len(p["ofertas"]), -p["ofertas"][0]["off"]))
    return out


def leer_comercial():
    """tiendas_comercial.csv (separado por ; o ,) → {tienda: {campo: valor}}. Filas vacías se ignoran."""
    import csv, os
    if not os.path.exists(ARCHIVO_COMERCIAL):
        return {}
    with open(ARCHIVO_COMERCIAL, encoding="utf-8-sig") as f:
        muestra = f.read(2048); f.seek(0)
        sep = ";" if muestra.count(";") >= muestra.count(",") else ","
        out = {}
        for fila in csv.DictReader(f, delimiter=sep):
            t = (fila.get("tienda") or "").strip()
            if not t:
                continue
            d = {k: (fila.get(k) or "").strip() for k in CAMPOS_COMERCIALES if k != "tienda" and (fila.get(k) or "").strip()}
            if "is_sponsored" in d:
                d["is_sponsored"] = d["is_sponsored"].lower() in ("1", "si", "sí", "true", "x", "yes")
            d.pop("notas", None)
            out[t] = d
        return out


def patrocinio_vigente(c, hoy_iso):
    return bool(c.get("is_sponsored")) and (not c.get("sponsor_desde") or c["sponsor_desde"] <= hoy_iso) \
        and (not c.get("sponsor_vence") or hoy_iso <= c["sponsor_vence"])


def stats_serie(puntos_por_tienda, hoy):
    desde = (hoy - timedelta(days=DIAS_VENTANA)).strftime("%Y-%m-%d")
    vals = [p for serie in puntos_por_tienda.values() for f, p in serie if f >= desde]
    if not vals:
        return None
    return {"min60": min(vals), "max60": max(vals), "prom60": round(sum(vals) / len(vals), -2)}


from variantes import separar_variantes, codigo_oferta, foto_de_otra_variante, clave_articulo


def main():
    hoy = datetime.now(timezone(timedelta(hours=-3))).replace(tzinfo=None)
    estado = _leer(ARCHIVO_ESTADO, {})
    hist = _leer(ARCHIVO_HISTORIAL, {"productos": {}}).get("productos", {})
    patrocinados = {norm(x) for x in _leer(ARCHIVO_PATROCINADOS, [])}

    # Red de seguridad: nunca mezclar fotos de otros artículos en una galería (imagenes_propias.py)
    from imagenes_propias import limpiar_lote
    r_img = limpiar_lote(list(estado.values()))
    if r_img["fotos_quitadas"]:
        print(f"fotos ajenas quitadas: {r_img['fotos_quitadas']} en {r_img['productos_corregidos']} productos")

    grupos = {}
    for clave_estado, it in estado.items():
        if float(it.get("OFF") or 0) < MIN_OFF:
            continue
        if motivo_baja(it.get("Origen"), it.get("Producto"), it.get("URL_Compra")):
            continue                  # dado de baja / fuera de rubro (exclusiones.py)
        nombre = it["Producto"]
        n = norm(nombre)
        if any(re.search(r"\b" + norm(w), n) for w in PALABRAS_EXCLUIDAS) or \
           any(re.search(r"\b" + norm(m) + r"\b", n) for m in MARCAS_EXCLUIDAS):
            continue
        marca = detectar_marca(nombre)
        if marca == "Otras":   # las tiendas oficiales no siempre repiten la marca en el nombre
            marca = {"Nike AR": "Nike", "Puma AR": "Puma", "Adidas AR": "Adidas"}.get(it["Origen"], marca)
        genero = detectar(GENEROS, n, "Hombre" if "hombre" in n else "Unisex")
        g = grupos.setdefault(clave_modelo(nombre, marca, genero), {
            "nombre": nombre, "marca": marca, "genero": genero,
            "categoria": detectar(CATEGORIAS, n, "Zapatillas" if RE_MODELO_ZAPATILLA.search(nombre) else "Otros"),
            "imagen": "", "ofertas": [], "historial": {}})
        # galería del detalle + la foto de la tarjeta como respaldo (si la galería trajo solo el logo
        # de la marca, la foto de la tarjeta sigue sirviendo)
        imgs = [x for x in (it.get("imagenes") or []) + [it.get("Imagen", "")] if x and not RE_IMG_MALA.search(x)]
        g["imagen"] = g["imagen"] or (imgs[0] if imgs else "")
        precio = int(round(float(it["Costo_Oferta"])))
        g["ofertas"].append({
            "tienda": it["Origen"], "precio": precio, "lista": int(round(float(it.get("Lista") or 0))),
            "off": int(round(float(it.get("OFF") or 0))), "url": it.get("URL_Compra", ""),
            # código del fabricante con color (variantes.clave_articulo): mismo cod = mismo artículo y color
            "cod": clave_articulo(it["Origen"], it.get("URL_Compra", "")),
            "talles": it.get("talles_disponibles") or [], "talles_agotados": it.get("talles_agotados") or [], "actualizado": it.get("Ultima_Revision", ""),
            "_imgs": imgs, "_nombre": nombre})
        reg = hist.get(clave_estado)
        if reg:
            g["ofertas"][-1]["_hist"] = [[p[0][:10], int(round(p[1]))] for p in reg["puntos"]]
            g["ofertas"][-1]["_listas"] = [p[2] for p in reg["puntos"] if p[2]]

    # Separar variantes: dentro de cada grupo por nombre, solo quedan juntas las ofertas del mismo tipo,
    # mismo código de artículo / color y precio de lista parecido (variantes.py). Las demás pasan a ser fichas propias.
    separados = {}
    n_partidos = 0
    for k, g in grupos.items():
        partes = separar_variantes(g["ofertas"])
        n_partidos += len(partes) > 1
        for i, ofs in enumerate(partes):
            h = {o["tienda"]: o["_hist"] for o in ofs if o.get("_hist")}
            listas = [x for o in ofs for x in o.get("_listas", [])]
            q = {**g, "ofertas": ofs, "historial": h, "_listas": listas}
            if i > 0:   # otra variante: nombre e imagen propios
                q["nombre"] = ofs[0]["_nombre"]
                q["categoria"] = detectar(CATEGORIAS, norm(q["nombre"]), g["categoria"])
            q["imagen"] = next((x for o in ofs for x in o["_imgs"]), "")
            # id estable: una variante separada con código usa su código (no -v2/-v3, que cambian entre corridas)
            cods = {o.get("cod") for o in ofs}
            clave = k
            if i > 0:
                clave = f"{k}|{cods.pop()}" if len(cods) == 1 and "" not in cods and None not in cods else f"{k}|v{i + 1}"
                while clave in separados:
                    clave += "x"
            separados[clave] = q
    grupos = separados
    print(f"variantes: {n_partidos} grupos con variantes distintas separados")

    # Unir fichas de la misma marca con el mismo código aunque cada tienda use otro nombre
    # ("Puma CA Match" en Cero 26 = "Puma Cai Match" en IN Store, código 40077921). Nunca dos ofertas de la misma tienda.
    por_cod, n_unidos = {}, 0
    for k in list(grupos):
        g = grupos[k]
        cods = {o.get("cod") for o in g["ofertas"]}
        if len(cods) != 1 or "" in cods or None in cods or g["marca"] == "Otras":
            continue
        clave_cod = (norm(g["marca"]).strip(), cods.pop())
        if clave_cod not in por_cod:
            por_cod[clave_cod] = k
            continue
        dest = grupos[por_cod[clave_cod]]
        if {o["tienda"] for o in dest["ofertas"]} & {o["tienda"] for o in g["ofertas"]}:
            continue
        dest["ofertas"] += g["ofertas"]
        dest["historial"] = {**dest["historial"], **g["historial"]}
        dest["_listas"] = dest.get("_listas", []) + g.get("_listas", [])
        del grupos[k]
        n_unidos += 1
    print(f"fichas unidas por código de artículo: {n_unidos}")

    productos = []
    for k, g in grupos.items():
        g["ofertas"].sort(key=lambda o: o["precio"])
        mejor = g["ofertas"][0]
        listas = g.pop("_listas", [])
        st = stats_serie(g["historial"], hoy) or {"min60": mejor["precio"], "max60": mejor["precio"], "prom60": mejor["precio"]}
        dias = max((len(s) for s in g["historial"].values()), default=0)
        if dias < 7:
            senal = "sin_datos"
        elif listas and mejor["lista"] > min(listas) * 1.10:
            senal = "suba_artificial"      # el precio de lista subió antes del "descuento"
        elif st["max60"] - st["min60"] < 1:
            senal = "estable"              # nunca cambió en la ventana
        elif mejor["precio"] <= st["min60"]:
            senal = "minimo"
        elif mejor["precio"] <= st["prom60"]:
            senal = "precio_justo"
        else:
            senal = "caro"
        productos.append({
            "id": re.sub(r"[^a-z0-9]+", "-", norm(k))[:80].strip("-"),
            **{c: g[c] for c in ("nombre", "marca", "genero", "categoria", "imagen")},
            "imagenes": [],
            "ofertas": g["ofertas"], "historial": g["historial"],
            "stats": {**st, "senal": senal, "dias": dias},
            "patrocinado": norm(g["nombre"]) in patrocinados})

    productos = limpiar_productos(productos)
    for p in productos:            # las fotos por oferta ya se juntaron en p['imagenes']
        for o in p['ofertas']:
            for k in ('_imgs', '_nombre', '_hist', '_listas'):
                o.pop(k, None)
    try:   # programas de afiliados por tienda (definidos en el scraper)
        from scraper_ofertas import AFILIADOS_TIENDAS
    except Exception:
        AFILIADOS_TIENDAS = {}
    tiendas = sorted({o["tienda"] for p in productos for o in p["ofertas"]})
    comercial = leer_comercial()
    hoy_iso = hoy.strftime("%Y-%m-%d")
    meta = {}
    for t in tiendas:
        base = AFILIADOS_TIENDAS.get(t) or (AFILIADOS_TIENDAS.get("*(Mercado Libre)") if "(Mercado Libre)" in t else None)
        c = comercial.get(t, {})
        meta[t] = {**(base or {}), **c} if (base or c) else None
    # Tiendas patrocinadas: se destacan sus N productos con más descuento (la web los muestra con la etiqueta "Patrocinado")
    for t, c in comercial.items():
        if patrocinio_vigente(c, hoy_iso):
            cupos = int(c.get("sponsor_cupos") or PATROCINADOS_POR_TIENDA)
            suyos = sorted([p for p in productos if p["ofertas"][0]["tienda"] == t], key=lambda p: -p["ofertas"][0]["off"])
            for p in suyos[:cupos]:
                p["patrocinado"] = True
    _guardar(ARCHIVO_SALIDA, {"actualizado": hoy.strftime("%Y-%m-%d %H:%M"), "tiendas": meta, "productos": productos})
    multi = sum(1 for p in productos if len(p["ofertas"]) > 1)
    print(f"comparador.json: {len(productos)} productos ({multi} en 2 o más tiendas)")


if __name__ == "__main__":
    main()
