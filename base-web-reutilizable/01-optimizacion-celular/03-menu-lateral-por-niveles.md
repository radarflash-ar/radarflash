# 03 · Menú lateral móvil (3 rayas) por niveles

Primera versión que hicimos: un menú lateral con **todo en una sola lista** (secciones, deportes, 14 marcas, enlaces). Funcionaba, pero era una lista interminable. La versión final copia el patrón de tiendas como Moov: **un nivel principal corto** y **subpaneles** con botón volver y acordeones.

---

## 1. Estructura de navegación

```
NIVEL PRINCIPAL                    SUBPANEL "Hombre"
┌─────────────────────────┐        ┌─────────────────────────┐
│ RadarFlash           ✕  │        │ RadarFlash           ✕  │
│ [Sale] [Lanzamientos]   │        │ ‹ Hombre                │  ← volver
│ [Jordan] [Adidas] [Nike]│        │ Ver todo Hombre     834 │
│ Hombre          834  ›  │  ──►   │ Calzado               ⌃ │  ← acordeón abierto
│ Mujer           538  ›  │        │   Todo calzado      314 │
│ Niños           316  ›  │        │   Zapatillas urbanas 215│
│ Calzado        1243  ›  │        │   Running            30 │
│ Indumentaria   2044  ›  │        │   Botines            52 │
│ Accesorios      219  ›  │        │ Indumentaria          ⌄ │  ← acordeón cerrado
│ Deportes y Estilo    ›  │        │ Accesorios            ⌄ │
│ Marcas               ›  │        └─────────────────────────┘
│ Tiendas              ›  │
│ ─────────────────────── │
│ 💳 Promos por día       │
│ 🔔 Mis alertas · ♡ Favs │
│ ¿Cómo funciona? · FAQ   │
└─────────────────────────┘
```

| Subpanel | Contenido |
|---|---|
| Hombre / Mujer / Niños | "Ver todo X" + acordeones Calzado (abierto), Indumentaria, Accesorios con sus tipos |
| Calzado / Indumentaria / Accesorios | "Ver todo" + tipos directos + acordeón "Por género" |
| Deportes y Estilo | Running, Training, Futbol, Moda, Otros deportes + acordeón "X por tipo" |
| Marcas | Acordeón "Deportivas" (abierto) + "Moda, surf y otras" |
| Tiendas | Acordeón "Tiendas deportivas" (abierto) + "Más tiendas" |

---

## 2. Subclasificaciones: de dónde salen

No se inventan: salen de las **etiquetas** que el clasificador (`clasificacion.js`) le pone a cada producto según su nombre, marca y categoría (ver guía de datos en la carpeta 02). Tabla real usada:

```js
var SM_TIPOS = {
  calzado:      [['cal:urbanas','Zapatillas urbanas'], ['cal:running','Running'], ['cal:training','Training'],
                 ['cal:botines','Botines'], ['cal:ojotas','Ojotas y sandalias']],
  indumentaria: [['ind:remeras','Remeras'], ['ind:chombas','Chombas'], ['ind:buzos','Buzos'],
                 ['ind:camperas','Camperas'], ['ind:pantalones','Pantalones'], ['ind:shorts','Shorts'],
                 ['ind:calzas','Calzas'], ['ind:conjuntos','Conjuntos']],
  accesorios:   [['acc:mochilas','Mochilas y bolsos'], ['acc:gorras','Gorras'], ['acc:medias','Medias'],
                 ['acc:otros','Otros accesorios']]
};
```

Cada ítem del menú lleva su **filtro exacto** como JSON en un atributo:

```html
<button class="sm-link"
        data-sm='{"gen":"Hombre","rubro":"indumentaria","tag":"ind:buzos","t":"Hombre · Indumentaria · Buzos"}'>
  Buzos <small>53</small>
</button>
```

---

## 3. Contadores y opciones vacías

El contador se calcula con la **misma condición** que después aplica el filtro, así el número del menú coincide con los resultados (verificado: el menú decía 53 y el listado mostró 53).

```js
function smCuenta(f) {
  return DATA.productos.filter(p =>
    (!f.gen   || p.genero === f.gen) &&
    (!f.rubro || p.rubro === f.rubro) &&
    (!f.tag   || (p._t && p._t[f.tag])) &&
    (!f.cp    || p._cp === f.cp) &&
    (!f.marca || p.marca === f.marca) &&
    (!f.tienda|| p.ofertas.some(o => o.tienda === f.tienda))
  ).length;
}
function smItem(txt, f) {
  var n = smCuenta(f); if (!n) return '';      // ← opciones con 0 no se dibujan
  return '<li><button class="sm-link" data-sm="' + esc(JSON.stringify(f)) + '">' + esc(txt) + ' <small>' + n + '</small></button></li>';
}
```

Un acordeón que queda vacío (todos sus ítems en 0) tampoco se dibuja (`smAcordeon` devuelve `''`).

---

## 4. Navegación entre niveles (pila)

```js
var smPila = ['raiz'];
// ir a un subpanel:      data-smp="g:Hombre" | "r:calzado" | "dep" | "marcas" | "tiendas"
// volver:                data-smback
sideMenu.addEventListener('click', e => {
  if (e.target.closest('summary')) return;                // abrir/cerrar acordeón nativo
  var b = e.target.closest('button, a'); if (!b) return;
  if (b.hasAttribute('data-smp'))    { smPila.push(b.dataset.smp); smMostrar(smPila.at(-1), 'der'); return; }
  if (b.hasAttribute('data-smback')) { smPila.pop();               smMostrar(smPila.at(-1), 'izq'); return; }
  if (b.dataset.sm) aplicarFiltroExacto(JSON.parse(b.dataset.sm));
  cerrarMenuLateral();                                     // ← cierre automático al elegir
});
```

- Los acordeones son `<details><summary>` nativos: accesibles, sin JS, recuerdan si están abiertos.
- La animación de entrada es corta (0,2 s, desplazamiento de 28 px + opacidad) y respeta la dirección: `entra-der` al avanzar, `entra-izq` al volver.

### Aplicar el filtro exacto
Antes de navegar se **limpia todo** (facetas, búsqueda, marca, categoría) y se aplica solo lo del ítem. Si no se limpia, un filtro viejo (por ejemplo una marca elegida antes) se suma y los resultados no coinciden con el contador.

```js
limpiarFacetas(); S.q = ''; S.cat = '';
S.rubro = f.rubro || ''; S.marca = f.marca || ''; S.gen = f.gen || '';
if (f.cp) S.fx.cp[f.cp] = 1;                 // categoría principal (Running/Training/Futbol/Moda)
if (f.tienda) S.fx.tienda[f.tienda] = 1;     // tienda
irListado({ extra: f.tag ? { tag: f.tag } : null, titulo: f.t });
```

Los accesos que ya tenían su propio manejador en el sitio (Sale, Lanzamientos, marcas destacadas, Promos, páginas legales) **reutilizan** esos atributos (`data-q="sale"`, `data-hmarca="Nike"`, `data-open-cal`, `data-legal`): el menú solo se encarga de cerrarse.

---

## 5. Panel, fondo y bloqueo del scroll

```css
.side-menu { position: fixed; top: 0; left: 0; bottom: 0; z-index: 1300;
  width: min(86vw, 340px); background: #fff;
  transform: translateX(-100%); transition: transform .22s ease; }
.side-menu.open { transform: none; }
.sm-back { position: fixed; inset: 0; z-index: 1290; background: rgba(17,19,21,.45); }
body.menu-open { overflow: hidden; }   /* la página de atrás no se mueve */
.sm-link { min-height: 48px; padding: 0 18px; }   /* filas cómodas para el pulgar */
```

Se cierra con: ✕, tocar el fondo oscuro, tecla Escape, o elegir una opción.

---

## 6. Checklist del menú lateral

- [ ] El nivel principal entra en una pantalla y media como máximo.
- [ ] Cada sección con hijos tiene flecha `›`; cada subpanel tiene `‹ Volver` con el nombre de la sección.
- [ ] Los contadores coinciden con los resultados al tocar.
- [ ] No hay opciones con 0.
- [ ] Al elegir, el menú se cierra y el título del listado refleja el camino ("Hombre · Indumentaria · Buzos").
- [ ] Decidí y documentá si "Hombre" incluye o no lo unisex (en RadarFlash **no** lo incluye: coincide con el menú de PC).
