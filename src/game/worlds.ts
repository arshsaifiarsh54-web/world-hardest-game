import type { TextureKind, WorldTheme } from './types';

interface WorldSeedSpec {
  name: string;
  materialLabel: string;
  texture: TextureKind;
  backdropTop: string;
  backdropBottom: string;
  boardFrame: string;
  boardFrameHighlight: string;
  wallTop: string;
  wallSide: string;
  wallEdge: string;
  tileA: string;
  tileB: string;
  safeStartBg: string;
  safeStartAccent: string;
  safeGoalBg: string;
  safeGoalAccent: string;
  checkpointBg: string;
  checkpointAccent: string;
  orbCore: string;
  orbMid: string;
  orbDark: string;
  orbRim: string;
  coinFill: string;
  coinHighlight: string;
  coinEdge: string;
  lightTint: string;
  playerAccent: string;
}

const WORLD_SPECS: WorldSeedSpec[] = [
  // 1-10: Classic Architectural Stone & Metals
  {
    name: 'Carrara Lab',
    materialLabel: 'Honed marble & slate',
    texture: 'marble',
    backdropTop: '#161920', backdropBottom: '#0c0e12',
    boardFrame: '#8c949e', boardFrameHighlight: '#c7ced6',
    wallTop: '#242934', wallSide: '#14171f', wallEdge: '#475061',
    tileA: '#eceef2', tileB: '#cbd2dc',
    safeStartBg: '#b8ebd0', safeStartAccent: '#1c8c57',
    safeGoalBg: '#9ee8be', safeGoalAccent: '#117a46',
    checkpointBg: '#cdece0', checkpointAccent: '#26947a',
    orbCore: '#60a5fa', orbMid: '#1d4ed8', orbDark: '#0b1e5e', orbRim: '#bae6fd',
    coinFill: '#f5b82e', coinHighlight: '#fff1a6', coinEdge: '#9e6b05',
    lightTint: 'rgba(255,255,255,0.16)', playerAccent: '#d6333d',
  },
  {
    name: 'Slate Foundry',
    materialLabel: 'Quarry slate & iron',
    texture: 'slate',
    backdropTop: '#14171c', backdropBottom: '#0a0c10',
    boardFrame: '#5f6873', boardFrameHighlight: '#96a1ad',
    wallTop: '#2c323b', wallSide: '#181c22', wallEdge: '#525b6a',
    tileA: '#d4d9e0', tileB: '#aab3bf',
    safeStartBg: '#a6dfc7', safeStartAccent: '#177554',
    safeGoalBg: '#91d8b5', safeGoalAccent: '#0f6a47',
    checkpointBg: '#bddfd4', checkpointAccent: '#287a6b',
    orbCore: '#5b9eff', orbMid: '#1641b8', orbDark: '#081847', orbRim: '#a9d6ff',
    coinFill: '#ebb12d', coinHighlight: '#ffe896', coinEdge: '#8a5d04',
    lightTint: 'rgba(218,229,245,0.13)', playerAccent: '#e03941',
  },
  {
    name: 'Kyoto Cedar Hall',
    materialLabel: 'Hinoki timber & stone',
    texture: 'wood',
    backdropTop: '#1c1612', backdropBottom: '#0e0b08',
    boardFrame: '#7a593d', boardFrameHighlight: '#b08b6a',
    wallTop: '#36271c', wallSide: '#1f1610', wallEdge: '#664d38',
    tileA: '#ede4d5', tileB: '#d1c2ab',
    safeStartBg: '#bedcb8', safeStartAccent: '#2d7a47',
    safeGoalBg: '#a6d49f', safeGoalAccent: '#1e6e3a',
    checkpointBg: '#d4dfc0', checkpointAccent: '#4b7a3d',
    orbCore: '#609ef0', orbMid: '#1a4999', orbDark: '#0b224a', orbRim: '#bfdfff',
    coinFill: '#e8ac2b', coinHighlight: '#ffea9d', coinEdge: '#8c5a06',
    lightTint: 'rgba(255,236,204,0.15)', playerAccent: '#c92f2f',
  },
  {
    name: 'Nordic Glacier Vault',
    materialLabel: 'Frosted quartz & ice',
    texture: 'ice',
    backdropTop: '#0f1821', backdropBottom: '#070c12',
    boardFrame: '#6a879e', boardFrameHighlight: '#b5d0e6',
    wallTop: '#1c2b38', wallSide: '#0f1922', wallEdge: '#436078',
    tileA: '#e4f0f8', tileB: '#bfd6e6',
    safeStartBg: '#b3efe2', safeStartAccent: '#0d7d6e',
    safeGoalBg: '#99e6d3', safeGoalAccent: '#0a6d60',
    checkpointBg: '#c5ebe8', checkpointAccent: '#1c8080',
    orbCore: '#60b8ff', orbMid: '#0e52ba', orbDark: '#072259', orbRim: '#d4f1ff',
    coinFill: '#f2b830', coinHighlight: '#fff0ad', coinEdge: '#996606',
    lightTint: 'rgba(210,238,255,0.18)', playerAccent: '#d93246',
  },
  {
    name: 'Sandstone Citadel',
    materialLabel: 'Hewn sandstone & bronze',
    texture: 'sandstone',
    backdropTop: '#1d1711', backdropBottom: '#0f0b08',
    boardFrame: '#8c6f4b', boardFrameHighlight: '#c7aa81',
    wallTop: '#3d2e20', wallSide: '#241a12', wallEdge: '#73593e',
    tileA: '#f0e3cf', tileB: '#d6c1a3',
    safeStartBg: '#bde3c5', safeStartAccent: '#227a48',
    safeGoalBg: '#a4dba9', safeGoalAccent: '#166e3a',
    checkpointBg: '#d2e6c8', checkpointAccent: '#3e7d47',
    orbCore: '#5c93f5', orbMid: '#183ea8', orbDark: '#091b54', orbRim: '#bed8ff',
    coinFill: '#f0b128', coinHighlight: '#ffea99', coinEdge: '#8a5904',
    lightTint: 'rgba(255,228,184,0.16)', playerAccent: '#cf2d35',
  },
  {
    name: 'Brass Clockwork',
    materialLabel: 'Brushed brass & walnut',
    texture: 'brass',
    backdropTop: '#19140e', backdropBottom: '#0c0906',
    boardFrame: '#9c7d3c', boardFrameHighlight: '#dec07c',
    wallTop: '#2e2418', wallSide: '#1a140d', wallEdge: '#6e5735',
    tileA: '#e8e0cf', tileB: '#c9bd9e',
    safeStartBg: '#b8dfbf', safeStartAccent: '#1f7a49',
    safeGoalBg: '#9ed4aa', safeGoalAccent: '#14693b',
    checkpointBg: '#cde0bd', checkpointAccent: '#3b7a44',
    orbCore: '#5a94ff', orbMid: '#1740b5', orbDark: '#081a52', orbRim: '#b5d6ff',
    coinFill: '#f7c134', coinHighlight: '#fff4b8', coinEdge: '#915f03',
    lightTint: 'rgba(255,226,158,0.15)', playerAccent: '#cf2937',
  },
  {
    name: 'Basalt Caldera',
    materialLabel: 'Volcanic basalt & ember',
    texture: 'basalt',
    backdropTop: '#181212', backdropBottom: '#0b0808',
    boardFrame: '#574c4c', boardFrameHighlight: '#8c7a78',
    wallTop: '#241e1f', wallSide: '#141011', wallEdge: '#544342',
    tileA: '#cfc8c7', tileB: '#9e9594',
    safeStartBg: '#a6dec2', safeStartAccent: '#1a7a51',
    safeGoalBg: '#8cd4ad', safeGoalAccent: '#0f6a3f',
    checkpointBg: '#bedfd0', checkpointAccent: '#257d62',
    orbCore: '#609ef7', orbMid: '#1a49b5', orbDark: '#0a1e4d', orbRim: '#bad9ff',
    coinFill: '#f5b324', coinHighlight: '#ffea94', coinEdge: '#945c02',
    lightTint: 'rgba(255,214,194,0.12)', playerAccent: '#e63939',
  },
  {
    name: 'Jade Courtyard',
    materialLabel: 'Imperial jade & travertine',
    texture: 'jade',
    backdropTop: '#0f1916', backdropBottom: '#070d0b',
    boardFrame: '#4d7366', boardFrameHighlight: '#8db3a5',
    wallTop: '#1b2b26', wallSide: '#101a16', wallEdge: '#3e6155',
    tileA: '#e4ede9', tileB: '#bed1c8',
    safeStartBg: '#b8f0d4', safeStartAccent: '#138252',
    safeGoalBg: '#99e6be', safeGoalAccent: '#0b6e42',
    checkpointBg: '#cdece0', checkpointAccent: '#1f8569',
    orbCore: '#5c9bff', orbMid: '#1646ba', orbDark: '#081b52', orbRim: '#b5dcff',
    coinFill: '#f2b82e', coinHighlight: '#fff1ad', coinEdge: '#916004',
    lightTint: 'rgba(212,247,232,0.14)', playerAccent: '#d6333d',
  },
  {
    name: 'Copper Refinery',
    materialLabel: 'Burnished copper & steel',
    texture: 'copper',
    backdropTop: '#1a1210', backdropBottom: '#0d0807',
    boardFrame: '#915c42', boardFrameHighlight: '#cf9372',
    wallTop: '#33221c', wallSide: '#1c1310', wallEdge: '#6e4a38',
    tileA: '#e8dfd8', tileB: '#c9b8ac',
    safeStartBg: '#b4e0c8', safeStartAccent: '#19784e',
    safeGoalBg: '#9bd6b5', safeGoalAccent: '#106940',
    checkpointBg: '#cae0d0', checkpointAccent: '#287a59',
    orbCore: '#5ba0ff', orbMid: '#1648bd', orbDark: '#081b54', orbRim: '#b8dbff',
    coinFill: '#f7c136', coinHighlight: '#fff2b0', coinEdge: '#915c03',
    lightTint: 'rgba(255,214,186,0.14)', playerAccent: '#d12c37',
  },
  {
    name: 'Limestone Cloister',
    materialLabel: 'Roman travertine & ashlar',
    texture: 'travertine',
    backdropTop: '#1a1916', backdropBottom: '#0d0c0a',
    boardFrame: '#8f897d', boardFrameHighlight: '#c9c3b6',
    wallTop: '#33302b', wallSide: '#1e1c18', wallEdge: '#666055',
    tileA: '#f2efe9', tileB: '#d6d0c4',
    safeStartBg: '#bde6c8', safeStartAccent: '#1f804c',
    safeGoalBg: '#a3deb3', safeGoalAccent: '#126e3c',
    checkpointBg: '#d0e8d4', checkpointAccent: '#30805c',
    orbCore: '#5c93f7', orbMid: '#1941b0', orbDark: '#081b54', orbRim: '#b8d6ff',
    coinFill: '#f0b62b', coinHighlight: '#ffefa3', coinEdge: '#8f6004',
    lightTint: 'rgba(255,250,235,0.15)', playerAccent: '#d4313c',
  },
];

// Additional 40 distinct world names paired with nuanced real-world palettes
const EXTRA_WORLD_TITLES: Array<{
  name: string;
  materialLabel: string;
  texture: TextureKind;
  hue: number;
  sat: number;
  warm: boolean;
}> = [
  { name: 'Alpine Granite', materialLabel: 'Flamed granite & zinc', texture: 'slate', hue: 215, sat: 10, warm: false },
  { name: 'Venetian Terrazzo', materialLabel: 'Aggregated marble chip', texture: 'marble', hue: 32, sat: 14, warm: true },
  { name: 'Saffron Quarry', materialLabel: 'Ochre limestone & brass', texture: 'sandstone', hue: 40, sat: 28, warm: true },
  { name: 'Monsoon Veranda', materialLabel: 'Teak & blue limestone', texture: 'wood', hue: 198, sat: 16, warm: false },
  { name: 'Cobalt Foundry', materialLabel: 'Blued steel & chrome', texture: 'slate', hue: 222, sat: 22, warm: false },
  { name: 'Ivory Conservatory', materialLabel: 'Alabaster & pewter', texture: 'marble', hue: 42, sat: 12, warm: true },
  { name: 'Patina Arcade', materialLabel: 'Verdigris bronze & slate', texture: 'copper', hue: 164, sat: 18, warm: false },
  { name: 'Obsidian Gallery', materialLabel: 'Honed basalt & silver', texture: 'basalt', hue: 230, sat: 8, warm: false },
  { name: 'Tuscan Villa', materialLabel: 'Warm travertine & oak', texture: 'travertine', hue: 28, sat: 22, warm: true },
  { name: 'Arctic Research', materialLabel: 'Frosted glass & aluminum', texture: 'ice', hue: 204, sat: 24, warm: false },
  { name: 'Sienna Rampart', materialLabel: 'Burnt clay & iron', texture: 'sandstone', hue: 18, sat: 26, warm: true },
  { name: 'Graphite Annex', materialLabel: 'Carbon slate & nickel', texture: 'slate', hue: 220, sat: 6, warm: false },
  { name: 'Celadon Atrium', materialLabel: 'Glazed celadon & stone', texture: 'jade', hue: 158, sat: 18, warm: false },
  { name: 'Gilded Vault', materialLabel: 'Brushed gilt & onyx', texture: 'brass', hue: 44, sat: 28, warm: true },
  { name: 'Walnut Library', materialLabel: 'Dark walnut & ivory', texture: 'wood', hue: 24, sat: 20, warm: true },
  { name: 'Fjord Pier', materialLabel: 'Weathered pine & slate', texture: 'ice', hue: 208, sat: 18, warm: false },
  { name: 'Cinder Keep', materialLabel: 'Volcanic ash & bronze', texture: 'basalt', hue: 12, sat: 12, warm: true },
  { name: 'Emerald Cloister', materialLabel: 'Malachite inlay & marble', texture: 'jade', hue: 150, sat: 20, warm: false },
  { name: 'Pewter Mill', materialLabel: 'Cast pewter & limestone', texture: 'travertine', hue: 210, sat: 8, warm: false },
  { name: 'Amber Pavilion', materialLabel: 'Honey sandstone & copper', texture: 'copper', hue: 34, sat: 26, warm: true },
  { name: 'Glacier Ridge', materialLabel: 'Packed snow & titanium', texture: 'ice', hue: 200, sat: 22, warm: false },
  { name: 'Mahogany Exchange', materialLabel: 'Polish mahogany & brass', texture: 'wood', hue: 14, sat: 24, warm: true },
  { name: 'Porphyry Hall', materialLabel: 'Imperial porphyry & gold', texture: 'marble', hue: 345, sat: 14, warm: true },
  { name: 'Bauxite Works', materialLabel: 'Raw ore & galvanized steel', texture: 'copper', hue: 22, sat: 20, warm: true },
  { name: 'Dolomite Terrace', materialLabel: 'Pale dolomite & moss', texture: 'travertine', hue: 48, sat: 10, warm: true },
  { name: 'Titanium Hangar', materialLabel: 'Milled alloy & slate', texture: 'slate', hue: 214, sat: 14, warm: false },
  { name: 'Serpentine Basin', materialLabel: 'Green serpentine & pearl', texture: 'jade', hue: 162, sat: 16, warm: false },
  { name: 'Bronze Foundry', materialLabel: 'Silicon bronze & oak', texture: 'brass', hue: 36, sat: 24, warm: true },
  { name: 'Quartzite Peak', materialLabel: 'Crisp quartz & granite', texture: 'ice', hue: 196, sat: 16, warm: false },
  { name: 'Umber Citadel', materialLabel: 'Raw umber & iron', texture: 'sandstone', hue: 26, sat: 22, warm: true },
  { name: 'Noir Marble', materialLabel: 'Nero Marquina & chrome', texture: 'basalt', hue: 240, sat: 6, warm: false },
  { name: 'Ochre Bastion', materialLabel: 'Weathered ochre & stone', texture: 'travertine', hue: 38, sat: 24, warm: true },
  { name: 'Verdant Foundry', materialLabel: 'Olive slate & copper', texture: 'jade', hue: 120, sat: 10, warm: false },
  { name: 'Tungsten Lab', materialLabel: 'Sintered metal & glass', texture: 'slate', hue: 218, sat: 12, warm: false },
  { name: 'Rose Travertine', materialLabel: 'Blush stone & bronze', texture: 'marble', hue: 10, sat: 16, warm: true },
  { name: 'Storm Breakwater', materialLabel: 'Wet basalt & steel', texture: 'basalt', hue: 206, sat: 14, warm: false },
  { name: 'Chronos Chamber', materialLabel: 'Machined brass & slate', texture: 'brass', hue: 42, sat: 22, warm: true },
  { name: 'Glacial Sanctum', materialLabel: 'Blue ice & marble', texture: 'ice', hue: 202, sat: 28, warm: false },
  { name: 'Sovereign Copper', materialLabel: 'Aged copper & onyx', texture: 'copper', hue: 20, sat: 28, warm: true },
  { name: 'Obsidian Sovereign', materialLabel: 'Black marble & gold', texture: 'basalt', hue: 225, sat: 10, warm: false },
];

function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360}, ${Math.max(0, Math.min(100, s))}%, ${Math.max(0, Math.min(100, l))}%)`;
}

function buildWorldTheme(id: number, spec: WorldSeedSpec): WorldTheme {
  return {
    id,
    name: spec.name,
    materialLabel: spec.materialLabel,
    texture: spec.texture,
    backdropTop: spec.backdropTop,
    backdropBottom: spec.backdropBottom,
    boardFrame: spec.boardFrame,
    boardFrameHighlight: spec.boardFrameHighlight,
    wallTop: spec.wallTop,
    wallSide: spec.wallSide,
    wallEdge: spec.wallEdge,
    tileA: spec.tileA,
    tileB: spec.tileB,
    tileGroove: 'rgba(15, 18, 24, 0.14)',
    safeStartBg: spec.safeStartBg,
    safeStartAccent: spec.safeStartAccent,
    safeGoalBg: spec.safeGoalBg,
    safeGoalAccent: spec.safeGoalAccent,
    checkpointBg: spec.checkpointBg,
    checkpointAccent: spec.checkpointAccent,
    orbCore: spec.orbCore,
    orbMid: spec.orbMid,
    orbDark: spec.orbDark,
    orbRim: spec.orbRim,
    coinFill: spec.coinFill,
    coinHighlight: spec.coinHighlight,
    coinEdge: spec.coinEdge,
    trackColor: 'rgba(15, 22, 34, 0.16)',
    lightTint: spec.lightTint,
    playerAccent: spec.playerAccent,
  };
}

export const WORLDS: WorldTheme[] = [
  ...WORLD_SPECS.map((s, idx) => buildWorldTheme(idx + 1, s)),
  ...EXTRA_WORLD_TITLES.map((ext, idx) => {
    const id = idx + 11;
    const h = ext.hue;
    const s = ext.sat;
    const isFinal = id === 50;
    const orbHue = ext.warm ? 218 : 212 + ((idx * 7) % 18) - 9;
    return buildWorldTheme(id, {
      name: ext.name,
      materialLabel: ext.materialLabel,
      texture: ext.texture,
      backdropTop: hsl(h, Math.min(20, s), isFinal ? 9 : 11),
      backdropBottom: hsl(h, Math.min(18, s), 5),
      boardFrame: isFinal ? '#b89448' : hsl(h, Math.min(34, s + 8), 46),
      boardFrameHighlight: isFinal ? '#f0d68a' : hsl(h, Math.min(30, s + 6), 72),
      wallTop: hsl(h, Math.min(24, s + 4), isFinal ? 13 : 19),
      wallSide: hsl(h, Math.min(22, s + 4), isFinal ? 7 : 11),
      wallEdge: isFinal ? '#8f7235' : hsl(h, Math.min(24, s + 6), 34),
      tileA: isFinal ? '#dfd9ce' : hsl(h, Math.min(18, s), 92),
      tileB: isFinal ? '#b8b0a2' : hsl(h, Math.min(22, s + 4), 79),
      safeStartBg: hsl(146, 48, 80),
      safeStartAccent: hsl(148, 62, 30),
      safeGoalBg: hsl(148, 54, 73),
      safeGoalAccent: hsl(150, 66, 26),
      checkpointBg: hsl(160, 42, 82),
      checkpointAccent: hsl(162, 54, 32),
      orbCore: hsl(orbHue, 92, 68),
      orbMid: hsl(orbHue, 80, 44),
      orbDark: hsl(orbHue, 84, 18),
      orbRim: hsl(orbHue, 96, 86),
      coinFill: '#f2b82e',
      coinHighlight: '#fff1ad',
      coinEdge: '#8f5d04',
      lightTint: ext.warm ? 'rgba(255,236,204,0.14)' : 'rgba(218,236,255,0.15)',
      playerAccent: '#d6333d',
    });
  }),
];

export function getWorldById(worldId: number): WorldTheme {
  const clamped = Math.max(1, Math.min(WORLDS.length, Math.floor(worldId)));
  return WORLDS[clamped - 1];
}

export function getWorldIdForLevel(levelNumber: number): number {
  const safe = Math.max(1, Math.floor(levelNumber) || 1);
  return (Math.floor((safe - 1) / 20) % WORLDS.length) + 1;
}

export function getStageInWorld(levelNumber: number): number {
  const safe = Math.max(1, Math.floor(levelNumber) || 1);
  return ((safe - 1) % 20) + 1;
}
