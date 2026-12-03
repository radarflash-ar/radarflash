# 07 · Errores típicos de celular que ya corregimos (y cómo evitarlos desde el inicio)

Cada error de esta lista pasó de verdad en RadarFlash. Para cada uno: **síntoma → causa → solución → cómo prevenirlo**.

---

### 1. Lo "fijo" (sticky) dejó de quedarse fijo
- **Síntoma:** el header y la barra de orden se iban con el scroll, en celular y en PC.
- **Causa:** `html, body { overflow-x: hidden }` para evitar el scroll horizontal. `hidden` crea un contenedor de scroll y `position: sticky` deja de funcionar.
- **Solución:** `overflow-x: clip`.
- **Prevención:** nunca `overflow: hidden/auto/scroll` en un antepasado de algo `sticky`. Si necesitás cortar, `clip`.

### 2. Barra sticky que "no pega" en el catálogo
- **Síntoma:** la barra Orden + FILTROS se iba con el título.
- **Causa:** `sticky` solo se pega dentro de su padre, y el padre (`.results-head`) era corto.
- **Solución:** en celular, `.results-head { display: contents; }`.
- **Prevención:** ubicá las barras fijas como hijas directas del contenedor largo (la sección del listado), no dentro de bloques chicos.

### 3. Saltos y parpadeo al compactar el header
- **Síntoma (evitado de entrada):** al achicar un header `sticky` el contenido sube de golpe; cerca del límite, se agranda y achica en bucle.
- **Solución:** barra compacta aparte con `position: fixed` + `transform`, que no ocupa lugar en el flujo. Medido: 0 px de corrimiento.
- **Prevención:** no cambies el alto de algo que está en el flujo mientras el usuario scrollea.

### 4. Ícono de 3 rayas flotando fuera de lugar
- **Síntoma:** un ☰ aparecía arriba a la derecha, al lado del corazón.
- **Causa:** la barra compacta reutilizaba la clase `.burger`, que traía `grid-area: burger` de otra grilla.
- **Solución:** áreas con nombres propios en cada grilla (`mb-b`, `mb-l`…).
- **Prevención:** cuando reutilices una clase en otro contenedor, revisá qué propiedades de **posicionamiento** trae (`grid-area`, `order`, `position`).

### 5. Textos cortados en tarjetas de 2 columnas
- **Síntoma:** "Comparar precios en 2 tier…", "Ir a D…", "3 cuotas sin interés de $ …", "Stock en talles 13-14 años a…".
- **Solución:** versión larga y corta (`.t-larga` / `.t-corta`), botón principal a todo el ancho con texto genérico ("Ver oferta"), el monto siempre visible.
- **Prevención:** diseñá cada texto para el peor caso (tienda de nombre largo, talles con texto) y probá en 360 px.

### 6. Precio y "% OFF" cortados
- **Causa:** precio + tachado + % en una sola línea de 160 px.
- **Solución:** en celular, 2 líneas de alto fijo.
- **Prevención:** en tarjetas angostas, todo renglón con 3 o más datos va en 2 líneas fijas.

### 7. Tarjetas vecinas desparejas
- **Causa:** títulos de 1 vs 2 líneas, cuotas o promo bancaria presentes solo en algunas.
- **Solución:** `flex-col` + alturas fijas por bloque + espacios vacíos reservados + `margin-top: auto` en el pie.
- **Prevención:** cada dato opcional reserva su lugar o se limita en líneas (`line-clamp`).

### 8. Foto de la ficha que pisa lo de abajo
- **Causa:** altura fija + `max-height: 100%` + padding en % → con fotos verticales se pasa.
- **Solución:** recuadro con `aspect-ratio` + `overflow: hidden`; imagen `position: absolute; inset: 0; object-fit: contain; box-sizing: border-box`.
- **Prevención:** probá siempre con una foto vertical exagerada (600 × 1200).

### 9. El iPhone hace zoom al tocar el buscador
- **Causa:** `font-size` del input menor a 16 px.
- **Solución/prevención:** inputs y selects con 16 px o más.

### 10. El pie del panel de filtros quedaba escondido
- **Causa:** `100vh` en celular incluye la barra del navegador.
- **Solución:** `height: 100dvh` + `padding-bottom: env(safe-area-inset-bottom)`.

### 11. Texto del botón del panel más largo que el botón
- **Síntoma:** "Aplicar filtros · 2520 resultados" se salía en 360 px.
- **Solución:** "Ver 2.520 resultados" + `white-space: nowrap; text-overflow: ellipsis`.

### 12. Filtros duplicados que se desincronizaban (evitado)
- **Riesgo:** copiar el selector de banco dentro del panel = dos selectores con estados distintos.
- **Solución:** mover el mismo nodo del DOM entre la barra (PC) y el panel (celular).

### 13. Un "0" inútil en el contador de alertas
- **Solución:** `textContent = n || ''` y el globito solo se muestra si no está vacío (`b:not(:empty)`).

### 14. Datos con formatos raros que rompen el orden
- **Síntoma:** "Stock en talles 38 a 34,5" (orden al revés).
- **Causa:** `parseFloat("34,5")` devuelve 34.
- **Solución:** reemplazar la coma por punto antes de comparar.
- **Prevención:** normalizá números con coma decimal (formato argentino) en cualquier comparación.

---

## Rutina de prueba antes de publicar (la que usamos en cada cambio)

1. Abrir en **360, 375, 390 y 430 px** (modo celular del navegador, con "touch").
2. `document.documentElement.scrollWidth > innerWidth` → debe dar `false` en inicio, catálogo, ficha y con el panel de filtros abierto.
3. Medir alineación de tarjetas por fila (script de la guía 05).
4. Buscar textos que se salen de su tarjeta.
5. Deslizar de a poco y comprobar que lo fijo queda fijo y nada salta.
6. Abrir menú, panel de filtros y ficha; cerrar con ✕, Escape y tocando afuera.
7. Mirar la versión **PC (1366 px)** para confirmar que no cambió nada que no debía.
