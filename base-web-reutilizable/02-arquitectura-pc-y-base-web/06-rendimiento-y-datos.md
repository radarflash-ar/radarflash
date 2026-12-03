# 06 · Rendimiento general: carga de datos, filtros y render (PC y base)

Resumen técnico de los cuellos de botella encontrados en RadarFlash y cómo se resolvieron, para aplicarlo desde el inicio en futuras páginas. Las mediciones de celular están detalladas en `01-optimizacion-celular/08-rendimiento-celular.md`.

## Mediciones en PC (1366 px, procesador normal)

| Acción | Antes | Después |
|---|---|---|
| Abrir el catálogo completo | 1.723 ms | 79 ms |
| Elementos en la página (catálogo) | 102.639 | 8.043 |
| Tildar / destildar un filtro | 198 / 1.680 ms | 37 / 56 ms |
| Cambiar el orden | 2.181 ms | 49 ms |
| Tocar ♡ | 1.826 ms | 12 ms |
| Abrir una ficha (galería + precios por tienda) | 338 ms | 40 ms |
| Carga inicial hasta ver tarjetas | 671 ms | 621 ms |

---

## 1. Cuellos de botella encontrados (por orden de impacto)

### 1.1 Dibujar todo el catálogo de una vez (el 90 % del problema)
- **Síntoma:** cada filtro, orden o favorito tardaba 1,7–2,2 s en PC y 8–9 s en celular.
- **Diagnóstico:** el perfilador mostró que **filtrar los 3.506 productos tardaba ~200 ms**; el resto era el navegador procesando 2.520 tarjetas (100.000+ elementos) y recalculando el diseño.
- **Solución:** render progresivo por lotes (6 filas en PC, 12 tarjetas en celular) con `IntersectionObserver` y botón "Ver más". Ver el código en la guía 08 de celular.

### 1.2 Medir el diseño justo después de insertar HTML
- **Síntoma:** la función `columnasGrid()` (que lee cuántas columnas tiene la grilla con `getComputedStyle`) tardaba **1,9 s**.
- **Causa:** leer una medida obliga al navegador a terminar de acomodar todo lo pendiente; si se acaba de insertar una página entera, la acomoda entera ("layout forzado").
- **Solución:** `colsCache()`: medir **una vez por ancho de ventana** (y al ocultar/mostrar filtros), antes de insertar, y reutilizar el valor.

### 1.3 Interacciones chicas que redibujaban todo
- **Síntoma:** ♡ redibujaba portada o catálogo completos.
- **Solución:** actualizar solo los botones `[data-fav="ID"]` y el contador. Regla general: **un cambio visual no recalcula datos**; solo los cambios de filtros, orden o búsqueda recorren el catálogo.

### 1.4 Cálculos repetidos sobre datos que no cambian
- `esHomeSport(p)` (¿va en la portada?) se evaluaba miles de veces por cada render del inicio → se guarda en el producto (`p._hs`) la primera vez. Excepción: si hay un filtro de tienda activo se recalcula, porque depende de qué ofertas están visibles.
- Contadores del menú lateral → en memoria (`smMemo`), clave = combinación de filtros.

### 1.5 Repintado en elementos fijos
- Sombra de `100vmax` para pintar fondos de borde a borde en barras `sticky` → reemplazada por un `::before` movido con `transform`.
- Listener de scroll que tocaba clases en cada evento → `requestAnimationFrame` + solo al cruzar el umbral.

### 1.6 Imágenes
- Al marcar como prioritarias "las primeras N tarjetas" de cada `htmlCard`, también se marcaban las de cada fila del inicio (32 fotos en vez de 10). Solución: contador global `cardPrio` que solo se carga para la primera fila visible.

---

## 2. Cómo están organizados los datos para que filtrar sea rápido

Todo lo que se puede calcular una vez se calcula **al cargar** (función `preparar()`), no en cada filtro:

| Campo precalculado | Qué guarda | Lo usa |
|---|---|---|
| `p._busca` | Nombre + marca + categoría + títulos de cada tienda, sin tildes y en minúsculas | Buscador |
| `p._t` | Etiquetas (`dep:running`, `ind:buzos`, `cal:urbanas`…) | Menús, filtros por tipo |
| `p._cp` | Categoría principal (viene del JSON, `categoria_principal`) | Filtro Categoría |
| `p._col` | Colores detectados | Filtro Color |
| `p._senal` | Señal del historial (mínimo, precio justo, suba…) | Chips, orden "Mejor momento", "Solo precios mínimos" |
| `p._linea` | Línea/modelo (Air Max, Samba…) | Agrupaciones |
| `p._primera` | Primera fecha en que se vio | "Nuevos" |
| `p._hs` | ¿Apto portada? | Inicio |
| `BY_ID` | Índice id → producto | Favoritos, alertas, ficha |

Además, **la clasificación pesada se hace antes**, en Python (`armar_web.py` + `categorias.py`): el navegador recibe `categoria_principal`, `rubro`, `genero` y las ofertas ya agrupadas por producto.

### Filtrado
- Una sola pasada (`filtrar()`) aplica búsqueda, selectores, facetas, precio y promos. Las facetas se evalúan con objetos `{valor: 1}` (búsqueda directa, no recorrer listas).
- Los contadores de cada sección del panel se calculan con `filtrar(excl)` (todas las facetas menos la propia): ~8 pasadas por render; con 3.500 productos son decenas de milisegundos. Si el catálogo creciera a 30.000+, el siguiente paso sería contar todas las secciones en **una sola pasada**.
- El orden se calcula una vez por elemento (`p._k`) y después se ordena por ese número.

### Búsqueda
Debounce de 200 ms y comparación por palabras sobre `_busca` (todas las palabras deben aparecer, en cualquier orden).

---

## 3. Ficha de producto rápida

- La ficha no espera nada de la red para mostrarse: usa los datos ya cargados del producto (galería unificada, ofertas, talles). El historial de precios se pide aparte y el gráfico se dibuja cuando llega.
- Foto principal con `fetchpriority="high"`; miniaturas `loading="lazy"`.
- Cambiar de foto reemplaza solo la imagen principal (no redibuja la ficha).
- Tabla de precios por tienda: HTML simple, ordenado una vez; filtrar por talle solo vuelve a dibujar esa sección.

---

## 4. Simetría sin costo

La grilla mantiene la simetría con CSS puro (tarjeta `flex-col` + alturas fijas por bloque + `margin-top: auto`), sin medir alturas con JavaScript. Además, los textos largos/cortos se eligen con **consultas de contenedor** según el ancho de cada tarjeta, no de la pantalla:

```css
.card { container-type: inline-size; container-name: tarjeta; }
@container tarjeta (max-width: 290px) {
  .t-larga { display: none; } .t-corta { display: inline; }      /* "Ir a Stock Center" → "Ver oferta" */
  .card-foot { display: grid; grid-template-columns: 1fr 1fr; }  /* íconos arriba, botón a todo el ancho */
  .card-foot .btn-ir { grid-column: 1 / -1; }
}
```

Esto resolvió además textos cortados en PC: con filtros y publicidad, las tarjetas del catálogo miden ~207–235 px y "Ir a Stock Center" se cortaba; el precio también pasó a 2 líneas de alto fijo en todas las pantallas.

---

## 5. Reglas para futuras webs

1. **Medí antes de optimizar** (perfilador del navegador): en RadarFlash, el "obvio culpable" (filtrar datos) era el 5 % del tiempo.
2. **Primer dibujo chico**, el resto por lotes.
3. **Nunca leer medidas del diseño después de insertar mucho HTML.**
4. **Precalcular al cargar** todo lo que no depende de la interacción; hacer lo pesado en el armado de datos (Python), no en el navegador.
5. **Cambios visuales ≠ recalcular datos.**
6. **Imágenes:** prioridad solo arriba, proporción reservada, sin reintentos.
7. **Elementos fijos livianos:** `transform`, `contain`, sin sombras/filtros gigantes.
8. **Versionar archivos** (`app.js?v=37`) en cada cambio para que nadie use una versión vieja guardada.
