# 02 · Arquitectura de PC y base web

Estructura de la página en escritorio, la ficha de producto, las reglas de datos y la curaduría del catálogo, más un playbook para arrancar proyectos nuevos con esta misma base.

## Archivos

| Archivo | Qué explica | Cuándo leerlo |
|---|---|---|
| `01-estructura-escritorio.md` | Capas de la página, catálogo de 3 columnas (filtros 232 px · grilla · publicidad 300 px), lógica de las casillas, portada, mega menús, cabecera, ubicación de la publicidad, colores y `CONFIG` | Al diseñar o modificar la versión PC |
| `02-ficha-de-producto-pc.md` | Galería unificada entre tiendas, contenedor 1:1 de hasta 440 px que nunca se desborda, miniaturas con respaldo si una foto falla, bloque de precio, talles, tabla de precios por tienda, historial | Al trabajar la página de producto |
| `03-datos-y-normalizacion.md` | Recorrido de los datos (buscador → armado → web), `tiendas.json` y tipos de lector, estructura del producto, precios, agrupado entre tiendas, marcas, **reglas completas de imágenes** y talles | Al sumar tiendas o tocar el buscador |
| `04-clasificacion-y-curaduria.md` | Categoría principal única (Futbol › Running › Training › Moda) con fuente única de palabras clave, curaduría "urbano deportivo" de la portada y el algoritmo de la vidriera mezclada | Al tocar categorías, filtros o la portada |
| `06-rendimiento-y-datos.md` | Cuellos de botella encontrados (con mediciones), campos precalculados, cómo se filtra rápido, ficha rápida, simetría con consultas de contenedor y reglas de rendimiento para webs nuevas | Antes de cargar catálogos grandes o cuando algo tarda |
| `05-playbook-nuevas-webs.md` | Checklist desde cero: qué definir, estructura del repo, qué copiar y qué adaptar, variables a cambiar, orden de trabajo, consistencia PC/celular, chequeos antes de publicar y operación | Al arrancar un proyecto nuevo |

## Carpeta `snippets/`

| Archivo | Contenido |
|---|---|
| `ejemplo-producto.json` | Un producto real tal como lo lee la web (varias tiendas, fotos, talles, categoría principal) |
| `ejemplo-tiendas.json` | Tiendas reales de cada tipo de lector (web, urls_extra, vtex_api, vaypol, zara) |
| `layout-pc.css` | CSS real del catálogo de 3 columnas, filtros fijos con scroll propio, ficha con foto contenida y tarjetas simétricas |
| `galeria-ficha.js` | Cambio de foto sin redibujar, respaldo cuando una foto no carga, hover y deslizar |
| `curaduria-y-vidriera.js` | `esHomeSport()` (qué entra a la portada) y `ordenVidriera()` (mezcla zapatillas/prendas, sin botines arriba, variedad de marcas) |
| `categorias.py` | Categoría principal única, leyendo las palabras clave de `clasificacion.js` |
| `imagenes.py` | Normalización, filtro de logos/rellenos, duplicados y extracción de todas las fotos de una tarjeta |
| `lectores-api.py` | Lectores por API: VTEX, Vaypol (Next.js) y Zara, con el armado estándar de cada oferta |

## Cómo usarlo

1. Para un proyecto nuevo, empezá por `05-playbook-nuevas-webs.md` y seguí sus fases.
2. Usá `03` y `04` como reglamento de datos: definen qué se guarda, qué se descarta y cómo se clasifica.
3. Los snippets son código real del proyecto: copiá la estructura y reemplazá los helpers propios de RadarFlash (`S`, `DATA`, `esc`, `norm`, `ofertasVisibles`…) por los equivalentes de tu proyecto.
4. Para todo lo de celular, ver la carpeta hermana `01-optimizacion-celular/`.
