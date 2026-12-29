// Solo datos: lo que cambia entre facciones es textura, clima y entorno.
export const FACTIONS = [
  {
    id: 'silvanis', strata: ['#7a5a3a', '#5d442e', '#6f6a5c', '#4d4a42'], bg: ['#8fa27a', '#4c5c40'], name: 'Silvanis', biome: 'Bosque', emblem: 'Árbol', ui: '#c9c184',
    slots: { wall: 'wall', base: 'base', trim: 'beam', arch: 'beam', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#66742f', amount: .5, at: .98, low: .5, rough: 1, sharp: .5 },
    sky: { top: '#6595aa', horizon: '#d9dfcc', sun: '#fff0c8', cloud: .4 }, fog: '#b9c4ad',
    sun: { color: '#ffe2ad', power: 5.2, dir: [-.42, 1, .62] }, hemi: ['#cfe0d0', '#4d4a30', 1.12], env: 0.71,
    ground: { size: 7, path: '#a58a68' }, exposure: 1.1,
  },
  {
    id: 'borealis', strata: ['#e8f1f8', '#a9bccb', '#6f7c88', '#4a545e'], bg: ['#b9cfdf', '#6f8ea8'], name: 'Borealis', biome: 'Tundra', emblem: 'Hielo', ui: '#a9d6ee',
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#eef5fb', amount: .95, low: .32, rough: .75, sharp: .28, at: .7 },
    sky: { top: '#3b76ad', horizon: '#dbe8f1', sun: '#ffffff', cloud: .6 }, fog: '#cddbe6',
    sun: { color: '#fff1de', power: 3.7, dir: [-.45, .95, .6] }, hemi: ['#cfe3f6', '#8b9cad', 0.96], env: 0.71,
    ground: { size: 9, path: '#a7a39f' }, exposure: .88,
  },
  {
    id: 'solaris', strata: ['#d99c62', '#c47d49', '#a9653b', '#8a4f31'], bg: ['#edc78d', '#b87c4b'], name: 'Solaris', biome: 'Desierto', emblem: 'Sol', ui: '#f0c06a',
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#dcae7c', amount: .5, at: .98, low: .6, rough: 1, sharp: .5 },
    sky: { top: '#2f7fbe', horizon: '#f3e2c2', sun: '#fff3cf', cloud: .22 }, fog: '#ecd2aa',
    sun: { color: '#ffe0ae', power: 4.9, dir: [-.5, 1.05, .5] }, hemi: ['#d9e6ee', '#b87a4c', 1.12], env: 0.68,
    ground: { size: 9, path: '#dcb68c' }, exposure: .9,
  },
  {
    id: 'ignis', strata: ['#3b3330', '#2a2422', '#3d302a', '#1b1615'], bg: ['#7a4a36', '#2c1b17'], name: 'Ignis', biome: 'Ruinas', emblem: 'Fuego', ui: '#ff9350', ruin: true,
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#77706b', amount: .55, at: .9, low: .65, rough: 1, sharp: .5 },
    sky: { top: '#4a4344', horizon: '#c98a5c', sun: '#ffb777', cloud: .55 }, fog: '#94705a',
    sun: { color: '#ffd9ba', power: 4.2, dir: [-.5, .85, .62] }, hemi: ['#c9a58e', '#3a2a24', 1.44], env: 1.19,
    ground: { size: 9, path: '#d8cfc6' }, exposure: 1.75,
  },
];
