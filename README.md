# RadarFlash

Radar de ofertas de zapatillas e indumentaria deportiva en Argentina, con el precio final según tu banco o billetera.

- La web se publica en https://radarflash-ar.github.io/radarflash/
- La búsqueda de ofertas corre sola cada hora (pestaña Actions).
- Tiendas: `tiendas.json` · Afiliados, cupones y patrocinios: `tiendas_comercial.csv` · Promos bancarias: `promos_bancarias.json`.

## Sitio nuevo (diciembre 2026)

- La parte visible está en `web/` (index.html, assets/, promos_bancos.json). La versión anterior queda en `/anterior.html`.
- `armar_web.py` convierte `comparador.json` (el robot de cada hora) al formato del sitio nuevo: `ofertas_web.json` e `historial_precios.json`. Además suma los enlaces de afiliado y los cupones de `tiendas_comercial.csv`.
- Las promos bancarias reales por día se editan en `web/promos_bancos.json`.
