# Castillos de facción

Mockup 3D isométrico de los castillos de clan para el juego. Las cuatro facciones usan el mismo modelo, cada una sobre su microbioma; cambian las texturas, el banderín y el entorno. Ignis usa ese modelo derruido.

- `index.html`, `style.css`, `app.js`: la página publicada (`app.js` es el resultado de `npm run build`).
- `muralla/`: vista anexa, la muralla vista desde el suelo.
- `castillos/`: lo que descarga la vista isométrica: un modelo comprimido, una tira de texturas de 256 px y el banderín por facción. Se regenera con `npm run bake` (necesita Playwright con Chromium, y Python con Pillow).
- `tools/bake/model.js`: el castillo compartido y su versión en ruinas. `world.js`: el microbioma. `bake.js`: elimina los triángulos que no se ven desde la cámara isométrica.
- `src/`: el visor.
- `src/factions.js`: qué textura, luz y clima usa cada facción.
- `textures/`: texturas completas por facción; las usan la muralla y `npm run bake`. Se regeneran con `npm run textures` (Python con numpy y Pillow).
- `tools/estandarte/`: piezas originales de los banderines.

## Cambiar algo

```
npm install
npm run build
python3 -m http.server
```

Se puede enlazar una facción: `#silvanis`, `#borealis`, `#solaris`, `#ignis` o `#todas`.
