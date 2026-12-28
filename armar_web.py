# -*- coding: utf-8 -*-
"""
Arma los datos del sitio nuevo de RadarFlash (carpeta web/) a partir de lo que ya genera
el robot de GitHub Actions:

  comparador.json        (armar_comparador.py)  ->  _site/ofertas_web.json
                                                 ->  _site/historial_precios.json
  tiendas_comercial.csv  (afiliados y cupones)   ->  enlaces de afiliado + cupones en promos_bancos.json
  web/promos_bancos.json (promos reales por banco y día, se edita a mano)

Uso:  python armar_web.py [carpeta_salida]      (por defecto: _site)
"""
from categorias import categoria_principal
from exclusiones import motivo_baja, menciona_baja
from talles_categoria import filtrar as filtrar_talles
import csv
import json
import os
import re
import shutil
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlparse, parse_qs

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, "_site")
WEB = os.path.join(AQUI, "web")

DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
# Nombres de tienda del robot -> id corto que usan las promos de web/promos_bancos.json
IDS = {"Moov": "moov", "Dash Deportes": "dash", "Puma AR": "puma", "Nike AR": "nike", "Adidas AR": "adidas",
       "Cero 26": "cero26", "Digital Sport": "digitalsport", "Dexter": "dexter", "Montagne": "montagne",
       "Vans AR": "vans", "Stock Center": "stockcenter", "Grid": "grid"}
NOMBRES = {"Puma AR": "Puma Argentina", "Nike AR": "Nike Argentina", "Adidas AR": "adidas Argentina",
           "Vans AR": "Vans Argentina", "Dash Deportes": "Dash"}
CALZADO = {"Zapatillas", "Botines", "Ojotas", "Sandalias", "Botas", "Pantuflas", "Zapatos"}
# Productos que llegan como "Otros": se ubican por palabras del título (primera coincidencia gana)
RECLASIFICAR = [
    ("Zapatillas", r"^deportivos? |\b(zapatillas?|zapatllas|zapaitllas|sneakers?|bambas?)\b"),
    ("Zapatos", r"\b(zapatos?|zuecos?|crocs|mocas(i|í)n(es)?|bailarinas?|guillerminas?|n(a|á)uticos?|loafers?|clogs?)\b"),
    ("Botas", r"\b(borcegos?|botas?|botinetas?)\b"),
    ("Ojotas", r"\b(ojotas?|chinelas?|sandalias?)\b"),
    ("Tops", r"\b(tops?|bra|corpi(n|ñ)o|bralette|crop top|tubetop)\b"),
    ("Mallas", r"\b(bikinis?|one piece|enteriza|malla|trikini|lycra uv|steamer|bombacha)\b"),
    ("Conjuntos", r"\b(conjuntos?|set|track ?suit|tracksuit|jogging con|enterito|catsuit|peto|pichi)\b"),
    ("Camperas", r"\b(camperas?|camper(o|ó)n|cazadoras?|chaquetas?|bombers?|parkas?|rompevientos?|sobrecamisa|piloto)\b"),
    ("Buzos", r"\b(buzos?|sudaderas?|hoodies?|jerseys?|sweaters?|sweter|canguros?|polar)\b"),
    ("Calzas", r"\b(calzas?|leggings?|leggins?|piernas t(e|é)rmicas)\b"),
    ("Pantalones", r"\b(pantal(o|ó)n(es)?|panrtal(o|ó)n|joggers?|jogging|babuchas?|faldas?|polleras?)\b"),
    ("Remeras", r"\b(remer(o|ó)n|remeras?|camisetas?|blusas?|stadium|match)\b"),
    ("Accesorios", r"\b(viseras?|vicera|piluso|bucket|beanie|gorros?|gorras?|lentes|anteojos|gafas|morral|bolsas?|tote|carteras?|clutch|monedero|"
                   r"cuello t(e|é)rmico|neck warmer|canilleras?|tobilleras?|musleras?|mochilas?|bolsos?|saco)\b"),
    # botines que la tienda publica sin decir "botín": terminan con el tipo de suela (442 V2 Team FG, Tekela … FG V5)
    ("Botines", r"\b(fg|ag|sg|mg|tf|fg/ag|mg/ag|tf/ic|turf|futsal)(\s*v\d+)?\s*$|\b(botin(es)?|botín)\b"),
]
RECLASIFICAR = [(c, re.compile(rx, re.I)) for c, rx in RECLASIFICAR]


def reclasificar(nombre):
    for cat, rx in RECLASIFICAR:
        if rx.search(nombre):
            return cat
    return "Otros"
ACCESORIOS = re.compile(r"\b(mochila|bolso|gorra|gorro|medias?|soquetes?|riñonera|botella|guantes|pelota|cinturon|cinturón|billetera|bandolera|vincha|munequera|muñequera|toalla)\b", re.I)
CALZADO_RX = re.compile(r"\b(ojotas?|sandalias?|botas?|botines?|zapatillas?|pantuflas?|chinelas?)\b", re.I)
MINUS = {"de", "del", "la", "las", "el", "los", "y", "con", "para", "en", "sin", "a"}
ESPECIALES = {"adidas": "adidas", "nb": "NB", "ii": "II", "iii": "III", "iv": "IV", "og": "OG", "fg": "FG", "ag": "AG",
              "tf": "TF", "ic": "IC", "mg": "MG", "gs": "GS", "ps": "PS", "td": "TD", "x": "x", "xl": "XL", "xxl": "XXL"}


def slug(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def nombre_lindo(n):
    if not n or n != n.upper():          # ya viene con mayúsculas y minúsculas: se respeta
        return n
    out = []
    for i, w in enumerate(n.lower().split()):
        if w in ESPECIALES:
            out.append(ESPECIALES[w])
        elif i and w in MINUS:
            out.append(w)
        elif re.match(r"^[a-z]{1,3}\d", w) or re.match(r"^\d", w):
            out.append(w.upper())
        else:
            out.append(w[:1].upper() + w[1:])
    return " ".join(out)


def clave_url(u):
    """Igual que claveUrl() de web/assets/app.js."""
    try:
        x = urlparse(u)
        k = f"{x.scheme}://{x.netloc}{x.path}"
        if x.hostname and x.hostname.endswith("puma.com"):
            c = parse_qs(x.query).get("color")
            if c:
                k += "?color=" + c[0]
        return k
    except Exception:
        return u


def leer_json(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defecto


def leer_comercial():
    ruta = os.path.join(AQUI, "tiendas_comercial.csv")
    filas = {}
    if not os.path.exists(ruta):
        return filas
    with open(ruta, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r.get("tienda"):
                filas[r["tienda"].strip()] = r
    return filas


def url_afiliado(url, com):
    tpl = (com or {}).get("tracking_template", "").strip()
    if tpl:
        return tpl.replace("{url}", quote(url, safe="")).replace("{url_raw}", url)
    params = (com or {}).get("tracking_params", "").strip()
    if params:
        return url + ("&" if "?" in url else "?") + params.lstrip("?&")
    return url


def hora_argentina(txt):
    """El robot de GitHub corre en UTC: pasamos la hora a Argentina (UTC-3) para el cartel 'Actualizado'."""
    try:
        d = datetime.strptime(txt[:16], "%Y-%m-%d %H:%M")
    except Exception:
        return txt
    # Desde dic-2026 el buscador guarda la hora ya en Argentina (UTC-3), corra en la PC o en GitHub.
    # Solo se convierte si se pide explícitamente (datos viejos guardados en UTC).
    if os.environ.get("RADAR_HORA_UTC"):
        d = d.replace(tzinfo=timezone.utc).astimezone(timezone(timedelta(hours=-3)))
    return d.strftime("%Y-%m-%d %H:%M")


def minificar_css(salida):
    """Achica assets/styles.css del sitio publicado (saca comentarios y espacios). El archivo fuente en web/ no se toca."""
    ruta = os.path.join(salida, "assets", "styles.css")
    if not os.path.exists(ruta):
        return
    css = open(ruta, encoding="utf-8").read()
    antes = len(css.encode())
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{};,>])\s*", r"\1", css)
    css = re.sub(r";}", "}", css)
    open(ruta, "w", encoding="utf-8").write(css.strip())
    print(f"styles.css: {antes // 1024} KB -> {len(css.encode()) // 1024} KB")


def main():
    comp = leer_json(os.path.join(AQUI, "comparador.json"), {"productos": [], "tiendas": {}})
    tiendas_cfg = leer_json(os.path.join(AQUI, "tiendas.json"), {}).get("tiendas", [])
    web_cfg = {t["tienda"]: t.get("url", "") for t in tiendas_cfg if isinstance(t, dict) and t.get("tienda")}
    comercial = leer_comercial()
    meta = comp.get("tiendas") or {}

    tiendas, productos, series = {}, [], {}

    def tienda_id(nom):
        tid = IDS.get(nom) or slug(nom.replace("(Mercado Libre)", "ml"))
        if tid not in tiendas:
            base = ((meta.get(nom) or {}).get("base_url") or (comercial.get(nom) or {}).get("base_url") or "")
            if not base and web_cfg.get(nom):
                u = urlparse(web_cfg[nom]); base = f"{u.scheme}://{u.netloc}"
            tiendas[tid] = {"nombre": NOMBRES.get(nom, nom), "web": base}
        return tid

    descartes = {}
    for p in comp.get("productos", []):
        ofs = []
        nombre = nombre_lindo(p.get("nombre", ""))
        motivo = motivo_baja("", nombre, "", p.get("marca"))
        if motivo:                                  # marca dada de baja / fuera de rubro / publicación rota
            descartes[motivo] = descartes.get(motivo, 0) + 1
            continue
        for o in p.get("ofertas", []):
            if not o.get("url") or not o.get("precio"):
                continue
            if menciona_baja(o.get("tienda", "")) or menciona_baja(urlparse(o.get("url", "")).netloc.replace(".", " ")):
                continue                            # tienda dada de baja: se quita solo esa tienda del producto
            nom = o.get("tienda", "")
            tid = tienda_id(nom)
            lista = o.get("lista") or None
            if lista and lista <= o["precio"]:
                lista = None
            ofs.append({
                "tienda": tid, "tienda_nombre": tiendas[tid]["nombre"], "producto_tienda": nombre,
                "precio": o["precio"], "precio_lista": lista,
                "off": int(o.get("off") or 0) if lista else 0, "precio_anterior": None,
                "talles_disponibles": o.get("talles") or [], "talles_agotados": o.get("talles_agotados") or [],
                # la tienda no informó talles: la publicación sigue visible y la web muestra
                # "Consultar talles en tienda" en vez de dejar el espacio en blanco
                "sin_talles_informados": not (o.get("talles") or o.get("talles_agotados")),
                "url": o["url"], "url_afiliado": url_afiliado(o["url"], comercial.get(nom)),
                "cod": o.get("cod") or "",        # código del fabricante con color (filtro "En 2+ tiendas")
                "patrocinado": (str((comercial.get(nom) or {}).get("is_sponsored", "")).lower() in ("si", "sí", "yes", "true", "1")),
            })
            # historial: un punto por día y tienda
            pts = []
            for f, pr in ((p.get("historial") or {}).get(nom) or []):
                try:
                    dia = DIAS[datetime.strptime(f[:10], "%Y-%m-%d").weekday()]
                except Exception:
                    continue
                pts.append({"fecha": f[:10], "dia": dia, "precio": pr, "precio_lista": lista})
            if pts:
                series[clave_url(o["url"])] = {"tienda": tid, "producto": nombre, "puntos": sorted(pts, key=lambda x: x["fecha"])}
        if not ofs:
            descartes["solo_en_tienda_baja"] = descartes.get("solo_en_tienda_baja", 0) + 1
            continue
        ofs.sort(key=lambda x: x["precio"])
        cat = p.get("categoria") or "Otros"
        if cat == "Otros":
            cat = reclasificar(nombre)
        if cat == "Otros" and (p.get("marca") or "Otras") == "Otras":
            # validación estricta: sin categoría reconocible y sin marca conocida no se puede confirmar el rubro
            descartes["rubro_sin_confirmar"] = descartes.get("rubro_sin_confirmar", 0) + 1
            continue
        if cat in CALZADO:
            rubro = "calzado"
        elif ACCESORIOS.search(nombre) or cat == "Accesorios":
            rubro, cat = "accesorios", ("Accesorios" if cat == "Otros" else cat)
        else:
            rubro = "indumentaria"
        # talles coherentes con el tipo de producto: una zapatilla nunca muestra S/M/L/XL (talles_categoria.py)
        for o in ofs:
            disp, agot = filtrar_talles(o["talles_disponibles"], rubro), filtrar_talles(o["talles_agotados"], rubro)
            if len(disp) + len(agot) < len(o["talles_disponibles"]) + len(o["talles_agotados"]):
                descartes["talles_de_otro_tipo"] = descartes.get("talles_de_otro_tipo", 0) + 1
            o["talles_disponibles"], o["talles_agotados"] = disp, agot
            o["sin_talles_informados"] = not (disp or agot)
        talles = []
        for o in ofs:
            for t in o["talles_disponibles"]:
                if t not in talles:
                    talles.append(t)
        # fotos alojadas en una tienda dada de baja no se usan (el producto sigue con las de las otras tiendas)
        fotos = [x for x in (p.get("imagenes") or []) if x and not menciona_baja(urlparse(x).netloc.replace(".", " "))]
        img = p.get("imagen") or ""
        if img and menciona_baja(urlparse(img).netloc.replace(".", " ")):
            img = fotos[0] if fotos else ""
        if not img:
            descartes["sin_foto_valida"] = descartes.get("sin_foto_valida", 0) + 1
            continue
        productos.append({
            "id": p.get("id") or slug(nombre), "nombre": nombre, "marca": p.get("marca") or "",
            "categoria": cat, "rubro": rubro, "genero": p.get("genero") or "",
            "categoria_principal": categoria_principal(nombre, p.get("marca") or "", cat,
                                                       [o.get("producto_tienda") or "" for o in ofs]),
            "imagen": img, "imagenes": fotos or [img],
            "precio_min": ofs[0]["precio"], "precio_max": ofs[-1]["precio"], "cant_tiendas": len(ofs),
            "talles": talles, "sin_talles_informados": all(o["sin_talles_informados"] for o in ofs),
            "ofertas": ofs, "patrocinado": bool(p.get("patrocinado")),
        })

    if descartes:
        print(f"Limpieza del catálogo (exclusiones.py): {descartes}")
    os.makedirs(SALIDA, exist_ok=True)
    gen = hora_argentina(comp.get("actualizado") or datetime.now(timezone(timedelta(hours=-3))).strftime("%Y-%m-%d %H:%M"))
    # Datos más livianos (rendimiento): galería con hasta 10 fotos, sin url_afiliado repetida y sin campos vacíos/falsos
    # (la web ya trata "ausente" igual que vacío/falso). JSON sin espacios.
    for p in productos:
        p["imagenes"] = p["imagenes"][:10]
        if not p.get("patrocinado"):
            p.pop("patrocinado", None)
        for o in p["ofertas"]:
            if o.get("url_afiliado") == o.get("url"):
                o.pop("url_afiliado", None)
            for k in [k for k, v in o.items() if v in (None, False, [], "")]:
                o.pop(k, None)
    datos = {"version": 2, "generado": gen, "moneda": "ARS",
             "aviso": "Precios relevados automáticamente de cada tienda. El precio final es el de la tienda al comprar.",
             "tiendas": tiendas, "productos": productos}
    with open(os.path.join(SALIDA, "ofertas_web.json"), "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    # featured.json: ~48 productos para pintar el inicio en milisegundos; el catálogo completo se carga atrás
    def puntaje_inicio(p):
        o = p["ofertas"][0]
        off = o.get("off") or 0
        top = p.get("marca") in ("Nike", "Adidas", "Jordan", "Asics", "Under Armour", "Puma", "New Balance", "Converse", "Vans", "Reebok")
        return (off >= 25) * 100 + min(off, 70) + (30 if top else 0) + min(len(p.get("talles") or []), 6) * 3 + (10 if len(p["imagenes"]) >= 3 else 0)
    cands = sorted([p for p in productos if p.get("imagen") and p["rubro"] in ("calzado", "indumentaria")], key=lambda p: -puntaje_inicio(p))
    destacados, por_tienda = [], {}
    for rub in ("calzado", "indumentaria") * 40:        # alterna zapatillas / ropa y máx. 6 por tienda (variedad, como la vidriera)
        for p in cands:
            t = p["ofertas"][0]["tienda"]
            if p["rubro"] == rub and p not in destacados and por_tienda.get(t, 0) < 6:
                destacados.append(p); por_tienda[t] = por_tienda.get(t, 0) + 1
                break
        if len(destacados) >= 48:
            break
    with open(os.path.join(SALIDA, "featured.json"), "w", encoding="utf-8") as f:
        json.dump({**datos, "parcial": True, "productos": destacados}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(SALIDA, "historial_precios.json"), "w", encoding="utf-8") as f:
        json.dump({"version": 1, "actualizado": gen[:10], "series": series}, f, ensure_ascii=False, separators=(",", ":"))
    minificar_css(SALIDA)

    # Promos reales (web/promos_bancos.json) + cupones cargados en tiendas_comercial.csv
    promos = leer_json(os.path.join(WEB, "promos_bancos.json"), {"entidades": [], "promos": []})
    cupones = [c for c in promos.get("cupones", []) if c.get("codigo")]
    for nom, r in comercial.items():
        cod = (r.get("coupon_code") or "").strip()
        if cod:
            cupones.append({"tienda": IDS.get(nom) or slug(nom), "codigo": cod, "descripcion": (r.get("coupon_texto") or "").strip(),
                            "vigencia_hasta": (r.get("coupon_vence") or "").strip(), "fuente": r.get("base_url", "")})
    promos["cupones"] = cupones
    with open(os.path.join(SALIDA, "promos_bancos.json"), "w", encoding="utf-8") as f:
        json.dump(promos, f, ensure_ascii=False, indent=1)

    print(f"armar_web: {len(productos)} productos, {len(tiendas)} tiendas, {len(series)} series de historial, {len(cupones)} cupones · {gen}")


if __name__ == "__main__":
    main()
