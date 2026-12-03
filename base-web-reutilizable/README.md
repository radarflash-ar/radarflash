# Base web reutilizable · RadarFlash

Manual de referencia técnico armado a partir de todo lo que se construyó, decidió y corrigió en **RadarFlash** (comparador de ofertas de zapatillas, ropa deportiva y moda en Argentina: https://radarflash-ar.github.io/radarflash/).

Sirve para dos cosas:
1. **Mantener RadarFlash** sabiendo por qué cada cosa está como está.
2. **Arrancar webs nuevas** (otros rubros, otros comparadores o catálogos) reutilizando la misma base para celular y PC, sin repetir los errores que ya resolvimos.

---

## Contenido

```
base-web-reutilizable/
├── README.md                              ← este archivo
├── 01-optimizacion-celular/               ← todo lo de celular (360–430 px)
│   ├── README.md
│   ├── 01-estructura-mobile-first.md      ← breakpoints, cero desborde, zonas táctiles, z-index
│   ├── 02-header-y-scroll.md              ← header móvil, barra compacta al deslizar, Orden + FILTROS fija
│   ├── 03-menu-lateral-por-niveles.md     ← menú ☰ tipo Moov: niveles, volver, acordeones, contadores
│   ├── 04-filtros-drawer-y-orden.md       ← panel de filtros a pantalla completa, contador, Limpiar / Ver N
│   ├── 05-grilla-2-columnas-y-tarjetas.md ← tarjeta simétrica, textos largos/cortos, precio en 2 líneas
│   ├── 06-ficha-de-producto-celular.md    ← foto que no desborda, miniaturas, deslizar, precios por tienda
│   ├── 07-errores-tipicos-celular.md      ← 14 errores reales + rutina de prueba
│   ├── 08-rendimiento-celular.md          ← carga rápida y scroll suave (antes/después medido)
│   └── snippets/                          ← CSS, JS, HTML y scripts de auditoría reales
└── 02-arquitectura-pc-y-base-web/         ← PC, datos, clasificación, curaduría y playbook
    ├── README.md
    ├── 01-estructura-escritorio.md        ← capas, 3 columnas, filtros, portada, menús, publicidad
    ├── 02-ficha-de-producto-pc.md         ← galería unificada, proporción controlada, talles, tabla
    ├── 03-datos-y-normalizacion.md        ← pipeline, tiendas.json, producto, precios, imágenes
    ├── 04-clasificacion-y-curaduria.md    ← Running/Training/Futbol/Moda, portada, vidriera
    ├── 05-playbook-nuevas-webs.md         ← checklist para un proyecto nuevo
    ├── 06-rendimiento-y-datos.md          ← cuellos de botella, índices precalculados, render rápido
    └── snippets/                          ← ejemplos de datos, CSS, JS y Python reales
```

---

## Por dónde empezar

| Si querés… | Leé |
|---|---|
| Arrancar una web nueva desde cero | `02-…/05-playbook-nuevas-webs.md` → `01-…/01-estructura-mobile-first.md` → `01-…/07-errores-tipicos-celular.md` |
| Arreglar algo que se ve mal en celular | `01-…/07-errores-tipicos-celular.md` (buscá el síntoma) |
| Sumar una tienda o fuente de datos | `02-…/03-datos-y-normalizacion.md` |
| Cambiar categorías o qué sale en la portada | `02-…/04-clasificacion-y-curaduria.md` |
| Que la web cargue y responda más rápido | `01-…/08-rendimiento-celular.md` + `02-…/06-rendimiento-y-datos.md` |
| Rediseñar la ficha de producto | `02-…/02-ficha-de-producto-pc.md` + `01-…/06-ficha-de-producto-celular.md` |

---

## Principios que atraviesan todo el proyecto

1. **Datos reales siempre.** Nunca precios, promos bancarias ni descuentos de ejemplo presentados como reales.
2. **Datos personales y secretos fuera del repositorio público** (alertas por email/WhatsApp en un servicio aparte; tokens en variables de entorno).
3. **Una sola fuente de verdad:** las palabras clave viven en `clasificacion.js` y Python las lee de ahí; los filtros de PC y celular son los mismos elementos reubicados; los contadores salen de la misma función que filtra.
4. **Celular y PC se prueban juntos** en cada cambio (360, 390, 1024 y 1366 px como mínimo).
5. **La publicidad superior del inicio es intocable.**
6. **Cada cambio de CSS se agrega al final con un comentario de versión** (`/* v34 · qué y por qué */`) y se sube el número de versión del archivo en `index.html` (`styles.css?v=34`).

---

## Sobre los snippets

Los fragmentos de `snippets/` son **copias del código real** del proyecto en este momento (diciembre 2026). Funcionan dentro de RadarFlash porque usan sus funciones auxiliares (`S`, `DATA`, `esc`, `norm`, `irListado`, `filtrar`…). En otro proyecto, usalos como plantilla: mantené la estructura y la lógica, y reemplazá esas funciones por las tuyas. El código completo y vigente está siempre en `web/assets/` y en los `.py` de la raíz del repositorio.
