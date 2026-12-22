# -*- coding: utf-8 -*-
"""
Revisa y limpia las galerías guardadas: saca de cada producto las fotos de OTROS artículos
(relacionados, banners, logos de medios de pago). Usa las mismas reglas que el buscador
(imagenes_propias.py) y después vuelve a armar comparador.json.

    python limpiar_imagenes.py            # muestra el reporte y guarda los archivos limpios
    python limpiar_imagenes.py --revisar  # solo el reporte, no toca nada
"""
import json
import sys
from collections import Counter

from imagenes_propias import limpiar_lote

ARCHIVOS = ["estado_stock.json", "ofertas_web.json"]


def main():
    solo_revisar = "--revisar" in sys.argv
    for archivo in ARCHIVOS:
        try:
            with open(archivo, encoding="utf-8") as f:
                datos = json.load(f)
        except FileNotFoundError:
            continue
        items = list(datos.values()) if isinstance(datos, dict) else datos
        antes = [len(x.get("imagenes") or []) for x in items]
        r = limpiar_lote(items)
        por_tienda = Counter(x.get("Origen") for x, n in zip(items, antes) if len(x.get("imagenes") or []) < n)
        print(f"{archivo}: {r['fotos_quitadas']} fotos ajenas en {r['productos_corregidos']} productos")
        for t, n in por_tienda.most_common():
            print(f"   {t}: {n} productos")
        if not solo_revisar:
            with open(archivo, "w", encoding="utf-8") as f:
                json.dump(datos, f, indent=2, ensure_ascii=False)
    if not solo_revisar:
        import armar_comparador
        armar_comparador.main()


if __name__ == "__main__":
    main()
