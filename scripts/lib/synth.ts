// Synthetic locker tiles for offline accuracy checks.
import sharp, { type OverlayOptions } from 'sharp'

// Approximate in-game tile backgrounds: [edge, centre]
export const RARITY_BG: Record<string, [string, string]> = {
  common: ['#5d5d64', '#8e8e94'], uncommon: ['#2a6d2c', '#5fae3a'], rare: ['#164f9e', '#3d9ae8'],
  epic: ['#5a2394', '#a24fe0'], legendary: ['#9a4a14', '#e48a2a'], mythic: ['#8a6a10', '#e8c23a'],
  icon: ['#0d5866', '#2fb0b8'], marvel: ['#6e0d10', '#c4302d'], dc: ['#1d2236', '#4a5a8a'],
  starwars: ['#0c1218', '#3a4a5a'], gaminglegends: ['#21134d', '#5a3db8'], dark: ['#3a0b4a', '#b3209b'],
  frozen: ['#5f8fb8', '#c6e4f7'], lava: ['#6e1a0c', '#e0662a'], shadow: ['#151515', '#4a4a4a'], slurp: ['#0f6a6a', '#2fe0c8'],
}

let seed = 42
export function reseed(s: number) { seed = s }
export const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
export const between = (a: number, b: number) => a + (b - a) * rand()

export async function renderTile(file: string, rarity: string, size?: number) {
  const T = size ?? Math.round(between(80, 160))
  const [edge, centre] = RARITY_BG[rarity] ?? RARITY_BG.common
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}">
    <defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${centre}"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs>
    <rect width="${T}" height="${T}" fill="url(#g)"/></svg>`)
  const s = between(0.92, 1.08)
  const iconSize = Math.round(T * s)
  const icon = await sharp(file).resize(iconSize, iconSize).png().toBuffer()
  const left = Math.round((T - iconSize) / 2 + between(-0.04, 0.04) * T)
  const top = Math.round((T - iconSize) / 2 + between(-0.04, 0.04) * T)
  const layers: OverlayOptions[] = [{ input: icon, left, top }]
  if (rand() < 0.25) {
    const r = Math.round(T * 0.08)
    layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}"><circle cx="${T - r * 1.6}" cy="${r * 1.6}" r="${r}" fill="#fff"/></svg>`), left: 0, top: 0 })
  }
  // Composite at a larger canvas so offsets can go negative, then crop to the tile.
  const pad = T
  const canvas = sharp({ create: { width: T + 2 * pad, height: T + 2 * pad, channels: 4, background: '#000' } })
    .composite([{ input: await sharp(bg).png().toBuffer(), left: pad, top: pad }, ...layers.map((l) => ({ ...l, left: (l.left ?? 0) + pad, top: (l.top ?? 0) + pad }))])
  const tile = await sharp(await canvas.png().toBuffer()).extract({ left: pad, top: pad, width: T, height: T })
    .flatten({ background: edge }).jpeg({ quality: Math.round(between(55, 85)) }).toBuffer()
  const { data, info } = await sharp(tile).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { img: { data, width: info.width, height: info.height }, T, jpeg: tile }
}

