// All shapes use the same viewBox so a preset can be saved as a self-contained
// image, in the same format as the existing offline gallery.
export const tones = ['#f3d4b3', '#c3d9bb', '#bfdbea', '#efc4c5', '#d9ccf0', '#725044']
const cream = '#fff4da'
const ink = '#36251e'
const head = (fill: string) =>
  '<path fill="' +
  fill +
  '" d="M15 64C15 38 35 25 60 25s45 13 45 39c0 23-17 34-45 34S15 87 15 64Z"/>'
const ears = (fill: string, inner: string) =>
  '<circle cx="30" cy="32" r="18" fill="' +
  fill +
  '"/><circle cx="90" cy="32" r="18" fill="' +
  fill +
  '"/><path d="M22 36a9 9 0 1 1 15 0m46 0a9 9 0 1 1 15 0" fill="' +
  inner +
  '" stroke="none"/>'
const pointy = (fill: string) =>
  '<path d="M19 52Q9 12 18 13Q31 14 44 34M76 34Q89 14 102 13Q111 12 101 52" fill="' +
  fill +
  '"/><path d="M24 42 21 23 38 36m44 0 17-13-3 19" stroke="none" fill="#f69e7f"/>'
const muzzle = '<ellipse cx="60" cy="76" rx="18" ry="13" fill="' + cream + '" stroke="none"/>'
const stripes = '<path d="M51 29l2 10m7-11v13m8-12-1 10" stroke="#a4532b" stroke-width="4"/>'
const cheeks = '<path d="M24 70h8m56 0h8" stroke="#ee9482" stroke-width="6"/>'
const eyes =
  '<g fill="' +
  ink +
  '" stroke="none"><ellipse cx="41" cy="60" rx="4" ry="5.4"/><ellipse cx="79" cy="60" rx="4" ry="5.4"/><path d="M56 68q4-2 8 0 1 3-4 6-5-3-4-6"/></g><path d="M60 73v2m-8 0q4 6 8 0 4 6 8 0" stroke-width="2.7"/>'
const glasses =
  '<g stroke-width="3.5"><circle cx="41" cy="59" r="13"/><circle cx="79" cy="59" r="13"/><path d="M54 58q6-5 12 0M27 58l-11-4m77 4 11-4"/></g>'
const scarf = (fill: string) =>
  '<path fill="' +
  fill +
  '" d="M26 89Q42 97 60 96T94 89L90 104Q58 118 30 104Z"/><path d="m75 100 13 17-18 3-5-16" fill="' +
  fill +
  '"/>'
const faces = {
  cat:
    pointy('#f7ae55') +
    head('#ffbb68') +
    stripes +
    '<path d="m26 76-15 3m16 3-12 6m79-12 15 3m-16 3 12 6" stroke-width="2.6"/>',
  bear: ears('#b97951', '#73422f') + head('#c98760') + muzzle + glasses,
  bun:
    '<path d="M33 42C-1-4 44-11 49 34m22 0C76-11 121-4 87 42" fill="#fff7ea"/><path d="m32 17 8 15m48-15-8 15" stroke="#f1aba1" stroke-width="7"/>' +
    head('#fff7ea'),
  pup:
    head('#fff0c5') +
    '<path d="M41 28C12 13 5 52 8 67q4 9 15-3Z M79 28c29-15 36 24 33 39q-4 9-15-3Z" fill="#89563a"/><ellipse cx="41" cy="57" rx="14" ry="17" fill="#eab579" stroke="none"/>' +
    muzzle,
  panda:
    ears('#3a3432', '#544037') +
    head('#fff9ef') +
    '<g fill="#675044" stroke="none"><ellipse transform="rotate(24 39 58)" cx="39" cy="58" rx="13" ry="17"/><ellipse transform="rotate(-24 81 58)" cx="81" cy="58" rx="13" ry="17"/></g><path d="M41 60h.1M79 60h.1" stroke="white" stroke-width="15"/>',
  fox:
    pointy('#df6b34') +
    head('#f48b46') +
    '<path d="M18 60Q42 60 60 79 78 60 102 60Q105 95 60 96 14 95 18 60" stroke="none" fill="' +
    cream +
    '"/>',
  koala:
    ears('#94a7ab', '#ffbfb2') +
    head('#aab9c0') +
    muzzle +
    '<ellipse cx="60" cy="64" rx="6" ry="8" fill="' +
    ink +
    '"/>',
  frog:
    '<path fill="#a7c784" d="M15 65q0-15 9-21Q19 11 45 21l8 7h14l8-7q26-10 21 23 9 6 9 21 0 33-45 33T15 65Z"/><path stroke="none" fill="#f2f4be" d="M22 76q38-22 76 0-6 19-38 19T22 76"/>' +
    glasses,
}
export type Friend = keyof typeof faces
export const friends = Object.keys(faces) as Friend[]
const scarves = ['#af4740', '#8bb6a8', '#f6ae42', '#e98074']
export function friendAvatar(name: Friend, tone: number): string {
  const i = friends.indexOf(name)
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="' +
    tones[tone] +
    '"/><g stroke="' +
    ink +
    '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path fill="' +
    scarves[i % 4] +
    '" d="M23 126q2-39 37-39t37 39"/>' +
    faces[name] +
    cheeks +
    eyes +
    scarf(scarves[i % 4]!) +
    '</g></svg>'
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
