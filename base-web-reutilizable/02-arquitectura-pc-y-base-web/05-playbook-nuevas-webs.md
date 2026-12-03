# 05 · Playbook: arrancar una web nueva con esta base

Checklist paso a paso para crear otro sitio (por ejemplo, un comparador de electrodomésticos, una tienda de herramientas o un catálogo de otro rubro) reutilizando RadarFlash.

---

## Fase 0 · Definir antes de tocar código (1 hora que ahorra días)

- [ ] **Qué se compara o vende** y qué datos tiene cada ítem (nombre, marca, precio, precio de lista, fotos, variantes tipo talle/color/capacidad, tiendas).
- [ ] **Categorías principales** (las equivalentes a Running/Training/Futbol/Moda) y su **orden de prioridad** cuando un ítem encaja en varias. Escribilo en una tabla como la de `04-clasificacion-y-curaduria.md`.
- [ ] **Qué va en la portada** y qué no (el equivalente a "urbano deportivo" y a "marcas clásicas fuera").
- [ ] **Monetización:** afiliados, espacios de publicidad (cuáles son intocables), patrocinados.
- [ ] **Identidad:** 2 colores (fondo oscuro + acento), 2 tipografías.
- [ ] **Datos personales:** qué se guarda (email/WhatsApp para alertas), dónde (servicio propio, nunca el repositorio público), aviso de privacidad.

---

## Fase 1 · Estructura del repositorio

```
mi-proyecto/
├── web/                       ← sitio estático (lo que se publica)
│   ├── index.html             ← 3 vistas: inicio, catálogo, ficha (#p=ID)
│   └── assets/
│       ├── app.js             ← lógica (estado S, filtros, render, menú, drawer…)
│       ├── clasificacion.js   ← palabras clave y etiquetas (FUENTE ÚNICA)
│       └── styles.css         ← base PC + bloques @media de celular al final
├── tiendas.json               ← fuentes de datos y cómo leerlas
├── scraper_ofertas.py         ← busca (Playwright / APIs)
├── armar_comparador.py        ← agrupa el mismo ítem entre tiendas
├── armar_web.py               ← genera el JSON que lee la web
├── categorias.py              ← categoría principal (lee clasificacion.js)
├── .github/workflows/         ← decidir → buscar → armar → publicar
└── base-web-reutilizable/     ← esta guía
```

**Qué copiar tal cual:** la estructura de `index.html` (3 vistas, header, menú, toolbar, filtros, grilla, ficha, drawer, menú lateral, barra compacta), `styles.css` completo, el flujo de GitHub Actions, `categorias.py`, las funciones de imágenes (`normalizar_img`, `deduplicar_imagenes`, `clave_img`), el lector genérico y el de VTEX.

**Qué adaptar:** textos, colores, `CONFIG`, `SM_TIPOS`, `HOME_MARCAS`, `HOME_EXCLUIR`, `HOME_TIENDAS`, `MARCAS`, `TIENDA_MARCA`, las palabras clave de `clasificacion.js`, `tiendas.json`.

---

## Fase 2 · Variables a cambiar (en orden)

| Dónde | Variable | Qué poner |
|---|---|---|
| `styles.css` | `--carbon`, `--volt`, `--border`, `--display` | Tus colores y tipografía de títulos |
| `index.html` | `<title>`, meta descripción, logo SVG, textos de la franja | Tu marca |
| `app.js` | `CONFIG.DATA_URL`, `STORAGE_KEY` (¡uno distinto por proyecto!), `HERO_SLIDES`, `BP_MOVIL` | Normalmente solo `STORAGE_KEY` |
| `app.js` | `CONFIG.ADS`, `GA4_ID`, `ALERTAS_URL` | Cuando tengas cuenta de anuncios / Analytics / servicio de alertas |
| `app.js` | `HOME_MARCAS`, `HOME_EXCLUIR`, `HOME_TIENDAS`, `HOME_TIENDAS_DEST`, `RX_FUERA_RUBRO` | Curaduría de tu portada |
| `app.js` | `SM_TIPOS`, `SM_RUBROS`, `MENUS` | Subclasificaciones del menú |
| `app.js` | `MARCAS_TOP`, `IND_VIDRIERA`, `puntajeVidriera()` | Qué es "llamativo" en tu rubro |
| `clasificacion.js` | `KW`, `KW_MODA`, `TIPO`, `MARCAS_*`, `CAT_PRINCIPALES` | Tus categorías y palabras clave |
| `scraper_ofertas.py` | `DESCUENTO_MINIMO`, `MAX_IMAGENES`, `MAX_DETALLES_POR_CORRIDA` | Umbrales de tu rubro |
| `historial_precios.py` | `MARCAS`, `ALIAS_MARCAS` | Marcas de tu rubro |

---

## Fase 3 · Datos primero, diseño después

1. Cargá 3–5 fuentes en `tiendas.json`.
2. Para cada fuente, antes de escribir selectores, abrí la página en el navegador y probá en la consola:
   - `fetch('/api/catalog_system/pub/products/search?O=OrderByBestDiscountDESC&_from=0&_to=2')` → ¿es VTEX?
   - `window.__NEXT_DATA__` → ¿es Next.js con JSON interno?
   - `window.Shopify` / `window.LS` → ¿Shopify / Tiendanube?
3. Corré el buscador en modo diagnóstico y revisá: ¿cuántas ofertas trajo cada fuente?, ¿cuántas tienen 2+ fotos?, ¿cuántas tienen talles? (el buscador lo imprime al final: "LISTO: N ofertas · X con galería · Y con talles").
4. Revisá a mano 10 productos al azar: precio, % OFF, foto principal (¿es el producto o un logo?), link.
5. Recién ahí, armá la web.

---

## Fase 4 · Armar la web (PC y celular juntos)

Para **cada** componente, hacelo en este orden:
1. Versión PC.
2. Bloque `@media (max-width: 600px)` al final del CSS con su versión de celular.
3. Si hay textos largos: `.t-larga` / `.t-corta`.
4. Probá en 1366, 1024, 390 y 360 px **antes** de pasar al siguiente componente.

Orden sugerido de componentes: header → grilla y tarjeta → catálogo con filtros → drawer de celular → ficha → menú (mega menú PC + menú lateral) → portada con curaduría → barra compacta al deslizar → publicidad.

---

## Fase 5 · Consistencia PC ↔ celular

- **Una sola fuente de verdad para filtros:** los mismos elementos se reubican (drawer), no se duplican.
- **Mismos contadores en todos lados:** el número del menú, de la casilla y del listado salen de la misma función de filtrado.
- **Mismos textos con dos largos**, nunca textos distintos que digan cosas distintas.
- **Misma clasificación** en Python y JavaScript (`categorias.py` lee `clasificacion.js`).
- **Versionado de archivos** (`styles.css?v=34`, `app.js?v=35`): subí el número en cada cambio para que los navegadores no usen la versión vieja guardada.
- **Comentarios con versión** en cada bloque CSS nuevo (`/* v35 · qué y por qué */`).

---

## Fase 6 · Antes de publicar (cada vez)

- [ ] Rutina de prueba de celular (carpeta 01, guía 07): 360/375/390/430 px, sin desborde, tarjetas alineadas, nada cortado, lo fijo queda fijo.
- [ ] PC en 1366 px: nada cambió de lo que no debía.
- [ ] Consola del navegador sin errores.
- [ ] Rendimiento: catálogo con lote inicial chico, < 10.000 elementos en el primer dibujo, acciones < 200 ms con CPU 4× más lenta (ver `06-rendimiento-y-datos.md`).
- [ ] Datos: ningún precio o promo de ejemplo presentado como real.
- [ ] Ningún dato personal ni secreto (tokens, claves) en el repositorio.
- [ ] La publicidad intocable sigue en su lugar.

---

## Fase 7 · Operación

- **Búsqueda periódica** (cada hora): en un servidor de GitHub o en una PC propia con runner (sirve para tiendas que bloquean servidores extranjeros). Si es una PC: tiene que estar prendida y sin reposo durante la búsqueda; si se duerme, la búsqueda se corta y no se publica nada (la web sigue con los datos anteriores).
- **Límite de tiempo** del paso de búsqueda: dale margen (en RadarFlash, 80 min) y vigilá que la búsqueda no crezca sin control al sumar páginas.
- **Tiendas en 0:** revisarlas de a dos; el título de la página registrado en el log dice si es bloqueo o cambio de diseño. Si la tienda realmente no tiene ofertas (pasó con Asics y Converse), dejarla configurada o desactivarla con una nota explicando por qué.
