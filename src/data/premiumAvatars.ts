// Persist only a preset name and tint. The illustrations are rendered locally, including offline.
export const collections = {
  forest: ['lion', 'tiger', 'redPanda', 'deer', 'raccoon', 'mouse', 'elephant', 'owl'],
  ocean: ['seal', 'penguin', 'otter', 'turtle', 'shark', 'axolotl', 'octopus', 'whale'],
  sky: ['luna', 'dragon', 'unicorn', 'bat', 'astronaut', 'wizard', 'phoenix', 'spirit'],
} as const
export type Companion = (typeof collections)[keyof typeof collections][number]
export const companions = Object.values(collections).flat()
export const jewels = ['#413767', '#135651', '#822f47', '#1d344f', '#663d28', '#28252b']
const prefix = 'fanplanner:portrait:'
export function portraitKey(id: Companion, tint: number) {
  return prefix + id + ':' + tint
}
export function isPortrait(value: string) {
  return value.startsWith(prefix)
}
export function readPortrait(value: string) {
  if (!isPortrait(value)) return
  const [id, tone, ...extra] = value.slice(prefix.length).split(':')
  const name = companions.find((v) => v === id)
  if (name && !extra.length && tone && /^[0-5]$/.test(tone)) return { id: name, tone: Number(tone) }
}

const ink = '#30202a'
const milk = '#fff4db'
const gold = '#ffce72'
const blush = '#f38e89'
const path = (d: string, color = 'none', stroke = ink, width = 3) =>
  `<path d="${d}" fill="${color}" stroke="${stroke}" stroke-width="${width}"/>`
const patch = (d: string, fill: string) => path(d, fill, 'none')
const oval = (x: number, y: number, rx: number, ry: number, fill: string, border = 'none') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${border}"/>`
const pair = (shape: string) =>
  shape + '<g transform="translate(120 0) scale(-1 1)">' + shape + '</g>'
const face = (color: string) => path('M18 66Q18 30 60 30T102 66Q102 97 60 97T18 66Z', color)
const point = (color: string, inner = blush) =>
  pair(path('M20 54Q12 8 25 15L50 34', color) + patch('M25 43 24 23 39 35Z', inner))
const ears = (color: string, inner: string, r = 16) =>
  pair(oval(31, 36, r, r, color, ink) + oval(31, 36, r * 0.61, r * 0.61, inner))
const fluff = pair(patch('M20 59Q38 72 56 68L60 78V95Q19 96 20 59', milk))
const paws = (color: string) => pair(oval(37, 107, 11, 10, color, ink))
const nose =
  path('M55 74q5-3 10 0l-5 4Z', ink, ink, 2) +
  path('M60 78v2m-8 0q3 6 8 0 5 6 8 0', 'none', ink, 2.6)
const smile = path('M54 77Q60 84 66 77')
const beak = path('M51 72Q60 66 69 72L60 81Z', gold)
const gem = path('M60 18 66 26 60 34 54 26Z', '#8fedce', milk, 1.6)
const crown = path('M44 32 40 14 52 21 60 8 68 21 80 14 76 32Z', gold) + gem
const star = (x: number, y: number, r: number) =>
  `<path transform="translate(${x} ${y}) scale(${r / 8})" fill="#fff2ae" d="M0-8Q1-1 7 0 1 1 0 8-1 1-7 0-1-1 0-8"/>`
const stripes = pair(path('M16 54l11 4-10 3m0 8 11-1-9 7', ink, ink, 2))
const tusks = pair(path('M34 47Q8 26 28 8l3 15 9-7-5 25', gold))
const eyes = pair(
  oval(42, 62, 4.6, 6, ink) + oval(43, 60, 1.65, 1.9, 'white') + oval(31, 72, 6, 3.4, blush),
)
const mask = pair(oval(41, 62, 15, 13, '#554454') + oval(42, 62, 8, 9, milk))
const ring = path('M8 83Q26 105 98 84 117 78 114 70', 'none', gold, 3)
const scarf = (color: string) => path('M25 89 Q60 100 95 89L90 105Q60 112 30 105Z', color)
const jewel = path('M60 96 66 102 60 108 54 102Z', gold, ink, 2)
const fur = '#ffac54'
const aqua = '#8fdcd6'
const snow = '#e3edff'
const sky = '#85b8ee'
const plum = '#a693e7'
const sea = '#63c7ab'
const rose = '#ffb3c2'
const tuft = path('M53 35Q36 16 61 26Q73 9 73 34', milk)
const whiskers = pair(path('M25 75l-13 1m15 5-11 5', 'none', ink, 2))
const cap = (c: string) =>
  path('M23 47Q26 15 64 19T97 47Z', c) + path('M21 46Q59 35 99 46L97 53Q60 46 23 53Z', milk)
const wing = pair(path('M25 71Q-2 50 9 29L21 36 23 23 46 47', gold))
const portraits: Record<Companion, () => string> = {
  lion: () =>
    path(
      'M60 17Q80 5 89 27 114 25 107 50 126 66 104 80 104 103 83 100 66 119 55 104 29 115 25 93 1 91 13 69-4 48 19 41 16 21 39 24 45 10 60 17Z',
      '#bf5635',
    ) +
    ears(fur, '#b35d47', 11) +
    face(gold) +
    oval(60, 78, 18, 12, milk) +
    crown +
    eyes +
    nose,
  tiger: () =>
    ears(fur, ink) +
    face(fur) +
    fluff +
    stripes +
    patch('M42 35l6 10 2-12 9-2 3 17 6-16 9 3-5 11 10-9Q60 25 42 35', ink) +
    eyes +
    nose +
    whiskers,
  redPanda: () =>
    point('#da613c', milk) +
    face('#e8754c') +
    fluff +
    pair(path('M31 52l14-4', 'none', milk, 6)) +
    oval(60, 77, 15, 12, milk) +
    eyes +
    nose,
  deer: () =>
    tusks +
    pair(path('M32 59Q11 58 7 37Q30 33 39 46', '#ca8056')) +
    face('#d68c59') +
    pair(oval(44, 43, 3, 4, milk) + oval(34, 49, 3, 3, milk)) +
    oval(60, 78, 18, 13, milk) +
    eyes +
    nose,
  raccoon: () =>
    point('#a9a1b0', ink) +
    face('#b7b0bc') +
    fluff +
    mask +
    eyes +
    nose +
    path('M52 35l8 9 8-9', ink),
  mouse: () =>
    ears('#cabedf', '#ffb0cb', 22) +
    face('#d9cfeb') +
    eyes +
    nose +
    whiskers +
    path('M57 83v6h6v-6', milk, ink, 2),
  elephant: () =>
    ears('#93b9d3', '#edafbf', 24) +
    face('#accee7') +
    eyes +
    pair(path('M39 79q0 18 16 9', milk)) +
    path('M51 72v18q2 17 21 10l-3-10-3 1 2-19', '#accee7') +
    path('M53 81h6m-5 6h6', 'none', '#688aab', 2) +
    tuft,
  owl: () =>
    point('#88504b', gold) +
    face('#ae7050') +
    pair(oval(41, 62, 19, 21, milk, ink) + oval(41, 62, 11, 11, gold)) +
    eyes +
    beak,
  seal: () =>
    face('#fffdf6') +
    cap('#398eb2') +
    oval(60, 76, 17, 12, snow) +
    eyes +
    whiskers +
    nose +
    paws(milk),
  penguin: () =>
    face('#374361') +
    patch('M22 68C22 42 44 31 60 54 76 31 98 42 98 68Q98 95 60 95T22 68', milk) +
    eyes +
    beak +
    tuft,
  otter: () =>
    ears('#89503b', '#4b2b25', 11) +
    face('#ad7152') +
    fluff +
    oval(60, 77, 22, 14, milk) +
    eyes +
    nose +
    whiskers +
    path('M50 34Q29 15 52 18Q69 3 75 25Z', sea),
  turtle: () =>
    pair(path('M32 82Q2 82 10 107L32 101Z', sea)) +
    face('#9fdc94') +
    oval(60, 79, 27, 15, '#e4f4b7') +
    pair(oval(45, 45, 5, 4, '#64af82')) +
    oval(60, 40, 6, 4, '#64af82') +
    eyes +
    smile,
  shark: () =>
    path('M38 42Q44 17 74 12L68 42', sky) +
    face(sky) +
    fluff +
    eyes +
    path('M46 74Q60 95 74 74Z', blush) +
    patch('M51 76l4 5 4-5 5 5 4-5', milk) +
    pair(path('M23 59v7m5-9v8', 'none', '#3c6089', 2)),
  axolotl: () =>
    pair(path('M28 84Q0 83 15 64-4 50 15 44 2 20 28 29L37 51Z', '#ff7797')) +
    face('#ffc4cf') +
    eyes +
    smile +
    pair(oval(49, 46, 3, 3, '#f699ae')) +
    paws(rose),
  octopus: () =>
    face('#ef8ca1') +
    path('M24 84q-23 22 4 18 11 17 23 3 10 12 19 0 18 12 21-4 30 2 5-17', '#ef8ca1') +
    eyes +
    oval(60, 76, 9, 8, rose, ink) +
    oval(60, 76, 4, 4, ink) +
    star(43, 42, 8),
  whale: () =>
    path('M59 34Q31 15 46 11 56 9 60 27Q69-2 80 15L64 34', aqua) +
    face('#6297d1') +
    patch('M21 69Q60 82 99 69 94 94 60 95T21 69', milk) +
    eyes +
    smile +
    path('M41 81l3 9m34-9-4 9', 'none', '#a4b2c2', 2),
  luna: () =>
    point('#625683', '#eca883') +
    face('#776693') +
    mask +
    fluff +
    eyes +
    nose +
    patch('M66 34Q52 48 73 47A13 13 0 1 1 66 34', gold) +
    star(80, 43, 5) +
    whiskers,
  dragon: () =>
    tusks +
    pair(path('M32 67 6 48 21 44 18 35 43 44', sea)) +
    face(aqua) +
    oval(60, 78, 22, 13, '#e8ffd4') +
    pair(oval(54, 74, 2, 2, ink)) +
    eyes +
    path('M52 81q8 4 16 0') +
    path('M47 37 55 21 60 26 67 17 73 38', sea),
  unicorn: () =>
    point(milk, rose) +
    face(milk) +
    path('M23 49Q23 25 55 27 91 17 96 51L73 40Q43 56 23 49', plum) +
    path('M50 36 60 4 70 36Z', gold) +
    path('M55 23l9-4m-12 13 14-5', 'none', '#b77837', 2) +
    eyes +
    oval(60, 78, 17, 11, rose) +
    smile,
  bat: () =>
    pair(path('M24 82Q11 67 8 40 32 36 43 56Z', '#655a96')) +
    point('#8073ac', rose) +
    face('#a999d6') +
    eyes +
    path('M47 74q13 9 26 0') +
    pair(path('M49 76l3 9 5-7', milk, ink, 1.8)) +
    star(48, 44, 7),
  astronaut: () =>
    oval(60, 59, 51, 47, snow, ink) +
    pair(oval(12, 61, 7, 14, gold, ink)) +
    face('#464474') +
    oval(60, 66, 32, 25, '#9de7d8') +
    eyes +
    smile +
    path('M36 42q9-9 24-9', 'none', milk, 4) +
    ring,
  wizard: () =>
    point('#99663c', milk) +
    face('#cd976d') +
    fluff +
    eyes +
    nose +
    path('M26 41Q63-6 91 17L77 24 92 41Z', '#53467e') +
    path('M22 44Q60 30 98 44', 'none', gold, 6) +
    star(61, 25, 9),
  phoenix: () =>
    wing +
    face('#ed7844') +
    fluff +
    path('M43 44Q24 14 52 24L62 9 67 26 82 20 69 44', gold) +
    eyes +
    beak,
  spirit: () =>
    path('M18 86Q10 32 60 30T102 86L90 104 78 92 60 102 42 92 30 104Z', '#f9eaff') +
    oval(60, 18, 28, 7, 'none', gold) +
    eyes +
    smile +
    star(59, 44, 9) +
    paws(milk),
}
export function companionAvatar(id: Companion, tone: number) {
  const body = path('M22 124Q23 82 60 83T98 124', '#39354b') + scarf('#94505c') + jewel
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${jewels[tone] ?? jewels[0]}"/><g stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${oval(60, 60, 56, 56, 'none', '#ffe19955')}${body}${portraits[id]()}${star(17, 27, 6)}${star(97, 19, 5)}${star(101, 92, 7)}${star(20, 96, 4)}</g></svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
