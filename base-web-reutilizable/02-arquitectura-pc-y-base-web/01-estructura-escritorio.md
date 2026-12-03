# 01 · Estructura de la web en escritorio (PC)

Cómo está armada RadarFlash en pantallas grandes: capas de la página, columnas, filtros, grilla, cabecera, navegación y lugares de publicidad. Todo es HTML + CSS + JavaScript sin frameworks, servido como sitio estático (GitHub Pages).

---

## 1. Capas de la página (de arriba hacia abajo)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Franja: "Comparamos precios… No vendemos…"      Tiendas · ¿Cómo…? · FAQ     │  .strip
├──────────────────────────────────────────────────────────────────────────────┤
│ ◎ RadarFlash   [ Buscar zapatillas, ropa, marcas…      🔍 ]  💳 ● 🔔 ♡       │  header.top (sticky)
├──────────────────────────────────────────────────────────────────────────────┤
│ Inicio  Hombre▾  Mujer▾  Niños▾  Calzado▾  Indumentaria▾  Deportes▾  Moda▾  Marca▾ [Sale▾] │  nav.menu (mega menús)
├──────────────────────────────────────────────────────────────────────────────┤
│ TIPO DE PRODUCTO | MARCA | TALLE | BANCO / TARJETA | DÍA                      │  .toolbar
├──────────────────────────────────────────────────────────────────────────────┤
│                 [ PUBLICIDAD 970×90 ]  ← no se mueve nunca                     │  .ad-leader top
├──────────────────────────────────────────────────────────────────────────────┤
│  VISTA INICIO (#viewHome)  ·  VISTA CATÁLOGO (#viewList)  ·  FICHA (#ficha)    │  una visible a la vez
├──────────────────────────────────────────────────────────────────────────────┤
│                 [ PUBLICIDAD 970×90 ]                                          │  .ad-leader bottom
│ Footer                                                                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

Las tres vistas viven en el mismo `index.html` y se alternan con el atributo `hidden`. La ficha tiene su propia dirección (`#p=ID`), así el botón "atrás" del navegador y los links compartidos funcionan.

**Regla del proyecto:** la publicidad superior del inicio **no se mueve ni se quita** en ningún rediseño.

---

## 2. Catálogo: tres columnas

```
≥ 1280 px:   | Filtros 232 px |      Grilla (minmax(0,1fr))      | Publicidad 300 px |
992–1279 px: | Filtros 232 px |      Grilla                      |
< 992 px:    |                Grilla (filtros en panel)          |
```

```css
@media (min-width: 1280px) {
  #viewList.layout { display: grid; grid-template-columns: 232px minmax(0, 1fr) 300px; gap: 28px; align-items: start; }
  #viewList.layout.sin-filtros { grid-template-columns: 0 minmax(0, 1fr) 300px; gap: 0 28px; }   /* "Ocultar filtros" */
  #viewList .ad-slot-sidebar { width: 300px; min-height: 600px; }        /* 300×600 */
  #viewList .ad-slot-sidebar--2 { width: 300px; min-height: 250px; }     /* 2º espacio si hay muchas filas */
  #viewList .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 44px 20px; }
}
```

Decisiones:
- **Filtros entre 220 y 240 px**, pegados al borde izquierdo: más angostos aprietan los nombres de marcas; más anchos le roban lugar a la grilla.
- **3 tarjetas grandes por fila** en el catálogo (4 en el inicio): con 4 en el catálogo las fotos quedaban chicas al lado de la columna de publicidad.
- El botón **"Ocultar filtros"** colapsa la columna a 0 con transición (`transition: grid-template-columns .25s`) y la grilla crece.

### Filtros laterales fijos con scroll propio
```css
@media (min-width: 1280px) {
  #viewList .filters { position: sticky; top: 96px; max-height: calc(100vh - 112px);
                       overflow-y: auto; overscroll-behavior: contain; }
}
```
⚠️ Error real: sin `max-height` + scroll propio, la columna de filtros era más alta que la pantalla y las últimas casillas no se podían tocar (quedaban fuera de la vista, y por ser `sticky` nunca subían).

### Secciones del panel de filtros (casillas, selección múltiple)
Solo en 2+ tiendas · Solo con descuento · **Categoría** (Running, Training, Futbol, Moda + Otros deportes) · Tipo de producto · Género · Marca · Color (con muestra de color) · Talle · Descuento (rangos 10–19 %, 20–29 %…) · Precio (mín./máx.) · Tiendas · Limpiar filtros.

**Lógica de las casillas ("facetas"):**
- Dentro de una misma sección: **O** (Running o Moda).
- Entre secciones distintas: **Y** (Running **y** Hombre **y** Nike).
- Cada contador se calcula aplicando **todas las demás secciones menos la propia** (`filtrar(excl)`): así, al tildar "Nike", la sección Marca sigue mostrando cuántos hay de Adidas para poder sumarla, y las demás secciones muestran solo lo que existe dentro de Nike.
- Las opciones en 0 se muestran atenuadas (`.ck.vacio`) solo si están tildadas; si no, desaparecen.

```js
function pasaFacetas(p, excl) {
  function on(k) { return k !== excl && Object.keys(S.fx[k]).length; }
  if (on('cp')    && !S.fx.cp[p._cp])        return false;   // varias categorías = cualquiera (O)
  if (on('cat')   && !S.fx.cat[p.categoria]) return false;
  if (on('gen')   && !S.fx.gen[p.genero])    return false;
  if (on('marca') && !S.fx.marca[p.marca])   return false;
  …
  return true;
}
```

### Barra superior del catálogo
Título + "N resultados" · **Ocultar filtros** · **Ordenar por** · fila con Tienda, Descuento, "💳 Con promo de mi banco" y chips (Solo precios mínimos · En 2+ tiendas · Más barato otro día). Arriba de todo, la barra negra de "Promos de hoy" con el desplegable "Ver todas las tarjetas, bancos y cuotas".

---

## 3. Inicio (portada)

Orden de los bloques:
1. **Grilla principal** ("Ofertas de hoy en zapatillas y ropa"): píldoras Todo / Zapatillas / Ropa / Accesorios / Deportes / Moda / Hombre / Mujer / 30%+ / 50%+ y accesos (Hasta X% OFF, Nuevos, Menos de $50.000, Promos por día). 16 tarjetas en PC, 12 en tablet, 10 en celular. Botón "Ver las N ofertas con filtros →".
2. Intro ("El precio REAL…"), "¿Con qué pagás?" (bancos y billeteras), aviso de alertas.
3. Carrusel de destacados (6 slides).
4. Filas: Sale · Nuevos · **Tiendas deportivas** · **Marcas deportivas** · Por categoría · Zapatillas · (publicidad) · Indumentaria · Botines y fútbol · Accesorios · (publicidad) · Menos de $50.000.
5. Bloques informativos y preguntas frecuentes.

Toda la portada aplica la **curaduría urbano-deportiva** y la **vidriera mezclada** (ver `04-clasificacion-y-curaduria.md`).

---

## 4. Navegación: mega menús

- Orden fijo: **Inicio, Hombre, Mujer, Niños, Calzado, Indumentaria, Deportes, Moda, Marca, Sale**.
- Cada uno abre un panel limpio (estilo Dash) con columnas de enlaces y un botón "Ver todo X (N)".
- Cada enlace guarda su filtro como JSON en `data-f` (por ejemplo `{"gen":"Hombre","tag":"ind:buzos","t":"Buzos de hombre"}`) y un único manejador de clics lo aplica. Agregar un enlace nuevo = agregar un objeto, no código nuevo.
- En PC se abre con el mouse (con un retardo de 160 ms al salir para que no se cierre al mover el puntero en diagonal); en pantallas táctiles, con un toque.

---

## 5. Cabecera

- Logo (ícono de radar + "Radar**Flash**" con "Flash" en verde lima).
- Buscador centrado (máx. 640 px), píldora blanca con botón verde.
- Accesos: 💳 Promos (abre el calendario de promos por día) · ● Actualizado HH:MM · 🔔 Mis alertas N · ♡ Favoritos N.
- `position: sticky; top: 0` (y **ningún** padre con `overflow: hidden`, ver errores de celular n.º 1).

---

## 6. Publicidad: dónde y cómo

| Lugar | Tamaño | Notas |
|---|---|---|
| Arriba de todo (`data-ad="top"`) | 970×90 PC / 320×100 celular | **Intocable** |
| Columna derecha del catálogo | 300×600 (+ 300×250 si hay más de 16 filas) | `sticky`, solo ≥ 1280 px |
| Dentro de la grilla | Banner horizontal cada 4 filas (PC) / bloque cada 6 productos (celular) | Ocupa la fila completa |
| Filas del inicio | Infeed entre secciones | Posiciones fijas en `SECCIONES` |
| Ficha de producto | 728×90 entre el contenido | |
| Abajo de todo (`data-ad="bottom"`) | 970×90 | |

Los espacios se reservan con `min-height` aunque el anuncio todavía no cargó: así la página no salta cuando aparece. Configuración en `CONFIG.ADS` (`client` + `slots`). Sin configurar, se muestran recuadros grises "Espacio publicitario · 970×90" para ver el diseño.

---

## 7. Identidad visual

| Elemento | Valor |
|---|---|
| Negro principal (`--carbon`) | `#111315` |
| Verde lima de acento (`--volt`) | `#C8FF00` |
| Fondo de página | `#F4F5F7` |
| Bordes (`--border`) | `#E5E7EB` |
| Rojo de "SALE" | insignia circular roja + etiqueta negra "X% OFF" |
| Verde de descuento/cuotas | esmeralda (`#059669`) |
| Tipografías | Display para títulos y precios; Inter para el resto |

---

## 8. Configuración (`CONFIG` en `app.js`)

```js
var CONFIG = {
  DATA_URL: 'ofertas_web.json', PROMOS_URL: 'promos_bancos.json', HIST_URL: 'historial_precios.json',
  HERO_SLIDES: 6, AD_FILAS_INFEED: 4, AD_MOVIL_CADA: 6, AD_FILAS_2DO_LATERAL: 16, BP_MOVIL: 992,
  ADS: { client: '', slots: { top: '', bottom: '', side: '', side2: '', infeed: '', producto: '' } },
  ALERTAS_URL: '',      // servicio que recibe las altas de alertas (vacío = solo en el navegador)
  GA4_ID: '',           // 'G-XXXXXXXXXX' para Google Analytics 4
  TASA_MENSUAL: 2.5     // inflación mensual estimada para "¿cuánto valen hoy las cuotas?"
};
```

En un proyecto nuevo, estas son las primeras variables a cambiar (ver el playbook).
