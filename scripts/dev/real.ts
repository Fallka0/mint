// Runs the app's scan (scanImage, same code as the browser worker) on real screenshots in
// samples/ and reports per screenshot: tiles found, the tab's item type, sure and unsure matches.
//
//   node scripts/dev/real.ts [filter]          e.g. 0019 or 00(1[3-8])
//   SHEET=1 node scripts/dev/real.ts 0019      also writes .cache/real/<name>-sheet.jpg (tile | match)
//   OVERLAY=1 node scripts/dev/real.ts 0019    also writes .cache/real/<name>.jpg with detected tiles

import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp, { type OverlayOptions } from 'sharp'
import type { Item } from '../../src/lib/catalog.ts'
import { makeIndex } from '../../src/lib/match/matcher.ts'
import { scanImage } from '../../src/lib/match/scan-image.ts'
import { W } from '../../src/lib/match/grid.ts'
import { INDEX_VERSION } from '../../src/lib/match/index-version.ts'

const ROOT = join(import.meta.dirname, '../..')
const { items }: { items: Item[] } = JSON.parse(await readFile(join(ROOT, `public/index/${INDEX_VERSION}/meta.json`), 'utf8'))
const ix = makeIndex(new Uint8Array((await readFile(join(ROOT, `public/index/${INDEX_VERSION}/fp.bin`))).buffer.slice(0)), (i) => items[i].r)
await mkdir(join(ROOT, '.cache/real'), { recursive: true })
const filter = new RegExp(process.argv[2] ?? '.')
const owned = new Map<string, Set<string>>()

for (const f of (await readdir(join(ROOT, 'samples'))).filter((f) => /\.(png|jpe?g)$/i.test(f) && filter.test(f)).sort()) {
  const file = join(ROOT, 'samples', f)
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const img = { data, width: info.width, height: info.height }
  // detection runs on a copy scaled to its working width, as in the browser
  const sm = info.width > W ? await sharp(file).resize(W).ensureAlpha().raw().toBuffer({ resolveWithObject: true }) : null
  const small = sm ? { data: sm.data, width: sm.info.width, height: sm.info.height } : undefined
  const t0 = performance.now()
  const s = scanImage(ix, items, img, undefined, small)
  const ms = performance.now() - t0
  const unsure = s.matches.filter((m) => !m.sure)
  const t = s.tiles[0]
  console.log(`${f}: ${s.tiles.length} tiles (${t ? `${Math.round(t.w)}×${Math.round(t.h)}` : '-'}), type ${s.itemType}, sure ${s.items.length}, unsure ${unsure.length}, ${ms.toFixed(0)} ms`)
  if (unsure.length) console.log('   unsure:', unsure.map((m) => `${items[m.index].n} ${m.err.toFixed(0)}/${m.next.toFixed(0)}`).join(', '))
  for (const it of s.items) { if (!owned.has(it.t)) owned.set(it.t, new Set()); owned.get(it.t)!.add(it.i) }

  const stem = f.replace(/\.\w+$/, '')
  if (process.env.OVERLAY) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${s.tiles.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="red" stroke-width="4"/>`).join('')}</svg>`
    await sharp(await sharp(file).composite([{ input: Buffer.from(svg) }]).png().toBuffer()).resize(1200).jpeg().toFile(join(ROOT, `.cache/real/${stem}.jpg`))
  }
  if (process.env.SHEET) {
    const CW = 220, CH = 120, cells: OverlayOptions[] = []
    for (const [n, m] of s.matches.entries()) {
      const r = m.rect
      const tile = await sharp(file).extract({ left: Math.round(r.x), top: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) }).resize(80, 100).png().toBuffer()
      const icon = await sharp(join(ROOT, '.cache/icons', `${items[m.index].i}.png`)).resize(100, 100).flatten({ background: '#2d73d8' }).png().toBuffer()
      const x = (n % 6) * CW, y = Math.floor(n / 6) * CH
      const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="16"><text x="2" y="12" font-size="11" font-family="Helvetica" fill="${m.sure ? '#0a0' : '#c00'}">${items[m.index].n.replace(/[<&]/g, '')} ${m.err.toFixed(0)}/${m.next.toFixed(0)}</text></svg>`)
      cells.push({ input: tile, left: x, top: y }, { input: icon, left: x + 84, top: y }, { input: label, left: x, top: y + 102 })
    }
    await sharp({ create: { width: CW * 6, height: CH * Math.max(1, Math.ceil(s.matches.length / 6)), channels: 3, background: '#fff' } }).composite(cells).jpeg().toFile(join(ROOT, `.cache/real/${stem}-sheet.jpg`))
  }
}
console.log('unique sure items by type:', Object.fromEntries([...owned].map(([k, v]) => [k, v.size])))
await writeFile(join(ROOT, '.cache/real/owned.json'), JSON.stringify([...owned.values()].flatMap((v) => [...v])))
