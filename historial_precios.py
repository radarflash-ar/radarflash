"""
historial_precios.py — Historial de precios y estadísticas de RadarFlash.

Lo usa scraper_ofertas.py en cada corrida (no hace falta ejecutarlo aparte):
  1. Guarda el precio de cada oferta en historial_precios.json (un punto por día,
     o más si el precio cambia en el mismo día).
  2. Registra los movimientos (bajas, subas, nuevas, agotadas) en movimientos.json.
  3. Le agrega a cada oferta: historial (para el gráfico), mínimo de 60 días y
     "semáforo" de descuento real.
  4. Genera estadisticas_web.json para la sección "Radar en números" de la web.

Para regenerar solo las estadísticas a partir de la última corrida:
  python historial_precios.py
"""
import json
import os
import re
from datetime import datetime, timedelta, timezone

from exclusiones import motivo_baja
HORA_AR = timezone(timedelta(hours=-3))

ARCHIVO_HISTORIAL = "historial_precios.json"
ARCHIVO_MOVIMIENTOS = "movimientos.json"
ARCHIVO_ESTADISTICAS = "estadisticas_web.json"

DIAS_A_GUARDAR = 120          # historial máximo por producto
DIAS_MINIMO = 60              # ventana para "precio más bajo en X días"
DIAS_PARA_SEMAFORO = 7        # con menos días de datos no se opina
SUBA_LISTA_SOSPECHOSA = 0.10  # +10% en el precio de lista en 30 días = descuento dudoso
MAX_MOVIMIENTOS = 300
MOSTRAR_TIENDAS_EN_ESTADISTICAS = False
FMT = "%Y-%m-%d %H:%M"           # mismo formato que "ahora" en el scraper   # False = ranking por marca (no revela la tienda)

MARCAS = ["New Balance", "Under Armour", "Jordan", "Nike", "Adidas", "Puma", "Asics", "Reebok",
          "Converse", "Vans", "Fila", "Topper", "Le Coq Sportif", "Salomon", "Mizuno", "Saucony",
          "Hoka", "On Running", "Umbro", "Kappa", "Head", "Diadora", "Skechers", "Columbia",
          "Billabong", "Quiksilver", "Roxy", "O'Neill", "Element", "Volcom", "Rip Curl", "Hurley", "DC Shoes",
          "Rusty", "Kevingston", "Saucony", "Zara", "Levi's", "Wrangler", "Tommy Hilfiger", "Champion", "Mitchell & Ness", "Crocs",
          "Lotto", "Kamp", "Olympikus", "Kickers", "Reef", "Marcel", "Addnice", "Penalty", "Joma", "Athix", "Wilson",
          "Babolat", "Everlast", "Gola", "John Foos", "Atlét", "Merrell", "The North Face", "Hi-Tec"]
ALIAS_MARCAS = {"levis": "Levi's", "levi s": "Levi's", "oneill": "O'Neill", "o neill": "O'Neill", "dc": "DC Shoes",
                "tommy": "Tommy Hilfiger", "ripcurl": "Rip Curl", "atlet": "Atlét", "north face": "The North Face",
                "hitec": "Hi-Tec", "johnfoos": "John Foos"}
_RE_MARCAS = [(m, re.compile(r"\b" + re.escape(m) + r"\b", re.I)) for m in sorted(MARCAS, key=len, reverse=True)]


def detectar_marca(nombre):
    for m, rx in _RE_MARCAS:
        if rx.search(nombre or ""):
            return m
    n = " " + re.sub(r"[^a-z0-9& ]+", " ", (nombre or "").lower()) + " "
    for alias, m in ALIAS_MARCAS.items():
        if " " + alias + " " in n:
            return m
    return "Otras"


def _leer(path, defecto):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def _guardar(path, data, indent=None):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=indent)
    os.replace(tmp, path)   # escritura atómica: la web nunca lee un archivo a medias


def _fecha(s):
    try:
        return datetime.fromisoformat(str(s)[:19])
    except ValueError:
        return datetime.now(HORA_AR).replace(tzinfo=None)


def _publico(costo, margen):
    return int(round(costo * margen, -2))


def actualizar_historial(hallazgos, estado_anterior, ahora, margen=1.15):
    """Actualiza historial, movimientos y estadísticas. Agrega campos a cada item de `hallazgos`."""
    t_ahora = _fecha(ahora)
    hoy = t_ahora.strftime("%Y-%m-%d")
    hist = _leer(ARCHIVO_HISTORIAL, {"productos": {}, "dias": {}})
    hist.setdefault("productos", {})
    hist.setdefault("dias", {})
    movs = _leer(ARCHIVO_MOVIMIENTOS, [])
    nuevos_movs = []
    limite = (t_ahora - timedelta(days=DIAS_A_GUARDAR)).strftime("%Y-%m-%d")

    # lo dado de baja o fuera de rubro se borra también del historial (exclusiones.py)
    for k in [k for k, r in hist["productos"].items() if motivo_baja(r.get("origen"), r.get("producto"), r.get("url"))]:
        del hist["productos"][k]
    movs = [m for m in movs if not motivo_baja(m.get("origen") or m.get("tienda"), m.get("producto"), m.get("url"))]

    claves_actuales = set()
    for it in hallazgos:
        clave = f"{it['Origen']}_{it['Producto']}"
        claves_actuales.add(clave)
        costo, lista = float(it["Costo_Oferta"]), float(it.get("Lista") or 0)
        reg = hist["productos"].setdefault(clave, {
            "producto": it["Producto"], "origen": it["Origen"], "marca": detectar_marca(it["Producto"]),
            "url": it.get("URL_Compra", ""), "puntos": []})
        reg["url"] = it.get("URL_Compra", "") or reg.get("url", "")
        pts = reg["puntos"]
        ultimo = pts[-1] if pts else None

        # Movimiento respecto del último precio conocido
        mov = None
        if ultimo is None:
            mov = "nueva"
        elif costo < ultimo[1] - 0.5:
            mov = "baja"
        elif costo > ultimo[1] + 0.5:
            mov = "suba"
        if mov:
            nuevos_movs.append({
                "fecha": ahora, "tipo": mov, "producto": it["Producto"], "marca": reg["marca"],
                "origen": it["Origen"], "off": it.get("OFF"),
                "antes": _publico(ultimo[1], margen) if ultimo else None,
                "ahora": _publico(costo, margen)})

        # Un punto por día; si el precio cambia en el día, se agrega otro
        if ultimo is None or ultimo[0][:10] != hoy or abs(ultimo[1] - costo) > 0.5 or abs(ultimo[2] - lista) > 0.5:
            pts.append([ahora, costo, lista])
        else:
            ultimo[0] = ahora   # mismo día y mismo precio: solo actualiza la hora
        reg["puntos"] = [p for p in pts if p[0][:10] >= limite]

        _anotar_item(it, reg["puntos"], t_ahora, margen)

    # Agotadas: estaban en la corrida anterior y ya no aparecen
    for clave, prev in (estado_anterior or {}).items():
        if clave not in claves_actuales:
            nuevos_movs.append({
                "fecha": ahora, "tipo": "agotada", "producto": prev.get("Producto", ""),
                "marca": detectar_marca(prev.get("Producto", "")), "origen": prev.get("Origen", ""),
                "off": prev.get("OFF"), "antes": _publico(float(prev.get("Costo_Oferta") or 0), margen), "ahora": None})

    # Productos sin datos recientes se borran del historial
    hist["productos"] = {k: v for k, v in hist["productos"].items() if v["puntos"] and v["puntos"][-1][0][:10] >= limite}

    # Resumen del día (la última corrida del día pisa a las anteriores)
    if hallazgos:
        offs = [float(i.get("OFF") or 0) for i in hallazgos]
        hist["dias"][hoy] = {"ofertas": len(hallazgos), "off_prom": round(sum(offs) / len(offs), 1)}
    hist["dias"] = {d: v for d, v in hist["dias"].items() if d >= limite}

    movs = (movs + nuevos_movs)[-MAX_MOVIMIENTOS:]
    _guardar(ARCHIVO_HISTORIAL, hist)
    _guardar(ARCHIVO_MOVIMIENTOS, movs, indent=1)
    generar_estadisticas(hallazgos, hist, movs, ahora, margen)
    return nuevos_movs


def _anotar_item(it, puntos, t_ahora, margen):
    """Agrega al item: historial público, mínimo de 60 días y semáforo."""
    desde = (t_ahora - timedelta(days=DIAS_MINIMO)).strftime("%Y-%m-%d")
    ventana = [p for p in puntos if p[0][:10] >= desde] or puntos[-1:]
    costo = puntos[-1][1]
    minimo = min(p[1] for p in ventana)
    dias = (t_ahora - _fecha(puntos[0][0])).days

    # Precio de lista 30 días atrás vs. ahora (detecta listas infladas)
    hace30 = (t_ahora - timedelta(days=30)).strftime("%Y-%m-%d")
    listas_viejas = [p[2] for p in puntos if p[0][:10] <= hace30 and p[2] > 0] or \
                    [p[2] for p in puntos[:1] if p[2] > 0]
    lista_actual = puntos[-1][2]
    lista_inflada = bool(listas_viejas) and lista_actual > listas_viejas[-1] * (1 + SUBA_LISTA_SOSPECHOSA)

    if dias < DIAS_PARA_SEMAFORO:
        semaforo = "sin_datos"
    elif lista_inflada:
        semaforo = "lista_inflada"
    elif costo <= minimo + 0.5 and max(p[1] for p in ventana) > costo + 0.5:
        semaforo = "minimo"       # bajó y hoy está en el piso de la ventana
    else:
        semaforo = "normal"

    it["historial"] = [[p[0][:10], _publico(p[1], margen)] for p in puntos]
    it["min_60d"] = _publico(minimo, margen)
    it["dias_historial"] = dias
    it["semaforo"] = semaforo


def generar_estadisticas(hallazgos, hist, movs, ahora, margen=1.15):
    t_ahora = _fecha(ahora)
    hace24 = (t_ahora - timedelta(hours=24)).strftime(FMT)
    n = len(hallazgos)
    offs = [float(i.get("OFF") or 0) for i in hallazgos]
    ahorros = [float(i.get("Lista") or 0) - _publico(float(i["Costo_Oferta"]), margen)
               for i in hallazgos if float(i.get("Lista") or 0) > 0]

    def agrupar(campo_fn):
        g = {}
        for i in hallazgos:
            k = campo_fn(i)
            g.setdefault(k, []).append(float(i.get("OFF") or 0))
        return sorted(({"nombre": k, "cantidad": len(v), "off_prom": round(sum(v) / len(v), 1)}
                       for k, v in g.items()), key=lambda x: -x["off_prom"])

    rangos = [("10–19%", 10, 20), ("20–29%", 20, 30), ("30–39%", 30, 40), ("40–49%", 40, 50), ("50–59%", 50, 60), ("60–69%", 60, 70), ("70% o más", 70, 101)]
    recientes = [m for m in movs if str(m.get("fecha", "")) >= hace24]
    publicos = []
    for m in reversed(movs[-40:]):
        if m["tipo"] == "nueva" and len(publicos) >= 12:
            continue
        c = {k: v for k, v in m.items() if k != "origen" or MOSTRAR_TIENDAS_EN_ESTADISTICAS}
        publicos.append(c)
        if len(publicos) >= 20:
            break

    hace7 = (t_ahora - timedelta(days=7)).strftime(FMT)
    bajadas = sorted((m for m in movs if m["tipo"] == "baja" and m["fecha"] >= hace7 and m.get("antes")),
                     key=lambda m: -(m["antes"] - m["ahora"]))[:10]

    est = {
        "actualizado": ahora,
        "kpis": {
            "activas": n,
            "off_prom": round(sum(offs) / n, 1) if n else 0,
            "max_off": max(offs) if offs else 0,
            "ahorro_prom": int(round(sum(ahorros) / len(ahorros), -2)) if ahorros else 0,
            "nuevas_24h": sum(1 for m in recientes if m["tipo"] == "nueva"),
            "bajas_24h": sum(1 for m in recientes if m["tipo"] == "baja"),
            "agotadas_24h": sum(1 for m in recientes if m["tipo"] == "agotada"),
            "en_minimo": sum(1 for i in hallazgos if i.get("semaforo") == "minimo"),
        },
        "por_marca": agrupar(lambda i: detectar_marca(i["Producto"])),
        "rangos": [{"rango": r, "cantidad": sum(1 for o in offs if a <= o < b)} for r, a, b in rangos],
        "serie": [{"fecha": d, **v} for d, v in sorted(hist.get("dias", {}).items())][-60:],
        "movimientos": publicos,
        "top_bajadas_semana": [{k: v for k, v in m.items() if k != "origen" or MOSTRAR_TIENDAS_EN_ESTADISTICAS}
                               for m in bajadas],
    }
    if MOSTRAR_TIENDAS_EN_ESTADISTICAS:
        est["por_tienda"] = agrupar(lambda i: i["Origen"])
    _guardar(ARCHIVO_ESTADISTICAS, est, indent=1)
    return est


if __name__ == "__main__":
    # Regenera estadisticas_web.json con la última corrida guardada en estado_stock.json
    from scraper_ofertas import ARCHIVO_ESTADO, MARGEN_GANANCIA
    estado = _leer(ARCHIVO_ESTADO, {})
    items = list(estado.values())
    hist = _leer(ARCHIVO_HISTORIAL, {"productos": {}, "dias": {}})
    for it in items:
        reg = hist["productos"].get(f"{it['Origen']}_{it['Producto']}")
        if reg and reg["puntos"]:
            _anotar_item(it, reg["puntos"], datetime.now(HORA_AR).replace(tzinfo=None), MARGEN_GANANCIA)
    generar_estadisticas(items, hist, _leer(ARCHIVO_MOVIMIENTOS, []), datetime.now(HORA_AR).replace(tzinfo=None).strftime(FMT), MARGEN_GANANCIA)
    print(f"Listo: {ARCHIVO_ESTADISTICAS} con {len(items)} ofertas.")
