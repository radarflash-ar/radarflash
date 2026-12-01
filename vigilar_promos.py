"""
vigilar_promos.py — Detecta automáticamente las promos bancarias de cada tienda y avisa cuando cambian.

Qué hace en cada corrida:
  1. Lee las páginas de promociones de cada tienda (promos_url en tiendas.json) y las
     páginas de beneficios de los bancos y billeteras (FUENTES_BANCOS, abajo).
  2. Extrae de cada bloque de texto: entidad, tipo (reintegro, descuento o cuotas), %,
     tope, días de la semana, vigencia y tienda.
  3. Lo compara con la corrida anterior → promos NUEVAS y promos que TERMINARON.
  4. Por seguridad, las nuevas quedan PENDIENTES de tu aprobación (promos_pendientes.json
     + promos_cambios.md). Si configurás Telegram, te llega el resumen al celular.
  5. Al aprobarlas pasan a promos_bancarias.json. Subí ese archivo a tu web: el backend de
     alertas lo lee cada hora y avisa solo a los compradores que siguen productos de esa
     tienda y tienen ese banco.

Uso:
  python vigilar_promos.py                  # detectar y dejar pendientes
  python vigilar_promos.py --aprobar todo   # aprobar todas las pendientes
  python vigilar_promos.py --aprobar ID1,ID2
  python vigilar_promos.py --auto           # aprueba solo las de confianza ALTA (sin revisión)
  python vigilar_promos.py --quitar-ejemplos

Programalo cada 6–12 h (las promos no cambian cada hora). Para que te avise por Telegram:
variables de entorno TELEGRAM_TOKEN y TELEGRAM_CHAT_DUENO (tu chat personal, no el canal).

La lectura automática de texto puede equivocarse: revisá siempre topes y condiciones
antes de aprobar. Publicar una promo mal leída es publicidad engañosa.
"""
import asyncio
import hashlib
import json
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

ARCHIVO_TIENDAS = "tiendas.json"
ARCHIVO_PROMOS = "promos_bancarias.json"
ARCHIVO_SNAPSHOT = "promos_detectadas.json"
ARCHIVO_PENDIENTES = "promos_pendientes.json"
ARCHIVO_REPORTE = "promos_cambios.md"
CORRIDAS_PARA_DAR_DE_BAJA = 2      # una promo aprobada que no aparece 2 veces seguidas se da por terminada

# Páginas de beneficios de bancos y billeteras. VERIFICÁ cada URL en tu navegador:
# los bancos cambian sus sitios seguido. Las que no carguen se saltean.
FUENTES_BANCOS = [
    {"entidad": "Galicia", "url": "https://www.galicia.ar/personas/beneficios"},
    {"entidad": "BBVA", "url": "https://www.bbva.com.ar/beneficios"},
    {"entidad": "Santander", "url": "https://www.santander.com.ar/personas/beneficios"},
    {"entidad": "Macro", "url": "https://www.macro.com.ar/beneficios"},
    {"entidad": "Banco Nación", "url": "https://www.bna.com.ar/Personas/Beneficios"},
    {"entidad": "ICBC", "url": "https://www.icbc.com.ar/personas/beneficios"},
    {"entidad": "MODO", "url": "https://www.modo.com.ar/promos"},
    {"entidad": "Naranja X", "url": "https://www.naranjax.com/promociones"},
    {"entidad": "Mercado Pago", "url": "https://www.mercadopago.com.ar/promociones"},
    {"entidad": "Cuenta DNI", "url": "https://www.bancoprovincia.com.ar/cuentadni/beneficios"},
]
# Páginas de promociones de las tiendas que no están en tiendas.json (promos_url)
PROMOS_TIENDAS_EXTRA = {
    "Moov": "https://www.moov.com.ar/metodos-de-pago.html",
}

BANCOS = [
    ("Galicia", r"galicia"), ("BBVA", r"bbva|franc[eé]s"), ("Santander", r"santander"), ("Macro", r"\bmacro\b"),
    ("Banco Nación", r"naci[oó]n|\bbna\b"), ("Banco Provincia", r"provincia|cuenta dni"), ("Banco Ciudad", r"banco ciudad|\bciudad\b"),
    ("ICBC", r"icbc"), ("Patagonia", r"patagonia"), ("Supervielle", r"supervielle"), ("Credicoop", r"credicoop"),
    ("Hipotecario", r"hipotecario"), ("Comafi", r"comafi"), ("Banco Santa Fe", r"santa fe"), ("Banco Entre Ríos", r"entre r[ií]os"),
    ("Bancor", r"bancor|banco de c[oó]rdoba"), ("Naranja X", r"naranja"), ("Mercado Pago", r"mercado ?pago"),
    ("MODO", r"\bmodo\b"), ("Ualá", r"ual[aá]"), ("Personal Pay", r"personal pay"), ("Brubank", r"brubank"),
    ("American Express", r"american express|\bamex\b"), ("Banco del Sol", r"banco del sol"),
]
DIAS = {"domingo": 0, "lunes": 1, "martes": 2, "miercoles": 3, "jueves": 4, "viernes": 5, "sabado": 6}


def norm(s):
    s = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def leer(path, defecto):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def guardar(path, data):
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def pesos(txt):
    return int(re.sub(r"\D", "", txt) or 0)


def fecha_txt(txt):
    m = re.search(r"(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?", txt)
    if not m:
        return ""
    d, mth, y = int(m.group(1)), int(m.group(2)), m.group(3)
    y = int(y) + (2000 if y and len(y) == 2 else 0) if y else date.today().year
    try:
        return date(y, mth, d).isoformat()
    except ValueError:
        return ""


def extraer(bloque, entidad_fuente, tiendas_alias, tienda_fuente):
    """Convierte un bloque de texto en una promo, o None si no alcanza la información."""
    t = norm(bloque)
    pos = [(m.start(), n) for n, rx in BANCOS for m in [re.search(rx, t)] if m]
    entidades = [n for _, n in sorted(pos)]          # la que aparece primero en el bloque
    entidad = entidad_fuente or (entidades[0] if entidades else "")
    pct = re.search(r"(\d{1,2})\s?%\s*(?:de\s*)?(reintegro|descuento|ahorro|off)?", t)
    cuotas = re.search(r"(\d{1,2})\s*cuotas\s*sin\s*inter", t)
    if not entidad or not (pct or cuotas):
        return None
    tienda = tienda_fuente or next((n for n, al in tiendas_alias if re.search(al, t)), "")
    if not tienda:
        return None
    if re.search(r"todos los dias|todos los d[ií]as", t):
        dias = []
    elif "fin de semana" in t or "fines de semana" in t:
        dias = [6, 0]
    else:
        dias = sorted({v for k, v in DIAS.items() if re.search(r"\b" + k, t)})
    tope = re.search(r"tope[^$\d]{0,40}\$\s?([\d.]+)", t)
    sin_tope = "sin tope" in t
    hasta = ""
    m = re.search(r"(?:hasta el|hasta|al|vigencia[^0-9]{0,20})\s*(\d{1,2}/\d{1,2}(?:/\d{2,4})?)", t)
    if m:
        hasta = fecha_txt(m.group(1))
    # "tope de reintegro" no convierte un descuento en reintegro: se mira qué dice junto al %
    if pct and pct.group(2):
        tipo = "reintegro" if pct.group(2) == "reintegro" else "descuento"
    elif pct:
        tipo = "reintegro" if re.search(r"reintegro (?:de|del)?\s*\d|\d+\s?%[^.]{0,15}reintegro", t) else "descuento"
    else:
        tipo = "cuotas"
    promo = {"entidad": entidad, "tipo": tipo, "tiendas": [tienda], "dias": dias,
             "condiciones": re.sub(r"\s+", " ", bloque).strip()[:280], "hasta": hasta,
             "origen": "auto", "ejemplo": False}
    if pct:
        promo["porcentaje"] = int(pct.group(1))
        if tope and not sin_tope:
            promo["tope"] = pesos(tope.group(1))
    if cuotas:
        promo["cuotas"] = int(cuotas.group(1))
        if not pct:
            promo["tipo"] = "cuotas"
    # Confianza: alta si hay entidad clara, beneficio y día o vigencia
    promo["confianza"] = "alta" if (entidades or entidad_fuente) and (dias or hasta or "todos los dias" in t) else "media"
    clave = "|".join([entidad, tienda, promo["tipo"], str(promo.get("porcentaje", "")), str(promo.get("cuotas", "")),
                      ",".join(map(str, dias)), str(promo.get("tope", ""))])
    promo["id"] = "auto-" + hashlib.md5(clave.encode()).hexdigest()[:10]
    return promo


def _es_banco(n):
    return any(re.search(rx, n) for _, rx in BANCOS)


def _solo_dia(n):
    return len(n) < 30 and any(re.search(r"\b" + d, n) for d in DIAS) and not re.search(r"\d{1,2}\s?%", n)


def bloques(texto):
    """Corta el texto en un bloque por promo: empieza uno nuevo cuando aparece otra entidad
    y el bloque actual ya tiene un beneficio. Los renglones que son solo un día pasan al bloque nuevo."""
    lineas = [l.strip() for l in texto.splitlines() if l.strip()]
    segs, cur, tiene = [], [], False
    for l in lineas:
        n = norm(l)
        if _es_banco(n) and tiene:
            arrastre = []
            while cur and _solo_dia(norm(cur[-1])):
                arrastre.insert(0, cur.pop())
            segs.append(" ".join(cur))
            cur, tiene = arrastre, False
        cur.append(l)
        if re.search(r"\d{1,2}\s?%|cuotas sin inter", n):
            tiene = True
        if len(cur) > 10:                     # bloque demasiado largo: se corta
            if tiene:
                segs.append(" ".join(cur))
            cur, tiene = [], False
    if cur and tiene:
        segs.append(" ".join(cur))
    return [x for x in segs if re.search(r"\d{1,2}\s?%|cuotas sin inter", norm(x))]


async def leer_paginas(fuentes):
    from playwright.async_api import async_playwright
    textos = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=["--disable-blink-features=AutomationControlled"])
        ctx = await b.new_context(locale="es-AR", user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36")
        page = await ctx.new_page()
        for f in fuentes:
            try:
                await page.goto(f["url"], timeout=45000, wait_until="domcontentloaded")
                await page.wait_for_timeout(4000)
                for _ in range(4):
                    await page.mouse.wheel(0, 1600)
                    await page.wait_for_timeout(700)
                textos.append((f, await page.inner_text("body")))
                print(f"  ✓ {f['url']}")
            except Exception as e:
                print(f"  ✗ {f['url']} ({str(e)[:60]})")
        await b.close()
    return textos


def avisar_dueno(texto):
    token, chat = os.environ.get("TELEGRAM_TOKEN"), os.environ.get("TELEGRAM_CHAT_DUENO")
    if not token or not chat:
        return
    datos = urllib.parse.urlencode({"chat_id": chat, "text": texto[:3900]}).encode()
    try:
        urllib.request.urlopen(f"https://api.telegram.org/bot{token}/sendMessage", datos, timeout=20)
    except Exception as e:
        print("No se pudo avisar por Telegram:", e)


def describir(p):
    ben = (f"{p.get('porcentaje')}% {p['tipo']}" if p.get("porcentaje") else "") + \
          (f" + {p['cuotas']} cuotas sin interés" if p.get("cuotas") else "")
    dias = "todos los días" if not p.get("dias") else ", ".join(k for k, v in DIAS.items() if v in p["dias"])
    tope = (", tope $" + f"{p['tope']:,}".replace(",", ".")) if p.get("tope") else ""
    return f"{p['entidad']} en {', '.join(p['tiendas'])}: {ben.strip(' +')} ({dias}{tope})" + (f", hasta {p['hasta']}" if p.get("hasta") else "")


def detectar():
    tiendas = leer(ARCHIVO_TIENDAS, {}).get("tiendas", [])
    alias = []
    for t in tiendas:
        base = re.sub(r"\s*\(mercado libre\)|\s+ar$", "", norm(t["tienda"])).strip()
        if base:
            alias.append((t["tienda"], r"\b" + re.escape(base) + r"\b"))
        for extra in t.get("alias", []):     # otros nombres con que los bancos nombran a la tienda
            alias.append((t["tienda"], r"\b" + re.escape(norm(extra)) + r"\b"))
    # Una promo de Mercado Libre se guarda como "Mercado Libre" y la web la aplica a todas sus tiendas oficiales
    if any(t.get("tipo") == "mercadolibre" for t in tiendas):
        alias.append(("Mercado Libre", r"\bmercado ?libre\b"))
    fuentes = [{"url": t["promos_url"], "tienda": t["tienda"], "entidad": ""} for t in tiendas if t.get("promos_url")]
    fuentes += [{"url": u, "tienda": n, "entidad": ""} for n, u in PROMOS_TIENDAS_EXTRA.items()
                if not any(f["tienda"] == n for f in fuentes)]
    fuentes += [{"url": f["url"], "tienda": "", "entidad": f["entidad"]} for f in FUENTES_BANCOS]
    print(f"Leyendo {len(fuentes)} páginas de promociones…")
    encontradas = {}
    for f, texto in asyncio.run(leer_paginas(fuentes)):
        for bl in bloques(texto):
            pr = extraer(bl, f["entidad"], alias, f["tienda"])
            if pr and (not pr.get("hasta") or pr["hasta"] >= date.today().isoformat()):
                encontradas[pr["id"]] = pr
    return list(encontradas.values())


def main():
    args = sys.argv[1:]
    promos_doc = leer(ARCHIVO_PROMOS, {"promos": []})
    activas = promos_doc.get("promos", [])

    if "--quitar-ejemplos" in args:
        promos_doc["promos"] = [p for p in activas if not p.get("ejemplo")]
        guardar(ARCHIVO_PROMOS, promos_doc)
        print("Promos de ejemplo eliminadas.")
        return
    if "--aprobar" in args:
        pend = leer(ARCHIVO_PENDIENTES, [])
        cual = args[args.index("--aprobar") + 1] if len(args) > args.index("--aprobar") + 1 else "todo"
        elegidas = pend if cual == "todo" else [p for p in pend if p["id"] in cual.split(",")]
        ids = {p["id"] for p in activas}
        hoy = date.today().isoformat()
        for p in elegidas:
            if p["id"] not in ids:
                p = {k: v for k, v in p.items() if k != "confianza"}
                p.update({"desde": hoy, "verificado": hoy, "fuente": p.get("fuente", "")})
                activas.append(p)
        promos_doc["promos"] = activas
        guardar(ARCHIVO_PROMOS, promos_doc)
        guardar(ARCHIVO_PENDIENTES, [p for p in pend if p not in elegidas])
        print(f"{len(elegidas)} promos aprobadas → {ARCHIVO_PROMOS}. Subilo a tu web para que lleguen los avisos.")
        return

    nuevas_det = detectar()
    snap = leer(ARCHIVO_SNAPSHOT, {"ids": [], "faltas": {}})
    ids_ahora = {p["id"] for p in nuevas_det}
    ids_activas = {p["id"] for p in activas}
    nuevas = [p for p in nuevas_det if p["id"] not in ids_activas and p["id"] not in set(snap.get("ids_descartadas", []))]

    # Promos automáticas aprobadas que dejaron de aparecer → terminadas
    faltas, terminadas = snap.get("faltas", {}), []
    for p in activas:
        if p.get("origen") != "auto":
            continue
        if p["id"] in ids_ahora:
            faltas.pop(p["id"], None)
        else:
            faltas[p["id"]] = faltas.get(p["id"], 0) + 1
            if faltas[p["id"]] >= CORRIDAS_PARA_DAR_DE_BAJA:
                terminadas.append(p)
    if terminadas:
        ayer = (date.today() - timedelta(days=1)).isoformat()
        for p in terminadas:
            p["hasta"] = ayer
            faltas.pop(p["id"], None)
        guardar(ARCHIVO_PROMOS, promos_doc)

    if "--auto" in args:
        altas = [p for p in nuevas if p["confianza"] == "alta"]
        hoy = date.today().isoformat()
        for p in altas:
            p = {k: v for k, v in p.items() if k != "confianza"}
            p.update({"desde": hoy, "verificado": "auto " + hoy})
            activas.append(p)
        promos_doc["promos"] = activas
        guardar(ARCHIVO_PROMOS, promos_doc)
        nuevas = [p for p in nuevas if p["confianza"] != "alta"]
        print(f"{len(altas)} promos de confianza alta aplicadas automáticamente.")

    pend_prev = {p["id"]: p for p in leer(ARCHIVO_PENDIENTES, [])}
    for p in nuevas:
        pend_prev[p["id"]] = p
    guardar(ARCHIVO_PENDIENTES, list(pend_prev.values()))
    guardar(ARCHIVO_SNAPSHOT, {"fecha": datetime.now().isoformat(timespec="minutes"), "ids": sorted(ids_ahora),
                               "faltas": faltas, "ids_descartadas": snap.get("ids_descartadas", [])})

    lineas = [f"# Cambios de promos bancarias · {datetime.now():%d/%m/%Y %H:%M}", ""]
    if nuevas:
        lineas += ["## Nuevas (pendientes de aprobar)", ""] + [f"- `{p['id']}` [{p['confianza']}] {describir(p)}\n  > {p['condiciones']}" for p in nuevas] + [""]
    if terminadas:
        lineas += ["## Terminadas (ya no aparecen)", ""] + [f"- {describir(p)}" for p in terminadas] + [""]
    if not nuevas and not terminadas:
        lineas.append("Sin cambios desde la última revisión.")
    lineas += ["", "Aprobar: `python vigilar_promos.py --aprobar todo` (o `--aprobar ID1,ID2`)."]
    with open(ARCHIVO_REPORTE, "w", encoding="utf-8") as f:
        f.write("\n".join(lineas))
    print(f"{len(nuevas)} nuevas pendientes, {len(terminadas)} terminadas → {ARCHIVO_REPORTE}")
    if nuevas or terminadas:
        avisar_dueno(f"RadarFlash: {len(nuevas)} promos nuevas para revisar y {len(terminadas)} terminadas.\n\n" +
                     "\n".join("• " + describir(p) for p in nuevas[:15]))


if __name__ == "__main__":
    main()
