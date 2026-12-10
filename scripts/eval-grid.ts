// End-to-end check on synthetic locker screenshots: builds a fake locker screen (dark UI,
// character preview, a grid of item tiles), then runs tile detection + matching on it.
//
//   node scripts/eval-grid.ts [screens=12]

import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp, { type OverlayOptions } from 'sharp'
import type { Item } from '../src/lib/catalog.ts'
import type { Rect } from '../src/lib/match/fingerprint.ts'
import { makeIndex, matchTile } from '../src/lib/match/matcher.ts'
import { detectTiles } from '../src/lib/match/grid.ts'
import { renderTile, rand, between } from './lib/synth.ts'
import { INDEX_VERSION } from '../src/lib/match/index-version.ts'

const ROOT = join(import.meta.dirname, '..')

type Layout = { W: number; H: number; x: number; y: number; cols: number; rows: number; tile: number; gap: number }
const LAYOUTS: Layout[] = [
  { W: 1920, H: 1080, x: 760, y: 230, cols: 7, rows: 4, tile: 140, gap: 12 }, // PC
  { W: 2400, H: 1080, x: 1060, y: 210, cols: 7, rows: 4, tile: 158, gap: 14 }, // phone, landscape
  { W: 1280, H: 720, x: 520, y: 150, cols: 6, rows: 4, tile: 100, gap: 8 }, // console capture
]

async function main() {
  const N = Number(process.argv[2] ?? 12)
  const { items }: { items: Item[] } = JSON.parse(await readFile(join(ROOT, `public/index/${INDEX_VERSION}/meta.json`), 'utf8'))
  const ix = makeIndex(new Uint8Array((await readFile(join(ROOT, `public/index/${INDEX_VERSION}/fp.bin`))).buffer.slice(0)))
  const outfits = items.map((it, i) => [it, i] as const).filter(([it]) => it.t === 'outfit')
  await mkdir(join(ROOT, '.cache/synth'), { recursive: true })

  let truthTiles = 0, found = 0, falsePos = 0, correct = 0
  for (let n = 0; n < N; n++) {
    const L = LAYOUTS[n % LAYOUTS.length]
    const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L.W}" height="${L.H}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a3f9e"/><stop offset="1" stop-color="#1d6ad6"/></linearGradient></defs>
      <rect width="${L.W}" height="${L.H}" fill="url(#g)"/>
      <rect x="40" y="40" width="${L.W - 80}" height="56" rx="8" fill="#ffffff" fill-opacity=".07"/>
      <rect x="${L.x}" y="${L.y - 60}" width="${L.cols * (Math.round(L.tile * 0.815) + L.gap)}" height="36" rx="6" fill="#ffffff" fill-opacity=".1"/>
      </svg>`)
    const layers: OverlayOptions[] = []
    // character preview on the left
    const [hero] = outfits[Math.floor(rand() * outfits.length)]
    layers.push({ input: await sharp(join(ROOT, '.cache/icons', `${hero.i}.png`)).resize(Math.round(L.H * 0.75)).png().toBuffer(), left: Math.round(L.x * 0.1), top: Math.round(L.H * 0.18) })
    const truth: { rect: Rect; k: number }[] = []
    const filled = L.cols * L.rows - Math.floor(between(0, L.cols)) // last row may be partial
    for (let t = 0; t < filled; t++) {
      const [it, k] = outfits[Math.floor(rand() * outfits.length)]
      const { jpeg } = await renderTile(join(ROOT, '.cache/icons', `${it.i}.png`), it.r, L.tile)
      const tw = Math.round(L.tile * 0.815)
      const left = L.x + (t % L.cols) * (tw + L.gap), top = L.y + Math.floor(t / L.cols) * (L.tile + L.gap)
      layers.push({ input: jpeg, left, top })
      truth.push({ rect: { x: left, y: top, w: tw, h: L.tile }, k })
    }
    const screen = await sharp(await sharp(bg).png().toBuffer()).composite(layers).jpeg({ quality: 80 }).toBuffer()
    await writeFile(join(ROOT, `.cache/synth/screen-${n}.jpg`), screen)
    const { data, info } = await sharp(screen).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const img = { data, width: info.width, height: info.height }

    const tiles = detectTiles(img)
    truthTiles += truth.length
    for (const r of tiles) {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2
      const t = truth.find((u) => cx > u.rect.x && cx < u.rect.x + u.rect.w && cy > u.rect.y && cy < u.rect.y + u.rect.h)
      if (!t) { falsePos++; continue }
      found++
      if (process.env.MINT_DEBUG && found < 6) console.log('rect', r, 'truth', t.rect)
      const hit = matchTile(ix, img, r, 1, (i) => items[i].t === 'outfit')[0]
      if (hit.index === t.k || items[hit.index].n === items[t.k].n) correct++
    }
    console.log(`screen ${n} (${L.W}x${L.H}): ${tiles.length} detected / ${truth.length} tiles`)
  }
  console.log(`detected ${found}/${truthTiles} (${((100 * found) / truthTiles).toFixed(1)}%), false ${falsePos}, matched ${correct}/${found} (${((100 * correct) / Math.max(1, found)).toFixed(1)}%)`)
}

main().catch((e) => { console.error(e); process.exit(1) })
