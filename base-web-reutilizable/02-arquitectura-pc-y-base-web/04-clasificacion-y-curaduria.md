# 04 · Clasificación de categorías y curaduría de la portada

---

## 1. Dos niveles de clasificación

| Nivel | Campo | Valores | Para qué |
|---|---|---|---|
| Categoría principal (única) | `categoria_principal` / `p._cp` | Running · Training · Futbol · Moda · (Otros deportes) | Filtro "Categoría" de la barra lateral, menú "Deportes y Estilo" |
| Etiquetas (varias por producto) | `p._t` | `dep:running`, `dep:futbol:botines`, `cal:urbanas`, `ind:buzos`, `acc:mochilas`, `moda:tend:retro`… | Mega menús, subclasificaciones del menú móvil, filtros por tipo |
| Tipo de prenda | `categoria` | Remeras, Buzos, Zapatillas, Botines… | Filtro "Tipo de producto", migas de pan |

Las etiquetas salen de **palabras clave** sobre el nombre, la marca, la categoría y el título original de cada tienda, todo **sin tildes y en minúsculas** (`norm()`), así "Fútbol", "FUTBOL" y "futbol" coinciden.

---

## 2. Una sola fuente de palabras clave

Las palabras clave están **una sola vez**, en `web/assets/clasificacion.js`. El script Python `categorias.py` **lee ese mismo archivo** con expresiones regulares y arma sus patrones; así el JSON (Python) y la web (JavaScript) nunca clasifican distinto.

```python
_SRC = (Path(__file__).parent / "web" / "assets" / "clasificacion.js").read_text(encoding="utf-8")
def _kw(nombre):
    m = re.search(r"\b" + nombre + r"\s*[:=]\s*rx\('((?:[^'\\]|\\.)*)'\)", _SRC)
    return _rx(m.group(1).replace("\\\\", "\\"))
KW = {k: _kw(k) for k in ("botines", "futbol", "running", "training", "basquet", "tenis", …)}
```

Para sumar una palabra: agregarla en `clasificacion.js`, en minúsculas y sin tildes ("pádel" → "padel"). Se aplica en la web al instante y en el JSON en el próximo armado.

Ejemplos de palabras (resumido):
- **Futbol:** botin, futbol, futsal, camiseta titular/alternativa, seleccion, afa, predator, copa pure, mercurial, tiempo, phantom, canillera, arquero, club atletico.
- **Running:** running, trail, maraton, pegasus, vomero, adizero, ultraboost, supernova, kayano, nimbus, novablast, fresh foam, cloudmonster, endorphin, kinvara…
- **Training:** training, gym, fitness, crossfit, metcon, calza, top deportivo, yoga, d4t, primelift, aeroready, dri-fit, climacool…
- **Moda:** originals, sportswear, lifestyle, urbano, casual, retro, samba, gazelle, campus, dunk, air force, jordan, 530, 9060, 550, palermo, club c, old skool, chuck… + marcas de moda (Lacoste, Zara, Levi's, Tommy, Vans, Converse…).

---

## 3. Prioridad cuando un producto encaja en más de una

Cada producto recibe **una única** categoría principal, evaluando en este orden y quedándose con la primera que coincide:

1. **Futbol** — botines, camisetas de clubes/selecciones, líneas de fútbol. ("camiseta" cuenta como Futbol **salvo** en marcas de moda: en Zara una "camiseta" es una remera).
2. **Running** — modelos y palabras de correr (también marcas On Running y Hoka).
3. **Training** — gimnasio, fitness, telas técnicas.
4. **Moda** — palabras lifestyle/urbanas o marca de moda.
5. **Otros deportes** — básquet, tenis, pádel, outdoor, natación, surf, rugby, hockey, skate, ciclismo… (se muestra aparte, debajo de las 4 principales).
6. **Respaldo:** si no coincide con nada → **Moda** (uso diario).

Por qué ese orden: lo más específico primero. Un botín Predator puede decir "training" en su nombre, pero su uso es fútbol; una zapatilla "Air Max" de running es Running aunque Air Max también sea un ícono de moda.

Resultado real sobre 3.506 productos: Running 177 · Training 266 · Futbol 420 · Moda 2.475 · Otros deportes 168 (suma exacta = total: cada producto cuenta una vez).

### Filtro con varias categorías
Marcar Training **y** Moda muestra los productos cuya categoría principal es **cualquiera** de las dos (O): 266 + 2.475 = 2.741, sin tarjetas repetidas (porque cada producto tiene una sola).

---

## 4. Curaduría de la portada: "urbano deportivo"

La portada respira cultura deportiva y streetwear. `esHomeSport(p)` decide si un producto puede aparecer:

```js
function esHomeSport(p) {
  if (!p.imagen || esMarcaClasica(p.marca) || RX_FUERA_RUBRO.test(norm(p.nombre))) return false;
  if (HOME_MARCAS.indexOf(p.marca) !== -1) return true;               // Adidas, Nike, Jordan, Asics, UA, Puma, NB…
  return ofertasVisibles(p).some(o => HOME_TIENDAS.indexOf(o.tienda) !== -1);  // o es de una tienda deportiva
}
```

- **Fuera de la portada** (pero disponibles en Moda, buscador y filtro de marcas): Lacoste, Tommy Hilfiger, Polo/Ralph Lauren, La Martina, Kevingston, Zara, Levi's, Wrangler, Gant, Calvin Klein…
- **Fuera de rubro**: lingas, candados, infladores, cascos, botellas, termos, relojes…
- **Sin foto**: nunca en portada.

Accesos desde la portada (tiendas, secciones de Digital Sport, marcas) aplican **el mismo criterio** al catálogo (`extra: { homeSport: true }`), así no aparecen productos sin foto o de otro rubro al hacer clic.

---

## 5. La vidriera (pestaña "Todo" sin filtros)

Problema original: ordenar solo por % de descuento llenaba la primera fila de botines al 70–88 %.

Algoritmo `ordenVidriera()`:

1. **Pool:** productos con foto y con **25 % OFF o más en el precio que muestra la tarjeta** (el de la tienda más barata; ⚠️ al principio se usaba el mayor descuento entre tiendas y se colaba una remera que mostraba 20 %).
2. **Baldes:** zapatillas (calzado sin botines), indumentaria (remeras, buzos, camperas, conjuntos, shorts, pantalones, calzas…), botines.
3. **Puntaje** de cada producto:

| Criterio | Puntos |
|---|---|
| % OFF visible (tope 70) | +% |
| ≥ 30 % / ≥ 25 % / menos | +15 / +8 / −20 |
| Talles disponibles (tope 6) | +3 por talle; un único talle −12; sin dato −4 |
| Fotos: 3+ / 2 | +8 / +5 |
| Marca principal (Nike, Adidas, Jordan, Asics, UA, Puma, NB, Converse, Vans, Reebok) | +14; marca "Otras" −18 |
| Está en 2+ tiendas | +5 |

4. **Patrón:** posición par = zapatilla, impar = prenda (Z, I, Z, I…). En PC cada fila de 4 queda 2 + 2; en celular cada fila de 2 queda 1 + 1. Si un balde se vacía, se toma del otro.
5. **Variedad** al elegir cada lugar: −9 por cada vez que esa marca ya apareció, −18 si está entre las 3 anteriores, −30 si es la inmediatamente anterior, −10 si repite el tipo de prenda del mismo balde, y **nunca** el mismo modelo dos veces.
6. **Botines:** ninguno en los primeros 20 lugares; después, como máximo 1 cada 12.
7. El resto de los productos sigue detrás en el orden normal (así "Ver todas" no pierde nada).

Resultado real (primeras 16): 0 botines, todas con 25 %+ (mayoría 56–70 %), 9 marcas distintas.

Los botines siguen completos en Futbol (373), filtros y buscador. La misma puntuación se usa como orden **"Más relevantes"** en el catálogo.
