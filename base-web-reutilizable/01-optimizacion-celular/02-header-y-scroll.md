# 02 · Header móvil y comportamiento al deslizar

Objetivo: que en celular el usuario **siempre** tenga a mano el menú (☰), el buscador, favoritos y la barra de **Orden + FILTROS**, pero que al bajar quede la mayor parte de la pantalla libre para los productos. Además, nada de "saltos" de contenido al activarse lo fijo.

---

## 1. Estado arriba de todo (sin scroll)

```
┌───────────────────────────────────┐
│ ☰        ◎ RadarFlash     🔔  ♡  │  ← fila 1: 44 px
│ [ Buscar zapatillas, ropa…   🔍 ] │  ← fila 2: buscador 46 px
├───────────────────────────────────┤
│  (publicidad 320×100)             │
│  Ofertas de hoy… · 2520 productos │
│  [Todo] [Zapatillas] [Ropa] …  →  │  ← píldoras deslizables
│  [ Más relevantes ⌄ ][ FILTROS ⚙ ]│  ← barra Orden + FILTROS
│  ┌──────┐ ┌──────┐                │
│  │tarj. │ │tarj. │                │  ← grilla 2 columnas
```

Header armado con CSS Grid de dos filas (≤ 600 px):

```css
header.top .top-in {
  display: grid;
  grid-template-columns: 44px 1fr auto;
  grid-template-areas: "burger logo act"
                       "search search search";
  gap: 6px 4px; padding: 8px 0 10px;
}
.burger            { grid-area: burger; width: 44px; height: 44px; }
header.top .logo   { grid-area: logo; justify-self: center; }   /* logo centrado */
header.top .top-actions { grid-area: act; justify-self: end; }
header.top .search { grid-area: search; min-height: 46px; }
header.top .search input { font-size: 16px; }                    /* evita el zoom de iPhone */
```

Detalles que hicieron la diferencia:
- **Íconos sin texto** en celular (`.ico-btn small { font-size: 0 }`), y el contador (alertas, favoritos) como **globito** sobre el ícono. El contador se deja vacío cuando es 0 (en JS: `c.textContent = n || ''`) para no mostrar un "0" inútil.
- La franja de texto superior ("Comparamos precios… No vendemos…") y la píldora "Actualizado" se **ocultan** en celular: consumen alto y no son acción.
- El menú horizontal de categorías se **oculta** en celular: lo reemplaza el menú lateral (ver guía 03).
- La barra de selectores de escritorio (Tipo de producto / Marca / Talle / Banco / Día) se **oculta** en celular: está repetida en el panel de filtros. Banco y Día se **mueven** adentro del panel (ver guía 04).

---

## 2. Al deslizar: barra compacta flotante (no "achicar" el header)

### El problema que evitamos
La idea obvia es dejar el header `sticky` y achicarlo al bajar. **Eso produce saltos:** como el header ocupa lugar en el flujo de la página, al achicarse todo el contenido sube de golpe unos 50 px; y si el usuario está justo en el límite, el header se agranda y se achica en bucle (parpadeo).

### La solución que usamos
1. El header normal **no es fijo** en celular (`position: relative`): se va con el scroll.
2. Existe una **barra compacta aparte**, `#mbar`, con `position: fixed`, 52 px de alto, escondida arriba con `transform: translateY(-110%)`.
3. Cuando el scroll pasa el final del header, se agrega la clase `mbar-on` al `body` y la barra baja con una transición de 0,18 s.

Como la barra compacta es `fixed`, **no ocupa lugar en el flujo**: aparecer o desaparecer no mueve nada. Medido: 0 px de corrimiento de las tarjetas durante todo el scroll.

```html
<div class="mbar" id="mbar" aria-hidden="true">
  <button class="burger" data-mbar="menu"  aria-label="Abrir menú" tabindex="-1">…</button>
  <a class="logo" href="./" tabindex="-1">…</a>
  <button class="mb-ico" data-mbar="buscar" aria-label="Buscar" tabindex="-1">🔍</button>
  <button class="mb-ico" data-mbar="favs"   aria-label="Favoritos" tabindex="-1">♡</button>
</div>
```

```css
@media (max-width: 600px) {
  .mbar {
    position: fixed; top: 0; left: 0; right: 0; z-index: 45; height: 52px;
    display: grid; grid-template-columns: 44px 1fr 44px 44px;
    grid-template-areas: "mb-b mb-l mb-s mb-f";      /* ¡áreas propias! */
    background: #111315;
    transform: translateY(-110%); transition: transform .18s ease;
  }
  body.mbar-on .mbar { transform: none; }
  .mbar .burger { grid-area: mb-b; }
  .mbar .logo   { grid-area: mb-l; justify-self: center; }
  .mbar [data-mbar="buscar"] { grid-area: mb-s; }
  .mbar [data-mbar="favs"]   { grid-area: mb-f; }
}
```

⚠️ **Error real:** el botón ☰ del header tenía `grid-area: burger`. Como la barra compacta usa la misma clase `.burger`, heredó esa área inexistente y el ícono apareció flotando fuera de lugar. Solución: **áreas con nombres propios** (`mb-b`, `mb-l`…) y asignarlas explícitamente.

JS (con `requestAnimationFrame` para no recalcular en cada píxel de scroll):

```js
var on = false, pend = false;
function revisar() {
  pend = false;
  var lim = hdr.offsetTop + hdr.offsetHeight;           // fin del header normal
  var ahora = innerWidth <= 600 && scrollY > lim;
  if (ahora === on) return;
  on = ahora;
  document.body.classList.toggle('mbar-on', on);
  mb.setAttribute('aria-hidden', String(!on));
  mb.querySelectorAll('[tabindex]').forEach(x => x.tabIndex = on ? 0 : -1); // accesible solo si se ve
}
addEventListener('scroll', () => { if (!pend) { pend = true; requestAnimationFrame(revisar); } }, { passive: true });
```

Acciones de la barra compacta:
- ☰ → abre el menú lateral.
- 🔍 → sube suave al principio y enfoca el buscador (`scrollTo({top:0, behavior:'smooth'})` + `focus()` a los 350 ms).
- ♡ → dispara el mismo botón de Favoritos del header (`$('btnFavs').click()`), así no se duplica lógica.

---

## 3. Barra Orden + FILTROS pegada debajo

Existe en el **inicio** (`#hcBar`, debajo de las píldoras) y en el **catálogo** (`.rh-actions`, debajo del título y el contador). En los dos casos:

```css
.hc-bar, .rh-actions {
  position: sticky; top: 52px;              /* justo debajo de la barra compacta */
  z-index: 35;
  display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center;
  padding: 8px 0; background: #fff;
  box-shadow: 0 0 0 100vmax #fff, 0 1px 0 100vmax #E5E7EB;   /* fondo y borde de lado a lado */
  clip-path: inset(0 -100vmax -1px -100vmax);
}
```

Total fijo al bajar: 52 px (barra compacta) + ~56 px (Orden + FILTROS) ≈ **108–112 px**. El resto de la pantalla queda para la grilla.

### El detalle del "sticky que no pega"
⚠️ **Error real:** en el catálogo la barra estaba dentro de `.results-head` (título + contador + barra). Un elemento `sticky` solo se pega **dentro de su padre**; como ese padre era cortito, la barra se iba con el título. Solución en celular:

```css
@media (max-width: 991.98px) { .results-head { display: contents; } }
```

`display: contents` hace que el contenedor "desaparezca" para el layout: la barra pasa a tener como padre a toda la sección del listado y queda pegada durante todo el scroll.

### Simetría de la barra
Selector y botón con **exactamente** la misma caja:

```css
.hcb-sort select, .hcb-filtros {
  height: 40px; box-sizing: border-box;
  border: 1.5px solid #111315; border-radius: 999px;   /* píldora */
  font: 700 14px Inter, sans-serif;
}
.hcb-sort select { appearance: none; padding: 0 34px 0 16px;
  background: #fff url("data:image/svg+xml,…flecha…") no-repeat right 14px center; }
.hcb-filtros { background: #111315; color: #fff; text-transform: uppercase; letter-spacing: .05em; }
```

`appearance: none` es necesario para que el `<select>` respete la altura y el radio en iPhone (si no, Safari dibuja su propio control).

---

## 4. Checklist de header y scroll

- [ ] Arriba: ☰ a la izquierda, logo centrado, íconos a la derecha, buscador debajo.
- [ ] Al bajar: aparece la barra compacta (☰ / logo / 🔍 / ♡) sin mover el contenido.
- [ ] Orden + FILTROS queda pegada justo debajo, con fondo sólido y borde inferior.
- [ ] Nada tapa las tarjetas al detener el scroll (verificar que el primer elemento visible empiece debajo de los ~112 px fijos).
- [ ] Ningún padre de un `sticky` tiene `overflow: hidden/auto`.
- [ ] La barra compacta no es enfocable con Tab cuando está escondida.
