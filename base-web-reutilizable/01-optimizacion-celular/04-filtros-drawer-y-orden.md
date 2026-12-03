# 04 · Panel de filtros (drawer) y barra Orden + FILTROS en celular

En PC los filtros son una columna fija a la izquierda. En celular esa columna no entra, así que se convierte en un **panel a pantalla completa** que se abre con el botón **FILTROS**.

---

## 1. Botón FILTROS con contador de filtros activos

El texto del botón cambia según el dispositivo y muestra cuántos filtros hay aplicados:

```js
function contarFiltros() {
  var n = 0;
  Object.keys(S.fx).forEach(k => n += Object.keys(S.fx[k]).length);  // casillas tildadas
  n += Object.keys(S.colores).length;
  if (S.pmin || S.pmax) n++;                                           // rango de precio
  ['multi','sale','conPromo','soloMin','otroDia'].forEach(k => { if (S[k]) n++; }); // interruptores
  if (S.offMin > 0) n++; if (S.tienda) n++; if (S.marca) n++; if (S.cat) n++; if (S.rubro) n++; if (S.talle) n++;
  return n;
}
// En celular: "FILTROS 2"   ·   En PC: "Ocultar filtros" / "Mostrar filtros"
$('btnFiltrosTxt').innerHTML = movil ? 'Filtros' + (n ? ' <b class="f-cnt">' + n + '</b>' : '') : …;
```

El contador es un globito verde lima (`.f-cnt`) sobre el botón negro.

---

## 2. Panel a pantalla completa

### Estructura
El panel es **el mismo elemento** de filtros de PC (`#filters`). En celular se le agregan por JS (una sola vez, `montarDrawer()`):

- **Cabecera** `Filtros ✕` (`.drw-head`).
- Una sección **"Promos bancarias"** al principio.
- **Pie fijo** con `Limpiar` y `Ver N resultados` (`.drw-foot`).

Reutilizar el mismo elemento evita tener dos juegos de filtros que se desincronicen.

```css
@media (max-width: 991.98px) {
  #viewList .filters.open {
    position: fixed !important; inset: 0; z-index: 1200;
    display: flex !important; flex-direction: column;
    height: 100dvh;                    /* dvh: respeta la barra del navegador del celular */
    background: #fff; padding: 0 !important;
  }
  #viewList .filters.open .f-body { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 4px 16px 16px; }
  .drw-foot { display: grid; grid-template-columns: 1fr 2fr; gap: 10px;
              padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid #E5E7EB; }
  .filters.open .ck { min-height: 44px; }                       /* casillas cómodas */
  .filters.open details.acc > summary { min-height: 48px; }
  body.drawer-open { overflow: hidden; }
}
@media (min-width: 992px) { .drw-head, .drw-foot, .drw-pay { display: none !important; } }
```

Claves:
- `100dvh` en vez de `100vh`: en celular `100vh` incluye la barra de direcciones y el pie queda escondido abajo.
- `env(safe-area-inset-bottom)`: deja lugar a la barra de gestos del iPhone.
- `overscroll-behavior: contain`: al llegar al final de la lista de filtros, no arrastra la página de atrás.

### Secciones del panel (en este orden)
1. Interruptores: Solo en 2+ tiendas · Solo con descuento.
2. **Promos bancarias** (banco/tarjeta, día, "Con promo de mi banco").
3. **Categoría**: Running · Training · Futbol · Moda (+ Otros deportes separado).
4. Tipo de producto · Género · Marca · Color (con muestras de color) · Talle · Descuento · Precio · Tiendas.

### "Ver N resultados" en vivo
Los filtros se aplican al instante al tildar (la grilla de atrás ya cambia). El botón del pie muestra cuántos resultados vas a ver y, al tocarlo, cierra el panel y lleva al principio de la grilla:

```js
function actualizarDrawer() {
  var n = filtrar().length;
  $('drwAplicar').textContent = 'Ver ' + n.toLocaleString('es-AR') + (n === 1 ? ' resultado' : ' resultados');
}
```

⚠️ **Error real:** el primer texto fue "Aplicar filtros · 2520 resultados" y no entraba en 360 px. Texto corto + `white-space: nowrap; text-overflow: ellipsis` como red de seguridad.

---

## 3. Mover controles entre PC y celular sin duplicarlos

En PC, "Banco / tarjeta" y "Día" están en la barra superior. En celular esa barra se oculta, así que esos `<label>` **se mueven** (no se copian) dentro del panel. Mover un nodo del DOM conserva sus eventos; copiarlo no.

```js
function ubicarPagos() {
  if (esMovil()) dst.appendChild(labelBanco), dst.appendChild(labelDia), dst.appendChild(botonPromo);
  else           padreOriginal.insertBefore(labelBanco, siguienteOriginal); /* y los demás */
}
window.addEventListener('resize', ubicarPagos);   // si giran el teléfono o achican la ventana
```

---

## 4. Barra Orden + FILTROS

- **Orden a la izquierda, FILTROS a la derecha**, mitad y mitad (`grid-template-columns: 1fr 1fr; gap: 10px`).
- Misma altura (40 px), mismo borde (1,5 px), mismo radio (píldora). Ver guía 02 para el CSS.
- Opciones de orden: **Más relevantes** (por defecto), Mayor ahorro, Menor precio final, Mejor momento, Mayor % OFF, Menor precio, Más tiendas, Nuevos ingresos.
- En el **inicio**, el selector ordena la grilla de la portada y FILTROS lleva al catálogo de esa pestaña y abre el panel (`irListado(...)` + `setTimeout(abrirDrawer, 60)`).

---

## 5. Cierre del panel

✕ arriba · "Ver N resultados" abajo · tecla Escape · y si la ventana pasa a tamaño PC, se cierra solo (para no quedar trabado en modo pantalla completa).

---

## 6. Checklist

- [ ] El botón muestra el número de filtros activos.
- [ ] El panel ocupa toda la pantalla, scrollea solo su contenido y el pie siempre está visible.
- [ ] "Limpiar" deja todo como al principio y actualiza el contador del pie.
- [ ] Ningún control existe dos veces (se mueven, no se duplican).
- [ ] Probado girando el teléfono / redimensionando la ventana.
