# 01 · Optimización para celular

Todo lo que se diseñó, modificó y corrigió en RadarFlash para que la web funcione bien en celulares de **360 a 430 px**, explicado paso a paso y con el código real.

## Archivos

| Archivo | Qué explica | Cuándo leerlo |
|---|---|---|
| `01-estructura-mobile-first.md` | Puntos de corte, cómo evitar el desborde horizontal (`overflow-x: clip`), contenedores, zonas táctiles, escala de `z-index` | Al arrancar cualquier web nueva |
| `02-header-y-scroll.md` | Header móvil (☰ · logo · íconos · buscador), barra compacta fija al deslizar sin saltos, barra Orden + FILTROS pegada | Al armar la cabecera |
| `03-menu-lateral-por-niveles.md` | Menú de 3 rayas tipo Moov: nivel principal, subpaneles con "‹ Volver", acordeones, contadores, cierre automático, filtro exacto | Al armar la navegación |
| `04-filtros-drawer-y-orden.md` | Botón FILTROS con contador, panel a pantalla completa con Limpiar / Ver N resultados, mover controles entre PC y celular | Al armar un catálogo con filtros |
| `05-grilla-2-columnas-y-tarjetas.md` | Tarjeta simétrica (alturas fijas + `margin-top: auto`), textos largos/cortos, precio en 2 líneas, acciones | Al diseñar tarjetas de producto |
| `06-ficha-de-producto-celular.md` | Foto principal que nunca se desborda, miniaturas y deslizar, "Precios por tienda" como tarjetas | Al armar la página de producto |
| `07-errores-tipicos-celular.md` | 14 errores reales (síntoma → causa → solución → prevención) y la rutina de prueba antes de publicar | Antes de publicar y cuando algo "se rompe" |
| `08-rendimiento-celular.md` | Mediciones antes/después, render progresivo por lotes, imágenes con prioridad solo arriba, barras fijas y menú sin repintados, debounce, favoritos sin redibujar, checklist de velocidad | Cuando la web se siente lenta o antes de cargar listas largas |

## Carpeta `snippets/`

| Archivo | Contenido |
|---|---|
| `mobile.css` | Los bloques CSS de celular del proyecto (v30–v34), listos para pegar al final de una hoja de estilos |
| `menu-lateral-niveles.js` | Menú por niveles: tipos, contadores, subpaneles, pila de navegación, apertura/cierre |
| `drawer-filtros.js` | Contador de filtros, panel a pantalla completa, pie Limpiar / Ver N resultados, mover Banco/Día |
| `render-progresivo.js` | Lotes del catálogo con `IntersectionObserver` + botón "Ver más", columnas medidas una vez, prioridad de fotos y favoritos sin redibujar |
| `barra-compacta-scroll.js` | Barra compacta al deslizar (sin saltos), Orden/FILTROS del inicio, deslizar fotos en la ficha |
| `tarjeta-producto.html` | Marcado real de una tarjeta, comentado bloque por bloque |
| `auditoria-desborde.js` | Script para pegar en la consola: detecta desborde horizontal y botones chicos |
| `auditoria-tarjetas.js` | Script para la consola: mide simetría por fila, textos cortados y altura de la barra Orden/FILTROS |

## Cómo usarlo en un proyecto nuevo

1. Leé `01` y `07` primero: son las reglas que evitan el 80 % de los problemas.
2. Copiá `snippets/mobile.css` al final de tu CSS y renombrá clases si tu proyecto usa otras.
3. Tomá los `.js` como **plantilla**: dependen de funciones de RadarFlash (`S`, `DATA`, `irListado`, `filtrar`…) que en otro proyecto se reemplazan por las equivalentes.
4. Antes de publicar, corré `auditoria-desborde.js` y `auditoria-tarjetas.js` en la consola del navegador en 360 y 390 px.
