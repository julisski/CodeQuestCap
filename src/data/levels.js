export const LEVELS = [
  {
    id: 'village',
    name: 'BYTEWOOD VILLAGE',
    sky: 0x8bd8ef,
    ground: 0x39834a,
    accent: 0x75c654,
    length: 3000,
    spawn: 72,
    reward: 'syntaxFragment',
    platforms: [
      [300, 390, 120],
      [520, 330, 120],
      [780, 390, 160],
      [1060, 320, 150],
      [1320, 390, 130],
      [1610, 330, 150],
      [1930, 390, 160],
      [2240, 320, 150],
      [2540, 390, 170],
    ],
    gaps: [
      [430, 510],
      [950, 1030],
      [1460, 1570],
      [2110, 2220],
    ],
    blocks: [
      [590, 258],
      [1360, 318],
      [2290, 248],
    ],
    coinRows: [
      [210, 370, 4],
      [620, 300, 3],
      [1130, 290, 4],
      [1720, 300, 4],
      [2360, 290, 4],
    ],
    enemyXs: [700, 1220, 1840, 2480],
    checkpoint: 1610,
  },
  {
    id: 'peaks',
    name: 'PYTHON PEAKS',
    sky: 0x7289c8,
    ground: 0x586d83,
    accent: 0xb9d6e9,
    length: 3300,
    spawn: 70,
    reward: 'loopRune',
    platforms: [
      [290, 380, 120],
      [510, 310, 130],
      [790, 360, 150],
      [1100, 290, 140],
      [1400, 365, 140],
      [1710, 300, 130],
      [2010, 370, 150],
      [2320, 300, 140],
      [2630, 360, 180],
      [2940, 290, 150],
    ],
    gaps: [
      [420, 500],
      [950, 1080],
      [1580, 1690],
      [2190, 2300],
      [2840, 2930],
    ],
    blocks: [
      [560, 238],
      [1460, 292],
      [2380, 228],
    ],
    coinRows: [
      [320, 345, 3],
      [830, 325, 4],
      [1170, 255, 3],
      [1770, 265, 3],
      [2670, 325, 4],
    ],
    enemyXs: [720, 1330, 1940, 2740],
    checkpoint: 1760,
  },
  {
    id: 'docks',
    name: 'DATA DOCKS',
    sky: 0x4e9fc4,
    ground: 0x476e78,
    accent: 0x64c9ce,
    length: 3400,
    spawn: 70,
    reward: 'apiCompass',
    platforms: [
      [300, 370, 150],
      [560, 300, 130],
      [850, 360, 160],
      [1160, 290, 140],
      [1450, 370, 130],
      [1740, 310, 150],
      [2060, 370, 150],
      [2360, 290, 140],
      [2670, 350, 170],
      [3000, 290, 160],
    ],
    gaps: [
      [460, 550],
      [1010, 1140],
      [1580, 1710],
      [2210, 2330],
      [2860, 2980],
    ],
    blocks: [
      [610, 228],
      [1510, 278],
      [2420, 218],
    ],
    coinRows: [
      [330, 335, 4],
      [600, 265, 3],
      [900, 325, 4],
      [1800, 275, 4],
      [2730, 315, 4],
    ],
    enemyXs: [760, 1390, 1990, 2780],
    checkpoint: 1800,
  },
]

// A platform is [left, centerY, width]. Ground and ledges share the same drawing
// routine so that the visible trim always stops at the edge of a solid surface.
export const GROUND_Y = 448
export const LEDGE_HEIGHT = 24

export function groundSegments(level) {
  const segments = []
  let start = 0
  for (const [left, right] of level.gaps) {
    segments.push([start, left - start])
    start = right
  }
  segments.push([start, level.length - start])
  return segments
}
