import { C } from './palette'

/**
 * A pixel-art sprite: one string per row, one character per pixel.
 * Characters missing from the palette (e.g. '.') are transparent.
 */
export interface Sprite {
  readonly rows: readonly string[]
  readonly palette: Readonly<Record<string, string>>
}

/** Merges each row's runs of equal pixels into one SVG path per colour. */
export function spritePaths(sprite: Sprite): Array<[color: string, d: string]> {
  const byColor = new Map<string, string>()
  sprite.rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      const color = sprite.palette[ch]
      let end = x + 1
      while (end < row.length && row[end] === ch) end++
      if (color) byColor.set(color, `${byColor.get(color) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`)
      x = end
    }
  })
  return [...byColor]
}

/* ---------------- hearts ---------------- */

// 9 x 8, P = body, h = shine, s = shade
const HEART_FULL = [
  '.PP...PP.',
  'PhhP.PPPP',
  'PhPPPPPPP',
  'PPPPPPPPs',
  '.PPPPPPs.',
  '..PPPPs..',
  '...PPs...',
  '....s....',
]

// 7 x 6
const HEART_MINI = ['.PP.PP.', 'PhPPPPP', 'PPPPPPP', '.PPPPP.', '..PPP..', '...P...']

const HEART_TONES = {
  pink: { P: C.pink, h: C.blush, s: C.pinkDark },
  gold: { P: C.gold, h: C.goldLight, s: C.goldDark },
  blush: { P: C.blush, h: C.cream, s: C.pinkLight },
  cream: { P: C.cream, h: '#ffffff', s: C.blush },
  dim: { P: C.wine600, h: C.wine600, s: C.wine700 },
} as const

export type HeartTone = keyof typeof HEART_TONES
export type HeartVariant = 'full' | 'mini'

const heartSet = (rows: readonly string[]): Record<HeartTone, Sprite> => ({
  pink: { rows, palette: HEART_TONES.pink },
  gold: { rows, palette: HEART_TONES.gold },
  blush: { rows, palette: HEART_TONES.blush },
  cream: { rows, palette: HEART_TONES.cream },
  dim: { rows, palette: HEART_TONES.dim },
})

export const HEARTS: Record<HeartVariant, Record<HeartTone, Sprite>> = {
  full: heartSet(HEART_FULL),
  mini: heartSet(HEART_MINI),
}

/* ---------------- placeholder avatar (16 x 16), with moods ---------------- */

// rows from the Q2 concept board (reference/q2-common.js)
const AVATAR_PALETTE = {
  H: '#2a0f1f',
  S: '#f2c4a0',
  s: '#d99c7a',
  E: C.wine950,
  w: '#ffffff',
  B: '#f59a9a',
  M: '#7a1f3d',
  T: C.pink,
  K: '#ff4d6d', // heart eyes
  L: '#6ec6ff', // tears
  R: C.pinkLight, // flushed cheeks
}

const AVATAR_ROWS = {
  // short spiky hair, ears, a grin and a pink tee
  smile: [
    '................',
    '.....H.HH.H.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHSSSSSSSHHH..',
    '..HSSSSSSSSSSH..',
    '.SSSwESSSSwESSS.',
    '.SSSEESSSSEESSS.',
    '..SBSSSSSSSSBS..',
    '..SSSSMSSMSSSS..',
    '...SSSSMMSSSS...',
    '....sSSSSSSs....',
    '.....sSSSSs.....',
    '..TTTTTSSTTTTT..',
    '.TTTTTTTTTTTTTT.',
  ],
  smug: [
    '................',
    '.....H.HH.H.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHSSSSSSSHHH..',
    '..HSSEESSSSEESH.',
    '..HSSSSSSSSSSH..',
    '.SSSwESSSSwESSS.',
    '.SSSEESSSSEESSS.',
    '..SBSSSSSSMSBS..',
    '...SSSSSMMSSS...',
    '....sSSSSSSs....',
    '.....sSSSSs.....',
    '..TTTTTSSTTTTT..',
    '.TTTTTTTTTTTTTT.',
  ],
  love: [
    '................',
    '.....H.HH.H.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHSSSSSSSHHH..',
    '..HSSSSSSSSSSH..',
    '.SSSKKSKKSKKSSSS',
    '.SSSKKSKKSKKSSSS',
    '..SKSSSSSSSSKS..',
    '..SRSSMSSMSSR...',
    '...SSSSMMSSSS...',
    '....sSSSSSSs....',
    '.....sSSSSs.....',
    '..TTTTTSSTTTTT..',
    '.TTTTTTTTTTTTTT.',
  ],
  sulk: [
    '................',
    '.....H.HH.H.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHSSSSSSSHHH..',
    '..HSSSSSSSSSSH..',
    '.SSSSESSSSESSSS.',
    '.SSSwESSSSwESSS.',
    '..SSSSSSSSSSSS..',
    '..SSSSSSSSSSSS..',
    '...SSSMMMMSS....',
    '....sSSSSSSs....',
    '.....sSSSSs.....',
    '..TTTTTSSTTTTT..',
    '.TTTTTTTTTTTTTT.',
  ],
  cry: [
    '................',
    '.....H.HH.H.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHSSSSSSSHHH..',
    '..HSSSSSSSSSSH..',
    '.SSSSESSSSESSSS.',
    '.SSSwESSSSwESSS.',
    '..SSLSSSSSSLSS..',
    '..SSSSSSSSSSSS..',
    '...SSSMMMMSS....',
    '....sSSSSSSs....',
    '.....sSSSSs.....',
    '..TTTTTSSTTTTT..',
    '.TTTTTTTTTTTTTT.',
  ],
} as const

export type AvatarMood = keyof typeof AVATAR_ROWS

const avatarSprite = (mood: AvatarMood): Sprite => ({ rows: AVATAR_ROWS[mood], palette: AVATAR_PALETTE })

export const AVATAR_MOODS: Record<AvatarMood, Sprite> = {
  smile: avatarSprite('smile'),
  smug: avatarSprite('smug'),
  love: avatarSprite('love'),
  sulk: avatarSprite('sulk'),
  cry: avatarSprite('cry'),
}

export const AVATAR: Sprite = AVATAR_MOODS.smile

/* ---------------- coin (8 x 8) ---------------- */

export const COIN_ROWS = ['..GGGG..', '.GhhGGD.', 'GhhGGGGD', 'GhGGGGGD', 'GhGGGGGD', 'GhGGGGGD', '.GGGGGD.', '..GDDD..']
export const COIN_PALETTE = { G: C.gold, h: C.goldLight, D: C.goldDark }
export const COIN: Sprite = { rows: COIN_ROWS, palette: COIN_PALETTE }

/* ---------------- trophy with heart (16 x 15) ---------------- */

export const TROPHY: Sprite = {
  rows: [
    '...GGGGGGGGGG...',
    'GGGhGGGGGGGGdGGG',
    'G..hGPPGPPGGd..G',
    'G..hPqPPPPPGd..G',
    'G..hPPPPPPPGd..G',
    'GGGhGPPPPPGGdGGG',
    '...hGGPPPGGGd...',
    '....hGGPGGGd....',
    '.....hGGGGd.....',
    '.......Gd.......',
    '.......Gd.......',
    '.....GGGGGd.....',
    '....BBBBBBBB....',
    '....BYYYYYYB....',
    '....BBBBBBBB....',
  ],
  palette: {
    G: C.gold,
    h: C.goldLight,
    d: C.goldDark,
    P: C.pink,
    q: C.blush,
    B: C.wine600,
    Y: C.gold,
  },
}

/* ---------------- small UI glyphs ---------------- */

const SPEAKER_BODY = { S: C.cream }

export const SPEAKER_ON: Sprite = {
  rows: [
    '....S......',
    '...SS...W..',
    'SSSSS.W..W.',
    'SSSSS..W.W.',
    'SSSSS..W.W.',
    'SSSSS.W..W.',
    '...SS...W..',
    '....S......',
  ],
  palette: { ...SPEAKER_BODY, W: C.gold },
}

export const SPEAKER_OFF: Sprite = {
  rows: [
    '....S......',
    '...SS......',
    'SSSSS.X..X.',
    'SSSSS..XX..',
    'SSSSS..XX..',
    'SSSSS.X..X.',
    '...SS......',
    '....S......',
  ],
  palette: { ...SPEAKER_BODY, X: C.pink },
}

export const CLOSE_X: Sprite = {
  rows: ['X.....X', '.X...X.', '..X.X..', '...X...', '..X.X..', '.X...X.', 'X.....X'],
  palette: { X: C.wine950 },
}

export const ARROW_RIGHT: Sprite = {
  rows: ['X...', 'XX..', 'XXX.', 'XXXX', 'XXX.', 'XX..', 'X...'],
  palette: { X: C.gold },
}

export const ARROW_DOWN: Sprite = {
  rows: ['XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  palette: { X: C.gold },
}

export const ARROW_UP: Sprite = { rows: [...ARROW_DOWN.rows].reverse(), palette: ARROW_DOWN.palette }

export const STAR: Sprite = {
  rows: ['..X..', '..X..', 'XXXXX', '.XXX.', '.X.X.'],
  palette: { X: C.gold },
}

export const WARNING: Sprite = {
  rows: ['...X...', '..XXX..', '..X.X..', '.XX.XX.', '.XXXXX.', 'XXX.XXX', 'XXXXXXX'],
  palette: { X: C.wine950 },
}

/* ---------------- Q3 date map (rows and colours from reference/q3-common.js) ---------------- */

const MAP_PALETTE = {
  S: C.blush, // steam, gift shine
  C: C.cream,
  D: '#d9c3b0', // bamboo basket, momo pleats
  W: '#7a3b1e', // suitcase straps, basket weave, clapper stripes
  P: C.pink,
  K: C.wine950,
  M: '#6b4a60', // mountain
  m: C.lilac, // snow
  T: '#3f8f4a', // trees
  L: '#3a7bd5', // water
  h: C.blush, // headlights
  R: C.gold, // car body
}

const mapSprite = (rows: readonly string[]): Sprite => ({ rows, palette: MAP_PALETTE })

/** 12 x 12: a gold suitcase with a heart sticker (travel together) */
export const SUITCASE = mapSprite([
  '....KKKK....',
  '....K..K....',
  '.KKKKKKKKKK.',
  'KRRWRRRRWRRK',
  'KRRWRPRPWRRK',
  'KRRWRPPPWRRK',
  'KRRWRRPRWRRK',
  'KRRWRRRRWRRK',
  'KRRWRRRRWRRK',
  'KRRWRRRRWRRK',
  '.KKKKKKKKKK.',
  '.KK......KK.',
])

/** 12 x 12: steaming momos in a bamboo basket (Majnu ka Tila) */
export const MOMOS = mapSprite([
  '...S....S...',
  '....S....S..',
  '...S....S...',
  '............',
  '..CCC...CCC.',
  '.CDCDC.CDCDC',
  '.CCCCC.CCCCC',
  'DDDDDDDDDDDD',
  'DWDWDWDWDWDW',
  'DDDDDDDDDDDD',
  '.DDDDDDDDDD.',
  '............',
])

/** 12 x 12: a gift box with a gold bow (dealer's choice) */
export const GIFT = mapSprite([
  '..RR....RR..',
  '...RR..RR...',
  '....RRRR....',
  'PPPPPRRPPPPP',
  'PSSPPRRPPPPP',
  'KKKKKKKKKKKK',
  '.PPPPRRPPPP.',
  '.PSPPRRPPPP.',
  '.PPPPRRPPPP.',
  '.PPPPRRPPPP.',
  '.PPPPRRPPPP.',
  '.PPPPRRPPPP.',
])

/** 12 x 10 */
export const CLAPPER = mapSprite([
  'KKWKWWKWWKKK',
  'KWKWWKWWKWKK',
  'KKKKKKKKKKKK',
  'KCCCCCCCCCCK',
  'KCCCCCCCCCCK',
  'KCCKKCCCCCCK',
  'KCCCCKKCCCCK',
  'KCCCCCCKKCCK',
  'KCCCCCCCCCCK',
  'KKKKKKKKKKKK',
])

/* ---------------- Q4 sealed letter (rows from reference/q4-c2.html and q4.js) ---------------- */

/** 16 x 14 wax seal; the heart pressed into it is see-through */
export const WAX: Sprite = {
  rows: [
    '....RRRRRRRR....',
    '..RRRRRRRRRRRR..',
    '.RRRrrRRRRRRRRR.',
    '.RRrRRRRRRRRRrRR',
    'RRRRR..RR..RRRRR',
    'RRRR.RRRRRR.RRRR',
    'RRR.RRRRRRRR.RRR',
    'RRR.RRRRRRRR.RRR',
    'RRRR.RRRRRR.RRRR',
    'RRRRR..RR..RRRRR',
    '.RRRrRRRRRRrRRR.',
    '.RRRRRRRRRRrrRR.',
    '..RRRRRRRRRRRR..',
    '....RRRRRRRR....',
  ],
  palette: { R: '#d6165f', r: '#ff6aa5' },
}

/** 12 x 11 gold padlock */
export const LOCK: Sprite = {
  rows: [
    '....GGGG....',
    '...GG..GG...',
    '...GG..GG...',
    '...GG..GG...',
    '.KKKKKKKKKK.',
    '.KYYYYYYYYK.',
    '.KYYYYKKYYK.',
    '.KYYYYKKYYK.',
    '.KYYYYYYYYK.',
    '.KYYYYYYYYK.',
    '.KKKKKKKKKK.',
  ],
  palette: { G: '#c9c9d6', K: C.wine950, Y: C.gold },
}

/** 16 x 10, the same both ways round */
export const CAR = mapSprite([
  '.....KKKKKK.....',
  '....KCCCCCCK....',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  'PRRRRRRRRRRRRRRP',
  'PhRRRRRRRRRRRRhP',
  'PRRRRRRRRRRRRRRP',
  '.PPP........PPP.',
  '.PKK........KKP.',
  '..KK........KK..',
])
