# 01 · Estructura mobile-first (360 px a 430 px)

Esta guía explica cómo se arma la base de una web para que funcione primero en celular y después crezca a PC, sin desbordes horizontales ni elementos encimados. Todo lo que sigue salió de RadarFlash y está probado en 360, 375, 390 y 430 px (Android chico, iPhone SE/mini, iPhone 14/15 y iPhone Pro Max).

---

## 1. Puntos de corte (breakpoints) que usamos y por qué

| Rango | Qué cambia | Motivo |
|---|---|---|
| `≤ 600 px` | Header compacto con 3 rayas, menú lateral, barra compacta al deslizar, tarjetas con textos cortos, grilla de 2 columnas | Es el rango "celular en vertical". Todo lo táctil (botones de 40–48 px) vive acá. |
| `≤ 860 px` | La ficha de producto pasa a una sola columna (foto arriba, datos abajo) | Debajo de ~860 px dos columnas dejan la foto o el texto demasiado angostos. |
| `< 992 px` (`CONFIG.BP_MOVIL`) | Los filtros laterales se ocultan y pasan a un panel a pantalla completa; se ocultan los selectores repetidos de la barra superior | Una columna de filtros de 230 px no entra al lado de la grilla en tablet vertical. |
| `≥ 1280 px` | Layout de 3 columnas: filtros 232 px · grilla · publicidad 300 px | Ver la guía de PC. |

**Regla de oro:** los estilos "de celular" van dentro de `@media (max-width: …)` agregados **al final** del CSS. Así la versión de escritorio no se toca y cada bloque de celular se puede leer y borrar por separado. En RadarFlash cada bloque está marcado con un comentario de versión (`/* v30 · Mobile-first … */`, `/* v31 · … */`), lo que permite rastrear qué cambio hizo qué.

> Si arrancás una web nueva desde cero podés invertir el enfoque (estilos base = celular y `min-width` para PC). Lo importante es **no mezclar** los dos criterios en el mismo componente.

---

## 2. Meta viewport y tamaño de letra mínimo

```html
<meta name="viewport" content="width=device-width, initial-scale=1" />
```

- Los `<input>` y `<select>` llevan **`font-size: 16px` o más**. Con menos, el iPhone hace zoom automático al tocar el buscador y la página "salta".
- Texto de lectura: 14–16 px. Texto secundario (contadores, "Historial en construcción"): 11–12,5 px como mínimo.

---

## 3. Cero desborde horizontal

El desborde horizontal (la página se mueve de costado con el dedo) es el error más común y el más molesto. Se combate en tres capas:

### 3.1 Cortar el sobrante a nivel página, **con `clip`, no con `hidden`**

```css
html, body { max-width: 100%; overflow-x: clip; }
```

⚠️ **Error real que tuvimos:** primero pusimos `overflow-x: hidden`. Eso convierte al `body` en un contenedor de scroll y **rompe todos los `position: sticky`** (el header y la barra de orden dejaron de quedarse fijos, en celular y en PC). `overflow-x: clip` corta igual lo que sobra pero no crea un contenedor de scroll, así que lo fijo sigue funcionando.

### 3.2 Las filas que tienen que ser más anchas que la pantalla se deslizan solas

Las píldoras (Todo / Zapatillas / Ropa…), las categorías y los chips de filtros rápidos son filas horizontales **con su propio scroll**:

```css
.hc-chips { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
.hc-chips::-webkit-scrollbar { display: none; }
.hc-chip { flex: none; min-height: 40px; }
```

Así no empujan el ancho de la página y el usuario entiende que "hay más" porque la última píldora aparece cortada en el borde.

### 3.3 Fondos de borde a borde sin agregar ancho

Para que una barra blanca (por ejemplo la de Orden + FILTROS) llegue de borde a borde aunque esté dentro de un contenedor con margen, **no** se usan márgenes negativos (suman ancho y generan scroll). Se usa una sombra enorme recortada:

```css
.hc-bar {
  background: #fff;
  box-shadow: 0 0 0 100vmax #fff, 0 1px 0 100vmax #E5E7EB;  /* pinta a los costados */
  clip-path: inset(0 -100vmax -1px -100vmax);                 /* recorta arriba y abajo */
}
```

### 3.4 Cómo verificarlo (lo hicimos en cada cambio)

En la consola del navegador, con el ancho del celular:

```js
document.documentElement.scrollWidth > innerWidth   // tiene que dar false
```

Y para encontrar al culpable:

```js
[...document.querySelectorAll('body *')]
  .filter(e => e.getBoundingClientRect().right > innerWidth + 1)
  .map(e => e.className)
```

Ignorá los elementos que viven dentro de una fila con su propio scroll (píldoras, tabla con scroll, carrusel): esos **sí** pueden ser más anchos.

---

## 4. Contenedor general y espaciados

- Contenedor `.wrap`: ancho completo con un margen lateral de ~16 px en celular. Nunca anchos fijos en px para bloques de contenido (`width: 400px` rompe en 360 px).
- Grillas con `minmax(0, 1fr)` en vez de `1fr`: `1fr` deja que un texto largo sin espacios estire la columna y desborde; `minmax(0, 1fr)` obliga a la columna a respetar su parte.
- Todo elemento flex/grid que contiene texto largo lleva `min-width: 0` (si no, el contenido "empuja" al padre).

```css
.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 10px; }
.card, .card-body, .card-open { min-width: 0; }
```

---

## 5. Zonas táctiles

| Elemento | Medida mínima usada |
|---|---|
| Botones principales (Ver oferta, Aplicar, FILTROS) | 40–48 px de alto |
| Íconos del header (☰, lupa, favoritos) | 44 × 44 px |
| Casillas de filtros (cada fila) | 44 px de alto |
| Botones de talle en la ficha | 44 × 44 px |
| Íconos secundarios en tarjetas (campana, gráfico) | 34 px de alto, a todo el ancho de media tarjeta |

Para auditarlo:

```js
[...document.querySelectorAll('button,a,input,select')]
  .filter(e => e.offsetParent && e.getBoundingClientRect().height < 36)
```

---

## 6. Orden de capas (`z-index`) que no se pisa

| Capa | z-index |
|---|---|
| Barra Orden + FILTROS fija | 35 |
| Header (cuando es fijo) | 40 |
| Barra compacta al deslizar | 45 |
| Panel de filtros a pantalla completa | 1200 |
| Fondo oscuro del menú lateral | 1290 |
| Menú lateral | 1300 |

Mantené esta escala en proyectos nuevos: los paneles que tapan todo van en los miles; las barras fijas, en decenas.

---

## 7. Checklist rápido para una pantalla nueva en celular

1. ¿`scrollWidth > innerWidth` da `false` en 360 px?
2. ¿Los textos largos (nombres, tiendas, talles) tienen versión corta o recorte con "…"?
3. ¿Los botones miden al menos 40 px de alto?
4. ¿Los `input` tienen 16 px de letra?
5. ¿Lo fijo (`sticky`) sigue fijo? (si no: buscá un `overflow: hidden` en algún padre).
6. ¿Probaste con datos reales largos (talles tipo "13-14 años", tiendas tipo "Stock Center (Mercado Libre)")?
