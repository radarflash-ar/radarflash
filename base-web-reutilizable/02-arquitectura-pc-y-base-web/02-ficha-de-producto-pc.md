# 02 · Ficha de producto en PC

La ficha es una página propia (`#p=ID`), no una ventana emergente: se puede compartir, el "atrás" del navegador vuelve al catálogo y Google la puede leer. Se abre con `abrirFicha(id)` (usa `history.pushState`) y se cierra con "← Volver al catálogo".

---

## 1. Estructura

```
← Volver al catálogo    Jordan / Remeras
┌──────────────────────────────────────────────────────────────────────────┐
│ ┌──┐ ┌───────────────────────┐   JORDAN · JORDAN BROOKLYN                │
│ │▣ │ │                       │   Remera Jordan Brooklyn Hombre           │
│ │▢ │ │   FOTO 1:1 (≤ 440 px) │   Remeras · Hombre · 3 tiendas            │
│ │▢ │ │   object-fit: contain │   $ 55.999  $ 69.999  [20% OFF]           │
│ │▢ │ │                       │   Mejor precio en IN Store · hasta $71.999│
│ └──┘ └───────────────────────┘   [ Ir a IN Store ↗ ] [♡ Favorito] [🔔]    │
│  miniaturas                      Elegí tu talle:  [S] [M]                │
├──────────────────────────────────────────────────────────────────────────┤
│ PRECIOS POR TIENDA (tabla)                                                │
│ ¿QUÉ TARJETA Y QUÉ DÍA CONVIENE? (desplegable)                            │
│ HISTORIAL DE PRECIOS Y CUÁNDO CONVIENE COMPRAR (gráfico 1 mes…1 año)      │
│ [ publicidad 728×90 ]                                                     │
│ SIMILARES (6 por fila)                                                    │
└──────────────────────────────────────────────────────────────────────────┘
```

Columnas superiores: `grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr)` (la columna de datos apenas más ancha). Entre 861 y 1100 px quedan 50/50; debajo de 860 px, una columna.

---

## 2. Galería unificada entre tiendas

Un mismo producto puede estar en varias tiendas, y cada una tiene fotos distintas (frente, espalda, detalle, puesta). La ficha muestra **todas**, unificadas:

1. Primero las fotos de la **tienda más barata** (son las que el usuario va a ver al hacer clic en "Ir a…").
2. Después las de las demás tiendas.
3. Se eliminan **solo duplicados exactos**: la misma foto con otro `?v=` o en otro tamaño. En VTEX se compara el nombre del archivo (`IF0399-316-1.jpg`), porque la misma foto se sube con distinto número de id.
4. Tope de seguridad: 24 fotos por producto (20 por tienda).

Ejemplo real (Remera Jordan Brooklyn, 3 tiendas): tenía 10 miniaturas con 4 repetidas → quedaron 6 fotos distintas.

### Contenedor con proporción controlada

```css
.pdp .ficha-gal.con-thumbs { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 12px; align-items: start; }
.pdp .ficha-gal .main {
  position: relative; width: 100%; max-width: 440px; aspect-ratio: 1 / 1;
  overflow: hidden; background: #F3F4F6; border-radius: 10px; justify-self: center;
}
.pdp .ficha-gal .main img {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: contain; padding: 7%; box-sizing: border-box; mix-blend-mode: multiply;
}
.pdp .ficha-gal .thumbs { display: flex; flex-direction: column; gap: 8px; max-height: 440px; overflow-y: auto; }
.pdp .ficha-gal .thumbs button { width: 64px; height: 64px; border: 2px solid transparent; border-radius: 8px; }
.pdp .ficha-gal .thumbs button[aria-current="true"] { border-color: #111315; box-shadow: 0 0 0 1px #111315; }
```

Por qué así:
- **440 px** hace que el recuadro mida casi lo mismo que la columna derecha (título + precio + botones + talles ≈ 414 px): ni gigante ni descompensado.
- `aspect-ratio` + imagen `absolute` = la foto **nunca** puede empujar ni pisar lo de abajo, sea vertical u horizontal.
- `mix-blend-mode: multiply` integra las fotos de fondo blanco con el gris del recuadro.

### Interacción
- **Clic** en una miniatura, o **pasar el mouse** (solo en dispositivos con mouse: `matchMedia('(hover: hover)')`), cambia la foto principal sin redibujar toda la ficha.
- **Respaldo si una foto no carga** (`onerror`): la miniatura rota se elimina; si queda una sola foto, desaparece la tira; si falla la principal, se pasa a la siguiente que cargue; si no queda ninguna, "Sin foto".

```js
window.rfFotoFalla = function (img, tipo) {
  var gal = img.closest('.ficha-gal');
  if (tipo === 'th') {                                   // falló una miniatura
    var b = img.closest('[data-img]'), activa = b && b.getAttribute('aria-current') === 'true';
    b.remove();
    var resto = gal.querySelectorAll('.thumbs [data-img]');
    if (resto.length < 2) { gal.querySelector('.thumbs')?.remove(); gal.classList.remove('con-thumbs'); }
    if (activa && resto.length) verFoto(resto[0]);
    return;
  }
  // falló la principal: siguiente miniatura distinta que no esté rota
  …
};
```

---

## 3. Bloque de precio (columna derecha)

- **Precio grande** de la tienda más barata con stock, tachado el precio de lista y la insignia "% OFF".
- Debajo, una línea corta: "Mejor precio en **IN Store** · hasta $ 71.999 en otras tiendas".
- Señal del historial: "Precio más bajo registrado", "Precio justo", "Historial en construcción"…
- **Cuotas y promos en líneas cortas**, no párrafos: "Hasta 6 cuotas sin interés", "Santander: 20 % de reintegro los miércoles". Desplegable con **todas** las formas de pago.
- Botones: **Ir a [tienda] ↗** (principal, negro) · ♡ Favorito · 🔔 Avisame cuando baje.

## 4. Selector de talles

Grilla de botones; cada talle muestra si está disponible en al menos una tienda. Elegir un talle **filtra la tabla de precios por tienda**: las tiendas sin ese talle quedan atenuadas y al final, con la etiqueta "Talle X agotado". Talles ordenados de forma natural: XXS…3XL y numéricos con coma decimal ("34,5" se ordena como 34.5).

## 5. Tabla "Precios por tienda"

| Columna | Contenido |
|---|---|
| Tienda | Nombre + "▼ antes $X" si bajó + promos de la tienda + cupones |
| Precio | Precio, tachado de lista, % OFF |
| Con [tarjeta] ([día]) | Precio final con la promo del banco elegido ese día, o "Sin promo ese día · 6 cuotas s/int." |
| Talles | Talles disponibles en esa tienda |
| (botón) | "Ir a la tienda ↗" (el primero, destacado) |

- Ordenada de menor a mayor precio, con stock primero.
- Fila más barata con fondo verde lima suave (`tr.top1`).
- En PC la tabla tiene `min-width: 720px` dentro de un contenedor con scroll horizontal propio; en celular se convierte en tarjetas (ver carpeta 01, guía 06).
- Links salientes con `rel="sponsored nofollow noopener"` y `target="_blank"`; si la tienda tiene programa de afiliados se usa `url_afiliado`.

## 6. Análisis "¿Qué tarjeta y qué día conviene?" e historial

- Desplegable con el precio final por banco y por día de la semana, usando las promos reales cargadas (nunca promos de ejemplo presentadas como reales).
- Gráfico de historial (Chart.js) por tienda con rangos 1 mes / 3 meses / 6 meses / 1 año o fechas a medida.

## 7. Similares

6 productos por fila en PC (3 en tablet, 2 en celular), sin pie de acciones ni chips para que la sección quede limpia.
