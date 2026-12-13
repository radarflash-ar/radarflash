# -*- coding: utf-8 -*-
"""
Reglas para NO mezclar variantes distintas (color, código de artículo o tipo de prenda) en una misma ficha.

Dos ofertas de distintas tiendas quedan juntas solo si son compatibles:
  - mismo tipo de prenda/calzado (remera ≠ campera ≠ buzo …), cuando las dos lo dicen;
  - mismo código de fabricante (ej. FN5214-200 / IF1877-095), cuando las dos lo muestran;
    mismo código base pero distinto color (-200 vs -010) = variantes distintas;
  - mismo color, cuando las dos lo dicen en el link;
  - precio de lista parecido (≤ 35 % de diferencia) — un mismo artículo tiene el mismo precio de lista
    en todas las tiendas; si no hay lista, el precio final no puede ser más del doble.
Además, la galería de cada ficha usa solo las fotos de su variante principal.
"""
import re
import unicodedata

def _norm(s):
    s = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn")

# Código de estilo Nike/Jordan/Adidas/… : 2 letras + 4 dígitos (+ 3 dígitos de color opcionales)
RE_COD = re.compile(r"(?<![a-z0-9])([a-z]{2}\d{4})[-_ ]?(\d{3})?(?![0-9a-z])")
COLORES = {
    "negro": "negro", "negra": "negro", "black": "negro", "blanco": "blanco", "blanca": "blanco", "white": "blanco",
    "gris": "gris", "grey": "gris", "gray": "gris", "azul": "azul", "navy": "azul", "marino": "azul", "celeste": "celeste",
    "rojo": "rojo", "roja": "rojo", "red": "rojo", "bordo": "bordo", "verde": "verde", "green": "verde", "oliva": "verde",
    "rosa": "rosa", "rosado": "rosa", "pink": "rosa", "fucsia": "rosa", "beige": "beige", "crudo": "beige", "arena": "beige",
    "marron": "marron", "brown": "marron", "camel": "marron", "amarillo": "amarillo", "yellow": "amarillo",
    "naranja": "naranja", "orange": "naranja", "violeta": "violeta", "lila": "violeta", "purple": "violeta",
    "camuflado": "camuflado", "camo": "camuflado",
}
TIPOS = [("zapatill", "calzado"), ("botin", "botin"), ("ojota", "ojota"), ("sandalia", "ojota"), ("chinela", "ojota"),
         ("remera", "remera"), ("camiseta", "remera"), ("musculosa", "musculosa"), ("top", "top"),
         ("buzo", "buzo"), ("hoodie", "buzo"), ("canguro", "buzo"), ("campera", "campera"), ("chaqueta", "campera"),
         ("parka", "campera"), ("chaleco", "chaleco"), ("rompeviento", "campera"), ("jersey", "jersey"),
         ("short", "short"), ("bermuda", "short"), ("pantalon", "pantalon"), ("jogger", "pantalon"), ("calza", "calza"),
         ("malla", "malla"), ("boardshort", "malla"), ("conjunto", "conjunto"), ("chomba", "chomba"), ("polo", "chomba"),
         ("camisa", "camisa"), ("vestido", "vestido"), ("pollera", "pollera"), ("medias", "medias"), ("mochila", "mochila"),
         ("gorra", "gorra"), ("gorro", "gorro"), ("bolso", "bolso")]


def slug_url(url):
    from urllib.parse import urlparse
    partes = [x for x in urlparse(url or "").path.split("/") if x and x not in ("p", "prod", "producto")]
    return _norm(partes[-1] if partes else "")


def codigos(texto):
    """{('if1877', '095'), ('fv7317', '010'), ('ki3576', None)} encontrados en el texto."""
    return {(m.group(1), m.group(2)) for m in RE_COD.finditer(_norm(texto))}


def codigo_oferta(url, imgs=()):
    """Código de artículo de una oferta: primero el del link; si no hay, el que repiten sus fotos."""
    c = codigos(slug_url(url))
    if not c:
        for u in imgs or []:
            c |= codigos(u.split("?")[0].rsplit("/", 1)[-1])
    return c


def colores(texto):
    return {COLORES[w] for w in re.split(r"[^a-z]+", _norm(texto)) if w in COLORES}


def tipo(texto):
    n = " " + re.sub(r"[^a-z0-9]+", " ", _norm(texto)) + " "
    for k, v in TIPOS:
        if re.search(r"\b" + k, n):
            return v
    return ""


def perfil(o):
    """Datos de variante de una oferta (dict con url, precio, lista, _nombre y _imgs)."""
    url, nombre = o.get("url", ""), o.get("_nombre", "")
    return {"cod": codigo_oferta(url, o.get("_imgs")), "col": colores(slug_url(url) + " " + nombre),
            "tipo": tipo(nombre) or tipo(slug_url(url)), "precio": o.get("precio") or 0, "lista": o.get("lista") or 0}


def compatibles(a, b):
    """¿Las ofertas a y b (perfiles) son el mismo artículo y la misma variante?"""
    if a["tipo"] and b["tipo"] and a["tipo"] != b["tipo"]:
        return False
    if a["cod"] and b["cod"]:
        bases_a, bases_b = {c[0] for c in a["cod"]}, {c[0] for c in b["cod"]}
        if not bases_a & bases_b:
            return False
        col_a = {c for c in a["cod"] if c[1]}; col_b = {c for c in b["cod"] if c[1]}
        if col_a and col_b and not col_a & col_b:
            return False
    if a["col"] and b["col"] and not a["col"] & b["col"]:
        return False
    la, lb = a["lista"], b["lista"]
    if la > 0 and lb > 0:
        if max(la, lb) / min(la, lb) > 1.35:
            return False
    elif min(a["precio"], b["precio"]) > 0 and max(a["precio"], b["precio"]) / min(a["precio"], b["precio"]) > 2.0:
        return False
    return True


def separar_variantes(ofertas):
    """Parte una lista de ofertas en grupos de la misma variante (cada oferta entra en el primer grupo
    compatible con TODOS sus miembros). Devuelve listas de ofertas, la más barata primero en cada una."""
    grupos = []
    for o in sorted(ofertas, key=lambda x: x.get("precio") or 0):
        p = perfil(o)
        for g in grupos:
            if all(compatibles(p, q) for _, q in g):
                g.append((o, p)); break
        else:
            grupos.append([(o, p)])
    return [[o for o, _ in g] for g in grupos]


def foto_de_otra_variante(url_foto, cod_principal):
    """True si el nombre de archivo de la foto trae un código de artículo distinto al de la variante."""
    if not cod_principal:
        return False
    c = codigos(url_foto.split("?")[0].rsplit("/", 1)[-1])
    if not c:
        return False
    bases = {x[0] for x in cod_principal}
    if not {x[0] for x in c} & bases:
        return True
    cp = {x for x in cod_principal if x[1]}; cf = {x for x in c if x[1]}
    return bool(cp and cf and not cp & cf)


def auditar(productos):
    """Cuenta fichas con variantes mezcladas (para el reporte). productos = comparador.json['productos']."""
    res = {"tipo_mixto": [], "codigo_distinto": [], "lista_dispar": [], "color_distinto": [], "fotos_mixtas": []}
    for p in productos:
        ofs = p.get("ofertas") or []
        perf = [perfil({**o, "_nombre": o.get("_nombre", "")}) for o in ofs]
        tipos = {x["tipo"] for x in perf if x["tipo"]}
        if len(tipos) > 1: res["tipo_mixto"].append(p["id"])
        bases = [{c[0] for c in x["cod"]} for x in perf if x["cod"]]
        if len(bases) > 1 and any(not (b & bases[0]) for b in bases[1:]): res["codigo_distinto"].append(p["id"])
        cols = [x["col"] for x in perf if x["col"]]
        if len(cols) > 1 and any(not (c & cols[0]) for c in cols[1:]): res["color_distinto"].append(p["id"])
        listas = [x["lista"] for x in perf if x["lista"] > 0]
        if len(listas) > 1 and max(listas) / min(listas) > 1.35: res["lista_dispar"].append(p["id"])
        cods_fotos = set()
        for u in p.get("imagenes") or []:
            cods_fotos |= {c[0] + (c[1] or "") for c in codigos(u.split("?")[0].rsplit("/", 1)[-1])}
        bases_f = {c[:6] for c in cods_fotos}
        if len(bases_f) > 1: res["fotos_mixtas"].append(p["id"])
    todos = set().union(*res.values()) if res else set()
    return res, todos


if __name__ == "__main__":   # auditoría: python variantes.py [comparador.json]
    import json, sys
    d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "comparador.json", encoding="utf-8"))
    res, todos = auditar(d["productos"])
    print(f"{len(d['productos'])} productos · {sum(len(p['ofertas']) > 1 for p in d['productos'])} en 2+ tiendas")
    for k, l in res.items():
        print(f"  {k}: {len(l)}" + (f"  (ej. {', '.join(l[:3])})" if l else ""))
    print(f"Fichas con variantes mezcladas: {len(todos)}")
