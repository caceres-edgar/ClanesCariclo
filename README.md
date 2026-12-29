# Castillos de facción

Mockup 3D isométrico de los castillos de clan para el juego. Las cuatro facciones usan el mismo modelo, cada una sobre su microbioma; cambian las texturas, el banderín y el entorno. Ignis usa ese modelo derruido.

- `index.html`, `style.css`, `app.js`: la página publicada (`app.js` es el resultado de `npm run build`).
- `muralla/`: vista anexa, la muralla vista desde el suelo.
- `src/model.js`: el castillo compartido y su versión en ruinas.
- `src/factions.js`: qué textura, luz y clima usa cada facción.
- `textures/`: texturas por facción. Se regeneran con `npm run textures` (Python con numpy y Pillow).
- `tools/estandarte/`: piezas originales de los banderines.

## Cambiar algo

```
npm install
npm run build
python3 -m http.server
```

Se puede enlazar una facción: `#silvanis`, `#borealis`, `#solaris`, `#ignis` o `#todas`.
