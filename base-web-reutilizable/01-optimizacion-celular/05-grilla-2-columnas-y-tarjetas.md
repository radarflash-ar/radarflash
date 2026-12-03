# 05 · Grilla de 2 columnas y tarjetas simétricas

La tarjeta de producto es la pieza que más se repite y la que más problemas dio: títulos de 1 y 2 líneas que corrían los precios, textos cortados ("Comparar precios en 2 tier…", "Ir a D…"), promos bancarias opcionales que estiraban una tarjeta y no la de al lado. Esta es la receta final.

---

## 1. Anatomía de la tarjeta (de arriba hacia abajo)

```
┌──────────────────────────┐
│ [SALE 70% OFF]       (♡) │  ← insignias + favorito (sobre la foto)
│        FOTO 1:1          │  ← recuadro uniforme, object-fit: contain
│ [Vaypol]                 │  ← chip de tienda o "2 tiendas"
├──────────────────────────┤
│ Adidas · Botines · Unis… │  ← categoría: 1 línea con "…"        (alto fijo)
│ Botines adidas X         │  ← título: máx. 2 líneas              (alto fijo 2,6em)
│ Crazyfast+               │
│ $ 148.499                │  ← precio                             (alto fijo)
│ $ 494.998  70% OFF       │  ← tachado + % (2ª línea en celular)
│ 3x $ 49.499 sin interés  │  ← cuotas o espacio reservado vacío    (alto fijo)
│ ● Talles 37–44           │  ← stock                              (alto fijo)
│ [Precio más bajo…]       │  ← señal de historial                 (alto fijo)
│ El miércoles con Santan… │  ← promo bancaria opcional (máx 2 líneas)
│ ────────── (margin-top: auto empuja todo lo de abajo al fondo)
│ ∿ Comparar 2 tiendas     │  ← enlace
│ [ 🔔 ] [ 📈 ]            │  ← íconos compactos
│ [   Ver oferta ↗     ]   │  ← botón principal a todo el ancho
└──────────────────────────┘
```

---

## 2. La regla que logra la simetría

1. Todas las tarjetas de una fila tienen la **misma altura**: la grilla estira a sus hijos (`align-items: stretch` por defecto) y la tarjeta es `flex-col` con `height: 100%`.
2. Cada bloque intermedio tiene **altura fija**, exista o no el dato. Si un producto no tiene cuotas, se dibuja igual un `<span class="cuotas-g vacio">` vacío del mismo alto.
3. El enlace y los botones van **al fondo** con `margin-top: auto`.

```css
.card       { display: flex; flex-direction: column; height: 100%; min-width: 0; }
.card-open  { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; }
.card-body  { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; gap: 0; }
.card-body > * { flex: none; }

.card .sub.top-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                     line-height: 1.35; height: 1.35em; }                        /* 1 línea */
.card .name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
              overflow: hidden; line-height: 1.3; height: 2.6em; }               /* 2 líneas siempre */
.card .price-row { height: 28px; white-space: nowrap; overflow: hidden; }        /* PC */
.card .cuotas-g  { height: 18px; line-height: 18px; }
.card .minis     { height: 24px; overflow: hidden; }
.card .senal-slot{ height: 30px; overflow: hidden; }
.card .cmp-link  { margin-top: auto; }                                           /* ancla al fondo */
```

**Por qué `height` y no `min-height` en el título:** con `min-height` un título de 3 líneas igual empujaría. `height: 2.6em` + `line-clamp: 2` garantiza exactamente 2 líneas de alto (1,3 × 2), sea el título corto o largo.

### Cómo lo verificamos
Para cada fila de la grilla se mide la posición de cada bloque relativo al inicio de la tarjeta; en una fila simétrica todos los valores son iguales:

```js
const filas = {};
document.querySelectorAll('#grid .card').forEach(c => { const t = Math.round(c.getBoundingClientRect().top); (filas[t] ||= []).push(c); });
for (const t in filas) for (const sel of ['.price-row', '.minis', '.cmp-link', '.card-foot']) {
  const v = filas[t].map(c => Math.round(c.querySelector(sel).getBoundingClientRect().top - c.getBoundingClientRect().top));
  if (new Set(v).size > 1) console.warn('desalineado', sel, v);
}
```

Resultado final: 0 filas desalineadas en 1366, 1024, 390 y 360 px.

---

## 3. Textos que no se cortan en celular: versión larga y corta

Cada texto que puede no entrar tiene **dos versiones** en el HTML y CSS elige cuál mostrar. Así PC conserva el texto completo y celular muestra uno corto que entra entero.

```html
<span class="t-larga">Comparar precios en 2 tiendas</span><span class="t-corta">Comparar 2 tiendas</span>
```
```css
.t-corta { display: none; }
@media (max-width: 600px) { .t-larga { display: none; } .t-corta { display: inline; } }
```

| Texto en PC | Texto en celular |
|---|---|
| Comparar precios en 2 tiendas | Comparar 2 tiendas |
| Ver detalle e historial | Ver historial |
| Ir a Stock Center ↗ | Ver oferta ↗ |
| 3 cuotas sin interés de $ 17.666 | 3x $ 17.666 sin interés |
| Stock en talles 13-14 años a 16 años | Talles 13-14 años–16 años (con "…" de respaldo) |

Regla: **el dato importante (el monto, la cantidad de tiendas) nunca es lo que se corta**. Si hace falta recortar, se recorta la palabra descriptiva.

---

## 4. Precio en celular: 2 líneas fijas

En PC el precio, el tachado y el % van en una línea. En 2 columnas de 360 px no entran (se cortaba el "% OFF"). En celular el renglón pasa a **2 líneas de alto fijo** (44 px): arriba el precio grande, abajo el tachado y el %.

```css
@media (max-width: 600px) {
  .card .price-row { height: 44px; flex-wrap: wrap; align-content: flex-start; column-gap: 6px; row-gap: 0; white-space: normal; }
  .card .price-row .price { font-size: 17px; line-height: 24px; }
  .card .price-row .list, .card .price-row .offg { font-size: 12.5px; line-height: 20px; }
  .card .price-row .spark { display: none; }              /* minigráfico solo en PC */
}
```

Como el alto es fijo, una tarjeta cuyo precio entra en 1 línea queda alineada con la vecina de 2.

---

## 5. Acciones: botón principal a todo el ancho

```css
@media (max-width: 600px) {
  .card-foot { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding-top: 8px; }
  .card-foot .ico-sq { order: 1; width: 100%; height: 34px; }            /* campana | gráfico */
  .card-foot .btn-ir { order: 2; grid-column: 1 / -1; min-height: 40px; } /* "Ver oferta ↗" */
}
```

---

## 6. Imagen de la tarjeta

- Recuadro **1:1** en celular (`aspect-ratio: 1/1`), 4:5 en PC.
- `object-fit: contain` + padding interno chico: la prenda se ve entera, sin recortes.
- Fondo gris claro (`#F1F1F1`) y `mix-blend-mode: multiply` para que las fotos con fondo blanco se integren.
- Sin foto válida → el producto **no entra** a la portada (ver curaduría en carpeta 02); en el catálogo se muestra un "Sin foto" prolijo.

---

## 7. Publicidad dentro de la grilla

```css
@media (max-width: 600px) {
  .grid > .ad { grid-column: 1 / -1; justify-self: center; width: 100%; max-width: 336px; }
}
```

El anuncio ocupa la fila completa (no una celda), centrado y con el ancho máximo de un 300×250 / 320×100 más su margen.

---

## 8. Checklist de tarjetas

- [ ] En una fila, las dos tarjetas empiezan y terminan a la misma altura.
- [ ] Precio, cuotas, stock e historial empiezan a la misma altura en tarjetas vecinas.
- [ ] Ningún texto importante cortado (revisá con tiendas y talles de nombres largos).
- [ ] El botón principal se lee completo.
- [ ] Datos opcionales (cuotas, promo bancaria) reservan su lugar o están limitados en líneas.
