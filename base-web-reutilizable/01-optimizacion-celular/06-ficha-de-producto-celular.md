# 06 · Ficha de producto en celular

La ficha tiene ruta propia (`#p=ID`), así se puede compartir y el botón "atrás" del teléfono vuelve al catálogo (`history.pushState`).

---

## 1. Orden de los bloques (una sola columna, ≤ 860 px)

1. **Galería**: foto principal grande arriba; fila horizontal de miniaturas debajo.
2. Marca · línea, **título**, categoría · género · cantidad de tiendas.
3. **Mejor precio** + tachado + % OFF, "Mejor precio en X · hasta $Y en otras tiendas".
4. Botón principal **"Ir a [tienda]"** a todo el ancho (50 px de alto).
5. **Favorito** y **Avisame cuando baje** uno al lado del otro (mitad y mitad).
6. **Elegí tu talle**: grilla de botones de 44 × 44 px como mínimo.
7. **Precios por tienda** como tarjetas apiladas.
8. ¿Qué tarjeta y qué día conviene? · Historial · Publicidad · Similares.

```css
@media (max-width: 600px) {
  .pdp .pp-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .pdp .pp-actions .btn-go { grid-column: 1 / -1; min-height: 50px; }
  .pdp .pp-actions .btn-sm { min-height: 44px; }
  .pdp [data-talle] { min-width: 44px; min-height: 44px; }
}
```

---

## 2. Foto principal que nunca se desborda

⚠️ **Error real:** la foto se salía de su recuadro y pisaba "Precios por tienda". La causa: el recuadro tenía altura fija y la imagen `max-height: 100%` **más** un padding en %. Con fotos verticales, alto + padding superaba al contenedor.

Solución robusta: el recuadro define la proporción, la imagen se posiciona **absoluta** ocupando todo y el padding queda adentro con `box-sizing`.

```css
.pdp .ficha-gal .main {
  position: relative; width: 100%; aspect-ratio: 1 / 1;
  max-width: 440px;            /* PC */  
  overflow: hidden; background: #F3F4F6; border-radius: 10px;
}
.pdp .ficha-gal .main img {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: contain; padding: 7%; box-sizing: border-box; mix-blend-mode: multiply;
}
@media (max-width: 860px) { .pdp .ficha-gal .main { max-width: 380px; } }
```

Probado con fotos verticales de 600 × 1200 (el peor caso) en 1366, 900 y 390 px: la imagen queda siempre adentro.

---

## 3. Miniaturas y deslizar con el dedo

- En celular las miniaturas van en **fila horizontal debajo** (en PC, columna a la izquierda).
- La miniatura activa tiene borde oscuro (`aria-current="true"`).
- Si hay **una sola foto**, la tira no se dibuja (no queda un hueco).
- **Deslizar** la foto principal a izquierda/derecha pasa a la foto siguiente/anterior (umbral 40 px, y solo si el gesto es más horizontal que vertical para no bloquear el scroll de la página):

```js
document.addEventListener('touchend', e => {
  var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
  var bs = [...gal.querySelectorAll('.thumbs [data-img]')];
  var i = bs.findIndex(b => b.getAttribute('aria-current') === 'true');
  var sig = bs[(i + (dx < 0 ? 1 : bs.length - 1)) % bs.length];
  verFoto(sig); sig.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}, { passive: true });
```

```css
.pdp .ficha-gal .main { touch-action: pan-y; }   /* deja el scroll vertical al navegador */
```

- Cambiar de foto **no redibuja toda la ficha**: solo reemplaza la imagen principal y marca la miniatura (más rápido y sin perder la posición).
- Si una foto **no carga**, su miniatura se elimina sola; si falla la principal, se pasa a la siguiente que funcione (ver `rfFotoFalla` en la carpeta 02).

---

## 4. "Precios por tienda" en pantallas chicas

En PC es una tabla (Tienda · Precio · Con tarjeta · Talles · botón). En celular **cada fila se convierte en una tarjeta**:

```
┌──────────────────────────────────┐
│ IN Store                $ 55.999 │
│                $ 69.999 · 20% OFF│
│ Sin promo ese día                │
│ [M]                              │  ← talles disponibles
│ [      Ir a la tienda ↗      ]   │
└──────────────────────────────────┘
```

Se logra con CSS sobre la misma tabla (no hace falta otro HTML):

```css
/* PC: la tabla tiene min-width: 720px dentro de .tbl-wrap con scroll propio */
@media (max-width: 760px) {
  .tbl-wrap { overflow: visible; }
  table.cmp, table.cmp tbody { display: block; width: 100%; }
  table.cmp tr:first-child { display: none; }                          /* encabezado */
  table.cmp tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px;
                 padding: 14px; margin-bottom: 10px; border: 1px solid #E5E7EB; border-radius: 12px; }
  table.cmp td { display: block; padding: 0 !important; border: 0 !important; min-width: 0; }
  table.cmp td:nth-child(2) { text-align: right; }                     /* precio a la derecha del nombre */
  table.cmp td:nth-child(3), table.cmp td:nth-child(4), table.cmp td:nth-child(5) {
    grid-column: 1 / -1; text-align: left; white-space: normal; }      /* promo, talles y botón a lo ancho */
  table.cmp td:nth-child(5) .btn { width: 100%; justify-content: center; }
}
```

La fila de la tienda más barata (`tr.top1`) conserva su fondo verde lima suave también como tarjeta.

El filtro "Filtrar por talle" queda arriba de las tarjetas; la tienda más barata con stock del talle elegido va primero y resaltada.

---

## 5. Checklist de la ficha

- [ ] Foto vertical de prueba: no pisa nada debajo.
- [ ] Miniaturas: activa marcada; ocultas si hay una sola foto.
- [ ] Deslizar cambia de foto sin trabar el scroll vertical.
- [ ] Botón principal visible sin scrollear en 390 px (o apenas debajo de la foto).
- [ ] Talles ≥ 44 × 44 px.
- [ ] Precios por tienda legibles sin scroll horizontal.
