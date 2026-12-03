# 08 · Rendimiento en celular: carga rápida y desplazamiento suave

Mediciones reales de RadarFlash en un celular simulado de gama media (390 px, procesador frenado 4 veces), antes y después de las mejoras de diciembre 2026.

| Acción | Antes | Después |
|---|---|---|
| Abrir el catálogo completo | **9.001 ms** | **261 ms** |
| Elementos en la página (catálogo) | 102.814 | 7.553 |
| Tildar un filtro (Running) | 1.291 ms | 159 ms |
| Destildarlo | 7.679 ms | 146 ms |
| Cambiar el orden | 9.368 ms | 198 ms |
| Tocar ♡ en una tarjeta | 8.926 ms | 35 ms |
| Abrir una ficha | 1.448 ms | 148 ms |
| Deslizar el catálogo (3 s) | — | 60 cuadros/s, 0 cuadros lentos |
| Fotos pedidas al abrir el inicio | 10 | 10 (2 con prioridad alta) |

---

## 1. El cuello de botella principal: dibujar miles de tarjetas de golpe

**Qué pasaba:** el catálogo dibujaba las 2.520 tarjetas juntas (más de 100.000 elementos HTML). Medido con el perfilador del navegador, filtrar los datos tardaba ~200 ms; **todo el resto era el navegador acomodando la página**. Una función que medía las columnas de la grilla (`getComputedStyle`) justo después de insertar las tarjetas obligaba a calcular el diseño de las 100.000 piezas: 1,9 s sola, en PC.

**Qué hicimos: render progresivo.**
- Primer lote: **12 tarjetas en celular** (6 filas de 2) y **6 filas en PC** (18 con 3 columnas).
- Al final de la grilla hay un marcador (`#gridMas`) observado con `IntersectionObserver`: cuando el usuario está a **1.400 px** de llegar, se agrega el siguiente lote con `insertAdjacentHTML('beforeend', …)` (no se vuelve a dibujar lo anterior).
- El mismo marcador es un botón **"Ver más productos (N)"** por si el navegador no soporta el observador o el usuario prefiere tocar.
- Los anuncios dentro de la grilla siguen apareciendo cada 6 productos en celular, también en los lotes siguientes (el contador de posición es global, no por lote).
- Al cambiar filtros u orden se vuelve a empezar desde el primer lote.

```js
var GR = { lista: [], n: 0, cada: 6, lote: 24 }, grObs = null;
function loteGrid(cols, movil) { return movil ? 12 : Math.max(cols, 1) * 6; }
function agregarLote() {
  var desde = GR.n, hasta = Math.min(GR.lista.length, desde + GR.lote), h = '';
  for (var i = desde; i < hasta; i++) {
    h += htmlCard(GR.lista[i], i);
    if ((i + 1) % GR.cada === 0 && i < GR.lista.length - 1) h += htmlAd('infeed', 'ad-slot-infeed');
  }
  $('gridMas')?.remove();
  grid.insertAdjacentHTML('beforeend', h);
  GR.n = hasta;
  if (GR.n < GR.lista.length) {
    grid.insertAdjacentHTML('beforeend', '<div class="grid-mas" id="gridMas"><button data-mas>Ver más productos (' + (GR.lista.length - GR.n) + ')</button></div>');
    grObs ||= new IntersectionObserver(es => es.some(e => e.isIntersecting) && agregarLote(), { rootMargin: '1400px 0px' });
    grObs.disconnect(); grObs.observe($('gridMas'));
  }
}
```

**Regla para futuras webs:** nunca más de ~50 tarjetas en el primer dibujo. El contador "2.520 resultados" se muestra igual (sale de los datos, no de lo dibujado).

---

## 2. Imágenes livianas y sin saltos

| Regla | Cómo |
|---|---|
| Solo las fotos de la **primera fila visible** se piden ya y con prioridad | `loading="eager" fetchpriority="high"` en las primeras 2 tarjetas (celular) / 4 (PC) del inicio y del primer lote del catálogo. Todas las demás: `loading="lazy" fetchpriority="low"` |
| Todas se decodifican sin bloquear | `decoding="async"` |
| El lugar de la foto está reservado antes de que cargue (no salta el diseño) | Recuadro con `aspect-ratio: 1/1` (4/5 en PC), `overflow: hidden`, imagen `object-fit: contain` |
| Las fotos secundarias de la galería **no** se descargan en la grilla | La tarjeta solo tiene la foto principal; la galería completa existe recién en la ficha |
| Sin fotos rotas ni reintentos | Sin URL → "Sin foto" directamente (no se crea un `<img>` vacío). Si una URL falla, `onerror` la reemplaza por "Sin foto" **una vez** (no reintenta). En la ficha, la miniatura rota se elimina |
| Sin logos ni rellenos | Se filtran en el buscador (ver carpeta 02, guía de datos) |

⚠️ Error que tuvimos al aplicar la prioridad: se marcaron como prioritarias las primeras 4 tarjetas de **cada fila** del inicio (Sale, Nuevos, Zapatillas…), y el inicio pasó a pedir 32 fotos en vez de 10. Solución: un contador global (`cardPrio`) que se carga solo antes de dibujar la primera fila y se vacía después.

---

## 3. Barras fijas, menú y panel sin tirones

| Problema | Solución |
|---|---|
| La barra Orden + FILTROS pintaba su fondo de lado a lado con una **sombra de 100vmax**: una sombra gigante que se repinta en cada movimiento del scroll | Una capa `::before` posicionada (`left: 50%; width: 100vw; transform: translateX(-50%)`), que el navegador mueve sin repintar |
| El scroll agregaba/quitaba una clase en **cada** evento | Se procesa una vez por cuadro (`requestAnimationFrame`) y solo cambia la clase cuando cruza el umbral |
| Barra compacta y menú lateral | Se mueven con `transform` (no con `top`/`left`), con `contain: layout paint` para que sus cambios no afecten al resto de la página; el menú lleva `will-change: transform` |
| Contadores del menú lateral (Marcas tiene ~80) se recalculaban recorriendo los 3.506 productos cada vez | Se guardan en memoria la primera vez (`smMemo`): los datos no cambian mientras la página está abierta. Abrir "Marcas": 42 ms en el celular lento |
| Panel de filtros | `contain: content` en su contenido: tildar una casilla no recalcula la página de atrás más de lo necesario |
| Listeners de scroll/táctiles | Siempre `{ passive: true }` |

---

## 4. Buscador

La búsqueda espera **200 ms** después de la última tecla (debounce) antes de filtrar. Escribir "adidas" letra por letra no dispara 6 búsquedas: dispara una. El texto de cada producto ya está normalizado de antemano (`p._busca`: sin tildes, en minúsculas), así que buscar es comparar texto, sin transformar nada en el momento.

---

## 5. Favoritos y alertas sin redibujar

Tocar ♡ antes redibujaba toda la página. Ahora solo actualiza **los botones de ese producto** (en la tarjeta y en la ficha, si está abierta) y el contador del header. Solo en la vista "Tus favoritos" se vuelve a dibujar la lista, porque ahí sí cambia qué productos se ven.

---

## 6. Cómo medir (scripts usados)

En la consola del navegador:

```js
// tiempo de una acción hasta que la pantalla se actualiza
const t0 = performance.now(); /* acción, ej.: */ document.getElementById('btnVerTodo').click();
requestAnimationFrame(() => setTimeout(() => console.log(Math.round(performance.now() - t0), 'ms')));

// cantidad de elementos en la página (objetivo: < 10.000 en el primer dibujo)
document.getElementsByTagName('*').length
```

Para simular un celular de gama media: herramientas del desarrollador → Rendimiento → CPU: "4× más lento", y modo celular a 390 px.

---

## 7. Checklist de rendimiento para una web nueva

- [ ] Primer dibujo de listas largas: lote inicial + "ver más"/observador.
- [ ] Nunca medir el diseño (`getComputedStyle`, `offsetHeight`) justo después de insertar mucho HTML; medir una vez y guardar.
- [ ] Prioridad de carga solo para lo que se ve arriba; todo lo demás diferido.
- [ ] Recuadros de imagen con proporción fija.
- [ ] Nada de sombras gigantes, filtros (`filter: blur`) ni `background-attachment: fixed` en elementos fijos.
- [ ] Animaciones con `transform`/`opacity`.
- [ ] Interacciones chicas (favorito, alerta) actualizan solo lo que cambia.
- [ ] Debounce de 150–250 ms en buscadores.
- [ ] Medir con CPU 4× más lenta en 390 px antes de publicar.
