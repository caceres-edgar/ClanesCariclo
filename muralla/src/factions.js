// Solo datos: lo que cambia entre facciones es textura, clima y entorno.
export const FACTIONS = [
  {
    id: 'silvanis', name: 'Silvanis', biome: 'Bosque', emblem: 'Árbol', ui: '#c9c184',
    slots: { wall: 'wall', base: 'base', trim: 'beam', arch: 'beam', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#5b6a2c', amount: .55, low: .5, rough: 1, sharp: .5 },
    sky: { top: '#6595aa', horizon: '#d9dfcc', sun: '#fff0c8', cloud: .4 }, fog: ['#b9c4ad', .0085],
    sun: { color: '#ffe2ad', power: 5.2, dir: [-.62, .78, .62] }, hemi: ['#cfe0d0', '#4d4a30', .35], env: .42,
    ground: { size: 7, path: '#a58a68' }, exposure: 1.02,
  },
  {
    id: 'borealis', name: 'Borealis', biome: 'Tundra', emblem: 'Hielo', ui: '#a9d6ee',
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#eef5fb', amount: 1, low: .32, rough: .75, sharp: .28, at: .46 },
    sky: { top: '#3b76ad', horizon: '#dbe8f1', sun: '#ffffff', cloud: .6 }, fog: ['#cddbe6', .0105],
    sun: { color: '#fff1de', power: 3.7, dir: [.6, .62, .72] }, hemi: ['#cfe3f6', '#8b9cad', .3], env: .42,
    ground: { size: 9, path: '#a7a39f' }, exposure: .88,
  },
  {
    id: 'solaris', name: 'Solaris', biome: 'Desierto', emblem: 'Sol', ui: '#f0c06a',
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#d6a06c', amount: .6, low: .6, rough: 1, sharp: .5 },
    sky: { top: '#2f7fbe', horizon: '#f3e2c2', sun: '#fff3cf', cloud: .22 }, fog: ['#ecd2aa', .0085],
    sun: { color: '#ffe0ae', power: 4.9, dir: [.72, .7, .5] }, hemi: ['#d9e6ee', '#b87a4c', .35], env: .4,
    ground: { size: 9, path: '#dcb68c' }, exposure: .9,
  },
  {
    id: 'ignis', name: 'Ignis', biome: 'Ruinas', emblem: 'Fuego', ui: '#ff9350', ruin: true,
    slots: { wall: 'wall', base: 'base', trim: 'block', arch: 'block', beam: 'beam', plank: 'plank', roof: 'roof' },
    cover: { color: '#77706b', amount: .6, low: .65, rough: 1, sharp: .5 },
    sky: { top: '#4a4344', horizon: '#c98a5c', sun: '#ffb777', cloud: .55 }, fog: ['#94705a', .0125],
    sun: { color: '#ffb780', power: 4.2, dir: [.66, .52, .66] }, hemi: ['#c9a58e', '#3a2a24', .45], env: .7,
    ground: { size: 9, path: '#b3a79d' }, exposure: 1.05,
  },
];
