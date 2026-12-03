# 03 · Datos, normalización e imágenes

Cómo se consiguen, limpian y guardan los datos que muestra la web. La regla de fondo: **solo datos reales** (nada de precios o promos de ejemplo presentados como reales) y **los datos personales nunca van al repositorio público**.

---

## 1. Recorrido de los datos

```
tiendas.json ──► scraper_ofertas.py ──► estado_stock.json + historial_precios.json
 (qué leer)       (Playwright, cada hora)        │
                                                 ▼
                                   armar_comparador.py ──► comparador.json
                                   (agrupa el mismo modelo entre tiendas)
                                                 │
                                                 ▼
                                   armar_web.py ──► _site/ofertas_web.json  (lo que lee la web)
                                   (+ categorias.py)        historial_precios.json, promos_bancos.json
                                                 │
                                                 ▼
                                   GitHub Pages (web/ + _site/*.json)
```

- **Dónde corre la búsqueda:** `.github/buscar_en.txt` dice `mi-compu` (la PC con el runner propio, IP argentina: entran tiendas que bloquean servidores de EE. UU.) o `github` (servidor de GitHub).
- El flujo de GitHub Actions tiene 4 pasos: `decidir` → `buscar` (PC o GitHub, límite 80 min) → `armar` → `publicar`. Un cambio en `web/`, `armar_web.py`, `categorias.py` o `tiendas.json` **solo** re-arma y publica (30 s), sin volver a buscar.

---

## 2. `tiendas.json`: cómo se describe cada tienda

```json
{
 "tienda": "Sporting",
 "url": "https://www.sporting.com.ar/outlet",
 "tipo": "vtex_api",
 "rubro": "multimarca deportiva",
 "activa": true,
 "url_verificada": true,
 "max_productos": 600,
 "promos_url": "",
 "afiliado": { "estado": "si", "red": "…", "comision": "…" },
 "nota": ""
}
```

| `tipo` | Cómo se lee | Ejemplos |
|---|---|---|
| `web` (por defecto) | Abre la página con un navegador real, lee las tarjetas por selectores conocidos; si no encuentra, usa un lector genérico que sube desde cada imagen hasta el bloque con 2 precios | Moov, Grid, Saucony (Tiendanube), Stock Center |
| `web` + `urls_extra` | Igual, pero recorre varias páginas o secciones | Adidas (7 páginas), Lacoste (13), Digital Sport (9 secciones) |
| `vtex_api` | Catálogo público de VTEX ordenado por mayor descuento, de a 50; corta cuando una página entera queda bajo el 10 % | Sporting, Fila, IN Store, Champion, Asics |
| `vaypol` | JSON interno de Next.js de su sección de ofertas, por páginas | Vaypol |
| `zara` | Busca sola las secciones "Special prices" del menú (cambian de código cada temporada) | Zara |
| `mercadolibre` | Listado de la tienda oficial con filtro de descuento mínimo | Nike, Moov, O'Neill… en Mercado Libre |

**Lección aprendida:** antes de escribir selectores, mirá si la tienda tiene una API o JSON público (VTEX, Next.js, Zara). Es más rápido, trae talles y todas las fotos, y no se rompe cuando cambian el diseño. Ejemplo: en Sporting la sección "outlet" mostraba un solo precio (sin tachado) y el lector de tarjetas veía 0 % de descuento; la API de VTEX trae `ListPrice` y `Price` reales (hasta 69 % OFF).

**Diagnóstico de tiendas en 0:** cuando una página trae 0 tarjetas, el buscador registra el **título** de la página. Título "adidas" sin productos = bloqueo anti-robots; título normal = cambió el diseño o la dirección.

---

## 3. Producto final que lee la web (`ofertas_web.json`)

```json
{
  "id": "jordan-hombre-brooklyn",
  "nombre": "Remera Jordan Brooklyn Hombre",
  "marca": "Jordan",
  "categoria": "Remeras",                 // tipo de prenda
  "rubro": "indumentaria",                // calzado | indumentaria | accesorios
  "genero": "Hombre",                     // Hombre | Mujer | Unisex | Niños
  "categoria_principal": "Moda",          // Running | Training | Futbol | Moda | Otros deportes
  "imagen": "https://…/302-2705_1.jpg",
  "imagenes": ["https://…/302-2705_1.jpg", "https://…/IF0399-316-1.jpg", "https://…/IF0399-316-2.jpg"],
  "precio_min": 55999, "precio_max": 71999, "cant_tiendas": 3,
  "talles": ["M", "S"],
  "ofertas": [{
    "tienda": "in-store", "tienda_nombre": "IN Store",
    "producto_tienda": "Remera Jordan Brooklyn Hombre",
    "precio": 55999, "precio_lista": 69999, "off": 20, "precio_anterior": null,
    "talles_disponibles": ["M"], "talles_agotados": [],
    "url": "https://www.instoreweb.com.ar/…/p", "url_afiliado": "…", "patrocinado": false
  }],
  "patrocinado": false
}
```

Separación pública / interna: la web pública **nunca** recibe costos internos ni ganancias; esos datos quedan en `ofertas_interno.xlsx`, fuera de la web.

---

## 4. Reglas de precios y descuentos

- Se guardan solo ofertas con **10 % OFF o más** (`DESCUENTO_MINIMO = 10`) y menos de un máximo (para descartar errores de carga).
- Al leer precios del texto de una tarjeta se **descartan** las líneas de cuotas, envío, reintegros, "sin impuestos nacionales" y "ahorrás", y los montos menores a $4.000 (restos de cuotas).
- Formato argentino: `$ 80.000,00` → 80000. Punto = miles; coma = decimales.
- Precios atípicos (menos del 35 % o más de 3 veces la mediana de su tienda) se marcan para revisión.

## 5. Agrupar el mismo producto entre tiendas

`clave_modelo = marca | género | palabras del modelo (sin ruido, ordenadas)`. Dos ofertas con la misma clave son el mismo producto en distintas tiendas → una sola tarjeta con "Comparar 3 tiendas". Si dentro de una misma tienda se repite el nombre, se conserva una oferta.

## 6. Marcas

`detectar_marca()` busca la marca en el nombre (lista `MARCAS`, de la más larga a la más corta para que "New Balance" gane a "New") y alias (`levis → Levi's`, `atlet → Atlét`). Si no la encuentra: la marca de la tienda oficial (`TIENDA_MARCA`) o "Otras". Al sumar marcas nuevas (Lotto, Kamp, Olympikus, Atlét, Kickers, Reef…), los productos sin marca bajaron de 483 a 279.

---

## 7. Imágenes: reglas completas

### 7.1 Guardar el array completo
- Cada oferta guarda **todas** sus fotos (`imagenes`, hasta 20). La foto principal es `imagenes[0]`.
- Al agrupar entre tiendas, el producto junta las de todas (hasta 24), primero las de la más barata.
- ⚠️ Error real: el buscador juntaba varias fotos pero la web mostraba solo la primera; y había topes de 10 que cortaban fotos secundarias. Hoy el array viaja completo hasta la ficha.

### 7.2 De dónde se sacan
- Tarjetas con carga diferida: la foto real está en `data-src`, `data-srcset`, `srcset` o atributos propios (`big` en Digital Sport); `src` tiene un gif vacío. Se revisan **todos** esos atributos y se descartan los `data:`.
- Galerías dentro de la tarjeta: se juntan todas las `<img>` de la tarjeta.
- APIs (VTEX, Vaypol, Zara): se usan todas las imágenes del SKU disponible.
- Tamaño: se pide la versión grande cuando la URL lo permite (VTEX `-800-auto`, Digital Sport `-500x500`, Zara `w=750`).

### 7.3 Qué se descarta
| Se descarta | Cómo se detecta |
|---|---|
| Gif vacío / placeholder / spacer | `data:`, `.gif`, "placeholder", "blank", "spacer", "no-image" |
| Logos de marca, íconos, banderas, medios de pago, redes | Palabras en la ruta: `logo`, `icon`, `/brands/`, `/marcas/`, `flag`, `payment`, `whatsapp`… |
| SVG | Extensión `.svg` |
| Videos dentro de la galería | Se aceptan solo URLs de imagen (`.jpg/.png/.webp`) en las fuentes que mezclan |
| Duplicados exactos | Misma URL sin `?v=`; en VTEX, mismo id de archivo o mismo nombre de archivo |

⚠️ Error real (Digital Sport): la primera `<img>` de cada tarjeta era el **logo de la marca** (`/files/brands/…`). El buscador tomaba ese logo, el armado lo descartaba por ser logo, y el producto quedaba **sin foto** (205 de 216). Solución: saltear logos y tomar las fotos del producto que vienen después.

### 7.4 Productos sin foto válida
- No entran a la **portada** ni al carrusel (la curaduría exige foto).
- En el catálogo y el buscador siguen apareciendo (con "Sin foto" prolijo), porque el precio puede servir igual.
- En la web, si una URL falla al cargar, se oculta su miniatura y se usa la siguiente (ver ficha).

---

## 8. Talles

Se normalizan (`normalizar_talle`) y se separan en `talles_disponibles` y `talles_agotados`. Orden natural: letras XXS…3XL, números con coma decimal. Los talles se completan en una **segunda pasada** que abre la página de cada producto (máximo 250 por búsqueda, priorizando los de mayor descuento); lo que no se alcanzó a revisar conserva los datos de la búsqueda anterior.
