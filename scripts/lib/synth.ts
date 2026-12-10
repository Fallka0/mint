// Synthetic locker tiles for offline accuracy checks.
import sharp from 'sharp'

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

/**
 * A tile as the Chapter 7 locker draws it: portrait, blue gradient background with a lighter rim,
 * the icon scaled to the tile's height and centred, sometimes a new-item dot and a styles "+".
 * Size, placement and JPEG quality are jittered.
 */
export async function renderTile(file: string, _rarity: string, size?: number) {
  const H = size ?? Math.round(between(110, 190))
  const Wt = Math.round(H * 0.815)
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Wt}" height="${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b9df0"/><stop offset="1" stop-color="#2d73d8"/></linearGradient></defs>
    <rect width="${Wt}" height="${H}" rx="${H * 0.06}" fill="url(#g)" stroke="#7cc0ff" stroke-width="${Math.max(2, H * 0.02)}"/></svg>`)
  const side = Math.round(H * between(0.96, 1.04))
  const icon = await sharp(file).resize(side, side).png().toBuffer()
  const left = Math.round((Wt - side) / 2 + between(-0.02, 0.02) * H)
  const top = Math.round(H * 0.01 + between(-0.02, 0.02) * H)
  const over: string[] = []
  if (rand() < 0.4) over.push(`<circle cx="${Wt * 0.88}" cy="${H * 0.08}" r="${H * 0.045}" fill="#f5e322"/>`)
  if (rand() < 0.5) over.push(`<path d="M${Wt * 0.88} ${H * 0.84}v${H * 0.08}M${Wt * 0.84} ${H * 0.88}h${H * 0.08}" stroke="#fff" stroke-width="${H * 0.025}"/>`)
  const pad = H
  const canvas = sharp({ create: { width: Wt + 2 * pad, height: H + 2 * pad, channels: 4, background: '#1a5fc0' } }).composite([
    { input: await sharp(bg).png().toBuffer(), left: pad, top: pad },
    { input: icon, left: left + pad, top: top + pad },
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Wt}" height="${H}">${over.join('')}</svg>`), left: pad, top: pad },
  ])
  // the icon is clipped to the tile
  const tile = await sharp(await canvas.png().toBuffer()).extract({ left: pad, top: pad, width: Wt, height: H })
    .flatten({ background: '#1a5fc0' }).jpeg({ quality: Math.round(between(55, 85)) }).toBuffer()
  const { data, info } = await sharp(tile).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { img: { data, width: info.width, height: info.height }, T: H, W: Wt, jpeg: tile }
}

