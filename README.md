# Fortalezas de facción

Mockup 3D interactivo de los edificios de clan. Las cuatro facciones usan el mismo modelo; cambian las texturas, el banderín y el entorno. Ignis usa ese modelo derruido.

- `index.html`, `style.css`, `app.js`: la página publicada (`app.js` es el resultado de `npm run build`).
- `src/model.js`: la fortaleza compartida y su versión en ruinas.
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
