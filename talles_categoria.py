# -*- coding: utf-8 -*-
"""
Talles coherentes con el tipo de producto. Evita que una zapatilla muestre S/M/L/XL (o una remera
42.5) cuando el buscador tomó por error los talles de otro artículo de la misma página.

- Calzado (zapatillas, botines, ojotas): solo numeración (39, 40.5, EU 36, US 9, "M (39-40)"...).
  Los talles de ropa en letras (XS…3XL) se descartan.
- Indumentaria: se descartan los medios números de calzado (40.5, 42,5), que no existen en ropa.
Si no queda ningún talle válido, la publicación pasa a "Consultar talles en tienda": nunca se
inventan talles que la tienda no informó.
"""
import re

_LETRAS = re.compile(r"^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)(?:\s*/\s*(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL))?$", re.I)
_MEDIO_CALZADO = re.compile(r"^\d{2}[.,]5$")


def talle_valido(talle, rubro):
    t = str(talle or "").strip()
    if not t:
        return False
    if rubro == "calzado":
        return not _LETRAS.match(t)
    if rubro == "indumentaria":
        return not _MEDIO_CALZADO.match(t)
    return True


def unificar(t):
    """'39,5' y '39.5' son el mismo talle (cada tienda lo escribe distinto): queda '39.5'."""
    return re.sub(r"^(\d{1,2}),5$", r"\1.5", str(t or "").strip())


def filtrar(talles, rubro):
    out = []
    for t in talles or []:
        t = unificar(t)
        if talle_valido(t, rubro) and t not in out:
            out.append(t)
    return out
