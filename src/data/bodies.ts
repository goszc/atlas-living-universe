import type { CelestialMeta, SectionMeta } from '../types';

export const BODIES: Record<string, CelestialMeta> = {
  star: {
    id: 'star',
    index: 1,
    name: 'VELA PRIME',
    type: 'MAIN-SEQUENCE STAR',
    designation: 'STELLAR ANCHOR',
    description:
      'A quiet furnace at the centre of the field. Every world here was once a breath of its fire — every shadow, a debt to its light.',
    distance: '0.00 AU',
    diameter: '1,392,700 KM',
    period: '4.6 GYR',
    signature: 'G2V · 5,778 K',
  },
  nyx: {
    id: 'nyx',
    index: 2,
    name: 'NYX',
    type: 'OBSIDIAN TERRESTRIAL',
    designation: 'INNER WITNESS',
    description:
      'A world split by seams of molten light. Its crust cooled long ago, yet something beneath it refuses to go quiet.',
    distance: '0.84 AU',
    diameter: '11,420 KM',
    period: '91.4 DAYS',
    signature: 'Fe-Si · 92 K',
  },
  thalassa: {
    id: 'thalassa',
    index: 3,
    name: 'THALASSA',
    type: 'OCEAN WORLD',
    designation: 'THE BLUE WITNESS',
    description:
      'An ocean without a shore. Storm systems drift across it like slow thoughts, lit from within by a chemistry we are only beginning to name.',
    distance: '1.62 AU',
    diameter: '15,740 KM',
    period: '187 DAYS',
    signature: 'H₂O · 288 K',
  },
  aurelia: {
    id: 'aurelia',
    index: 4,
    name: 'AURELIA',
    type: 'RINGED GAS GIANT',
    designation: 'THE OUTER WITNESS',
    description:
      'A patient giant wearing a disc of shattered ice. Its storms are older than the records we keep, and considerably larger.',
    distance: '3.41 AU',
    diameter: '128,460 KM',
    period: '12.4 YEARS',
    signature: 'H₂-He · 124 K',
  },
  vesper: {
    id: 'vesper',
    index: 5,
    name: 'VESPER-9',
    type: 'STELLAR-MASS SINGULARITY',
    designation: 'THE ABYSS',
    description:
      'Light arrives here already changed. What remains at the centre cannot be photographed, only inferred — a silence with a temperature.',
    distance: '2,640 LY',
    diameter: '38 KM',
    period: '—',
    signature: 'M ≃ 8.4 M☉',
  },
};

export const SECTIONS: SectionMeta[] = [
  {
    title: 'ORIGIN',
    subtitle: 'AT THE EDGE OF THE KNOWN',
    caption: 'Where observation begins.',
  },
  {
    title: 'THE STAR',
    subtitle: 'VELA PRIME · THE ANCHOR OF EVERYTHING',
    bodyId: 'star',
    caption: 'A furnace, four and a half billion years old.',
  },
  {
    title: 'THE NEBULA',
    subtitle: 'THE VEIL · A CRADLE OF STARS',
    caption: 'Cold dust, remembering light.',
  },
  {
    title: 'THE PILLARS',
    subtitle: 'A NURSERY OF NEW LIGHT',
    caption: 'Dust, learning how to become a star.',
  },
  {
    title: 'THE WORLDS',
    subtitle: 'THREE WITNESSES IN SILENT ORBIT',
    caption: 'Small fires at a respectful distance.',
  },
  {
    title: 'AURELIA',
    subtitle: 'RINGS OF ICE AND ANCIENT DUST',
    bodyId: 'aurelia',
    caption: 'A giant, wearing the debris of its own becoming.',
  },
  {
    title: 'THE ABYSS',
    subtitle: 'WHERE LIGHT FORGETS ITS WAY',
    bodyId: 'vesper',
    caption: 'The far edge of the measurable.',
  },
  {
    title: 'EPILOGUE',
    subtitle: 'THE UNIVERSE CONTINUES WITHOUT US',
    caption: 'And still, it expands.',
  },
];
