# Copia de referencia de categorias.py (raíz del repo). Lee web/assets/clasificacion.js relativo a su ubicación:
# para usarlo, ponelo en la raíz del proyecto junto a la carpeta web/.
"""Categoría principal única por producto: Futbol › Running › Training › Moda.

Usa las MISMAS palabras clave que la web (web/assets/clasificacion.js), así la
clasificación del JSON y la del navegador nunca se contradicen. Para sumar una
palabra clave, agregala en clasificacion.js (minúsculas y sin tildes).
"""
import re
import unicodedata
from pathlib import Path

CATEGORIAS_PRINCIPALES = ["Running", "Training", "Futbol", "Moda"]
OTROS_DEPORTES = "Otros deportes"   # básquet, tenis, pádel, outdoor, natación… que no son de las 4

_SRC = (Path(__file__).parent / "web" / "assets" / "clasificacion.js").read_text(encoding="utf-8")


def norm(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def _rx(patron):
    return re.compile(r"(?:^|[^a-z0-9])(?:" + patron + r")(?![a-z0-9])")


def _kw(nombre):
    m = re.search(r"\b" + nombre + r"\s*[:=]\s*rx\('((?:[^'\\]|\\.)*)'\)", _SRC)
    if not m:
        raise ValueError(f"No encontré la palabra clave {nombre} en clasificacion.js")
    return _rx(m.group(1).replace("\\\\", "\\").replace("\\'", "'"))


def _marcas(var):
    m = re.search(var + r"\s*=\s*\[(.*?)\];", _SRC, re.S)
    return {norm(x.replace("\\'", "'")) for x in re.findall(r"'((?:[^'\\]|\\.)*)'", m.group(1))} if m else set()


KW = {k: _kw(k) for k in ("botines", "futbol", "running", "training", "basquet", "tenis", "padel",
                          "outdoor", "natacion", "surf", "rugby", "hockey", "skate")}
KW_MODA = _kw("KW_MODA")
MARCAS_MODA = _marcas("MARCAS_MODA")
MARCAS_OUTDOOR = _marcas("MARCAS_OUTDOOR")
MARCAS_SKATE = _marcas("MARCAS_SKATE")

# Sinónimos que piden las tiendas además de las palabras de la web
EXTRA = {
    "Futbol": _rx(r"club atletico|club de futbol|seleccion|botin|botines|futbol 5|futbol 11|futsal"),
    "Running": _rx(r"maraton|marathon|runner"),
    "Training": _rx(r"aerobics?|hiit|cross ?training|funcional|functional|gym|fitness|d4t|primelift|performance|performa|"
                    r"aeroready|dri-?fit|climacool|climalite|heat\.?rdy|tech ?fit|deportiv[oa]s?"),
    "Moda": _rx(r"moda|lifestyle|urbano|urbana|urbanas|casual|zapatillas urbanas"),
}
_CAMISETA = _rx(r"camiseta|camisetas")
_OTROS_EXTRA = _rx(r"ciclismo|bicicleta|bike|boxeo|voley|volley|handball de playa|esqui|snowboard")


def categoria_principal(nombre="", marca="", categoria="", textos=()):
    """Devuelve 'Futbol', 'Running', 'Training', 'Moda' u 'Otros deportes'."""
    texto = " " + norm(" ".join([nombre or "", marca or "", categoria or ""] + [t or "" for t in textos])) + " "
    m = norm(marca).strip()
    marca_moda = m in MARCAS_MODA
    if (KW["botines"].search(texto) or KW["futbol"].search(texto) or EXTRA["Futbol"].search(texto)
            or (_CAMISETA.search(texto) and not marca_moda)):   # "camiseta" en marcas de moda es una remera
        return "Futbol"
    if KW["running"].search(texto) or EXTRA["Running"].search(texto) or m in ("on running", "hoka"):
        return "Running"
    if KW["training"].search(texto) or EXTRA["Training"].search(texto):
        return "Training"
    if KW_MODA.search(texto) or EXTRA["Moda"].search(texto) or marca_moda:
        return "Moda"
    if any(KW[k].search(texto) for k in ("basquet", "tenis", "padel", "outdoor", "natacion", "surf", "rugby", "hockey", "skate")) \
            or _OTROS_EXTRA.search(texto) \
            or m in MARCAS_OUTDOOR or m in MARCAS_SKATE:
        return OTROS_DEPORTES
    return "Moda"   # respaldo: uso diario / sin deporte claro


if __name__ == "__main__":
    for n, mk, c in [("Botines adidas X Crazyfast+", "Adidas", "Botines"), ("Zapatillas Nike Pegasus 41", "Nike", "Zapatillas"),
                     ("Remera Jordan Brooklyn Hombre", "Jordan", "Remeras"), ("Calza Canterbury", "Canterbury", "Calzas"),
                     ("Camiseta Alternativa Boca Juniors 25/26", "Adidas", "Camisetas"), ("CAMISETA BÁSICA", "Zara", "Remeras"),
                     ("Zapatillas Samba OG", "Adidas", "Zapatillas"), ("Zapatillas Nike LeBron XXI", "Nike", "Zapatillas"),
                     ("Buzo Atlet Frisado De Hombre", "Atlet", "Buzos"), ("Zapatillas Fútbol 5 Topper", "Topper", "Zapatillas")]:
        print(f"{categoria_principal(n, mk, c):15} ← {n}")
