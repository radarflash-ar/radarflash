"""Qué NO entra al catálogo de RadarFlash (única lista de exclusiones del proyecto).

La usan el buscador (scraper_ofertas.py), el comparador (armar_comparador.py),
el historial (historial_precios.py) y el generador de la web (armar_web.py).

1. Tiendas y marcas dadas de baja: se sacan de los datos aunque las venda otra tienda.
2. Artículos fuera de rubro: el catálogo es solo calzado, indumentaria y accesorios
   personales / deportivos (mochilas, bolsos, gorras, medias, lentes, canilleras...).
   Muebles, hogar, camping pesado, bicicletas y sus repuestos, equipamiento de gimnasio,
   electrónica y similares quedan afuera.
3. Publicaciones rotas: títulos que en realidad son textos de botones de la tienda.
"""
import re
import unicodedata

# Para dar de baja otra tienda o marca, agregala acá (en minúscula, sin acentos).
TIENDAS_BAJA = ("vaypol",)
MARCAS_BAJA = ("lacoste",)


def norm(t):
    t = unicodedata.normalize("NFD", str(t or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", t.lower()).strip()


_BAJA_RX = re.compile(r"\b(" + "|".join(map(re.escape, TIENDAS_BAJA + MARCAS_BAJA)) + r")\b")

FUERA_DE_RUBRO_RX = re.compile(r"\b(" + "|".join([
    # muebles, hogar y bazar
    r"mesas?", r"sillas?", r"sillon(es)?", r"banquetas?", r"desayunador", r"muebles?", r"estanter[ia]+", r"repisas?",
    r"decoracion", r"bazar", r"vajilla", r"vasos?", r"tazas?", r"jarras?", r"ollas?", r"sartenes?", r"parrillas?",
    r"colchon(es)?", r"almohadas?", r"sabanas?", r"cortinas?", r"lamparas?", r"alfombras?",
    # camping pesado
    r"carpas?", r"shelter", r"bolsa de dormir", r"sobre de dormir", r"conservadoras?", r"coolers?", r"heladeras?", r"anafes?",
    # gimnasio y equipamiento (no se usa puesto)
    r"colchonetas?", r"mat (de )?(yoga|pilates)", r"yoga mat", r"piso (de )?goma", r"pisos? encastrables?", r"goma eva",
    r"rolos?", r"rodillos?", r"foam roller", r"bandas? elasticas?", r"banda para dominadas", r"tiraband",
    r"mancuernas?", r"pesas?", r"kettlebells?", r"discos? olimpicos?", r"barras? olimpicas?", r"bancos? de (pesas|gimnasio)",
    r"arcos? de (futbol|hockey)", r"paletas?( de padel)?", r"raquetas?", r"palos? de hockey",
    # bicicletas, rodados y repuestos
    r"bicicletas?", r"rodado \d+", r"timbres?", r"grips? (bicicleta|van halen)", r"manubrio", r"pedales?",
    r"pastillas? de (cambio|freno)", r"adaptador(es)?", r"cascos?", r"inflador(es)?", r"cinta (de manubrio|ciclismo|reflectiva)",
    r"luz (led|bicicleta|knog)", r"luces led", r"mini led", r"soportes? (para )?(celular|bicicleta|bajo)",
    # tablas y rodados de deslizamiento
    r"tablas? (de )?(snowboard|surf|skate|sup)", r"snowboard", r"patinetas?", r"monopatin(es)?", r"longboard",
    # electrónica, herramientas y varios
    r"auriculares?", r"parlantes?", r"smartwatch", r"porta ?celular(es)?", r"linternas?", r"herramientas?",
    r"repuestos?", r"ventiladores?", r"termos?", r"protector bucal", r"mascarillas?", r"mascara de (bloque|entrenamiento)",
    r"pin", r"jibbitz",
]) + r")\b")

# Si el título dice claramente qué prenda o calzado es, nunca se descarta por rubro
# (evita falsos positivos como "Remera Pin-Up" o "Buzo Vans Mesa")
PRENDA_RX = re.compile(r"\b(remeras?|buzos?|camperas?|camperon|camisetas?|chombas?|camisas?|pantalon(es)?|joggers?|shorts?|bermudas?|"
                       r"calzas?|leggings?|musculosas?|tops?|vestidos?|polleras?|faldas?|sweaters?|sudaderas?|cazadoras?|chaquetas?|"
                       r"zapatillas?|botines|ojotas|sandalias?|botas|borcegos?|zapatos?|mochilas?|bolsos?|gorras?|gorros?|medias)\b")

# Títulos que son textos de la tienda, no nombres de producto
BASURA_RX = re.compile(r"^(anadir a (la )?lista de deseos|agregar a favoritos|seleccionar color:?|vista rapida|exclusivo ecommerce|"
                       r"agregar al carrito|comprar|ver mas|sin titulo)$")


def motivo_baja(origen="", nombre="", url="", marca=""):
    """Devuelve el motivo por el que el producto NO va al catálogo, o '' si entra."""
    o, n, m = norm(origen), norm(nombre), norm(marca)
    host = re.sub(r"^https?://", "", str(url or "").lower()).split("/")[0].replace(".", " ")
    if _BAJA_RX.search(o) or _BAJA_RX.search(host):
        return "tienda_baja"            # tienda dada de baja o tienda oficial de una marca dada de baja
    if m in MARCAS_BAJA or _BAJA_RX.search(n):
        return "marca_baja"
    if not n or BASURA_RX.match(n):
        return "publicacion_rota"
    if FUERA_DE_RUBRO_RX.search(n) and not PRENDA_RX.search(n):
        return "fuera_de_rubro"
    return ""


def menciona_baja(texto):
    """True si un texto cualquiera (clave, URL, nombre de tienda) menciona una tienda o marca dada de baja."""
    return bool(_BAJA_RX.search(norm(texto)))


def limpiar_archivos(carpeta="."):
    """Saca de los archivos de datos ya guardados todo lo dado de baja o fuera de rubro.
    Uso: python exclusiones.py   (el buscador y el armado ya lo filtran solos en cada corrida)."""
    import json
    import os
    res = {}

    def leer(n):
        p = os.path.join(carpeta, n)
        return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None

    def guardar(n, d, indent=2):
        with open(os.path.join(carpeta, n), "w", encoding="utf-8") as f:
            json.dump(d, f, indent=indent, ensure_ascii=False)

    est = leer("estado_stock.json")
    if est is not None:
        nuevo = {k: v for k, v in est.items() if not motivo_baja(v.get("Origen"), v.get("Producto"), v.get("URL_Compra"))}
        res["estado_stock.json"] = len(est) - len(nuevo)
        guardar("estado_stock.json", nuevo)
    ow = leer("ofertas_web.json")
    if isinstance(ow, list):
        nuevo = [v for v in ow if not motivo_baja(v.get("Origen"), v.get("Producto"), v.get("URL_Compra") or "")]
        res["ofertas_web.json"] = len(ow) - len(nuevo)
        guardar("ofertas_web.json", nuevo)
    hist = leer("historial_precios.json")
    if hist is not None:
        prods = hist.get("productos", {})
        nuevo = {k: v for k, v in prods.items() if not motivo_baja(v.get("origen"), v.get("producto"), v.get("url"))}
        res["historial_precios.json"] = len(prods) - len(nuevo)
        hist["productos"] = nuevo
        guardar("historial_precios.json", hist, None)
    movs = leer("movimientos.json")
    if isinstance(movs, list):
        nuevo = [m for m in movs if not (motivo_baja(m.get("origen"), m.get("producto")) or menciona_baja(m.get("marca")))]
        res["movimientos.json"] = len(movs) - len(nuevo)
        guardar("movimientos.json", nuevo, 1)
    stats = leer("estadisticas_web.json")
    if stats is not None:
        antes = len(json.dumps(stats))
        stats["por_marca"] = [x for x in stats.get("por_marca", []) if not menciona_baja(x.get("nombre") or x.get("marca"))]
        for clave in ("movimientos", "top_bajadas_semana"):
            if isinstance(stats.get(clave), list):
                stats[clave] = [m for m in stats[clave] if not menciona_baja(json.dumps(m, ensure_ascii=False))]
        res["estadisticas_web.json"] = "ok" if len(json.dumps(stats)) <= antes else "?"
        guardar("estadisticas_web.json", stats, 1)
    comp = leer("comparador.json")
    if comp is not None:
        antes = len(comp.get("productos", []))
        prods = []
        for pr in comp.get("productos", []):
            if motivo_baja("", pr.get("nombre"), "", pr.get("marca")):
                continue
            pr["ofertas"] = [o for o in pr.get("ofertas", []) if not motivo_baja(o.get("tienda"), pr.get("nombre"), o.get("url"))]
            if pr["ofertas"]:
                pr["historial"] = {t: v for t, v in (pr.get("historial") or {}).items() if not menciona_baja(t)}
                pr["imagenes"] = [u for u in pr.get("imagenes") or [] if not motivo_baja("", "x", u)]
                prods.append(pr)
        comp["productos"] = prods
        comp["tiendas"] = {k: v for k, v in (comp.get("tiendas") or {}).items() if not menciona_baja(k)}
        res["comparador.json"] = antes - len(prods)
        guardar("comparador.json", comp, None)
    return res


if __name__ == "__main__":
    print(limpiar_archivos())
