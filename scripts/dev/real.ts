// Runs detection + matching on real screenshots in samples/ and writes overlays to .cache/real/.
import { readFile, readdir, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import sharp, { type OverlayOptions } from 'sharp'
import type { Item } from '../../src/lib/catalog.ts'
import { detectTiles } from '../../src/lib/match/grid.ts'
import { makeIndex, matchTile, commonBackground } from '../../src/lib/match/matcher.ts'

const ROOT = join(import.meta.dirname, '../..')
const SURE = Number(process.env.SURE ?? 22)
const { items }: { items: Item[] } = JSON.parse(await readFile(join(ROOT, 'public/index/meta.json'), 'utf8'))
const ix = makeIndex(new Uint8Array((await readFile(join(ROOT, 'public/index/fp.bin'))).buffer.slice(0)))
await mkdir(join(ROOT, '.cache/real'), { recursive: true })
const only = process.argv[2]
const owned = new Set<string>()
for (const f of (await readdir(join(ROOT, 'samples'))).filter((f) => /\.(png|jpe?g)$/i.test(f) && (!only || f.includes(only)))) {
  const { data, info } = await sharp(join(ROOT, 'samples', f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const img = { data, width: info.width, height: info.height }
  const rects = detectTiles(img)
  const bg = commonBackground(img, rects)
  const res = rects.map((r) => ({ r, h: matchTile(ix, img, r, 3, (i) => items[i].t === 'outfit', bg) }))
  const sure = (h: { err: number }[]) => h[0].err < 18 || (h[0].err < 48 && h[1].err / h[0].err >= 1.25)
  res.forEach((x) => { if (sure(x.h)) owned.add(items[x.h[0].index].i) })
  console.log('bg', bg?.map(Math.round), 'sure', res.filter((x) => sure(x.h)).length, 'unsure:', res.filter((x) => !sure(x.h)).map((x) => `${items[x.h[0].index].n} ${x.h[0].err.toFixed(0)}/${x.h[1].err.toFixed(0)}`).join(', '))
  console.log(`${f}: ${rects.length} tiles`, rects[0] && `first ${JSON.stringify(rects[0], (k, v) => (typeof v === 'number' ? Math.round(v) : v))}`)
  for (const { h } of res.slice(0, 12)) console.log('  ', h.map((x) => `${items[x.index].n} ${x.err.toFixed(1)}`).join(' | '))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="red" stroke-width="4"/>`).join('')}</svg>`
  await sharp(await sharp(join(ROOT, 'samples', f)).composite([{ input: Buffer.from(svg) }]).png().toBuffer()).resize(1200).jpeg().toFile(join(ROOT, '.cache/real', f.replace(/\.\w+$/, '.jpg')))
}

console.log('unique sure items', owned.size)
await (await import('node:fs/promises')).writeFile(join(ROOT, '.cache/real/owned.json'), JSON.stringify([...owned]))

// Contact sheet: each tile next to its top match, for checking by eye.
if (process.env.SHEET) {
  const f = (await readdir(join(ROOT, 'samples'))).find((f) => f.includes(process.env.SHEET!))!
  const { data, info } = await sharp(join(ROOT, 'samples', f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const img = { data, width: info.width, height: info.height }
  const rects = detectTiles(img)
  const cells: OverlayOptions[] = []
  const CW = 220, CH = 120
  for (const [n, r] of rects.entries()) {
    const h = matchTile(ix, img, r, 1, (i) => items[i].t === 'outfit', commonBackground(img, rects))[0]
    const tile = await sharp(join(ROOT, 'samples', f)).extract({ left: Math.round(r.x), top: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) }).resize(80, 100).png().toBuffer()
    const icon = await sharp(join(ROOT, '.cache/icons', `${items[h.index].i}.png`)).resize(100, 100).flatten({ background: '#2d73d8' }).png().toBuffer()
    const x = (n % 6) * CW, y = Math.floor(n / 6) * CH
    const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="16"><text x="2" y="12" font-size="11" font-family="Helvetica" fill="${h.err < SURE ? '#0a0' : '#c00'}">${items[h.index].n.replace(/[<&]/g, '')} ${h.err.toFixed(1)}</text></svg>`)
    cells.push({ input: tile, left: x, top: y }, { input: icon, left: x + 84, top: y }, { input: label, left: x, top: y + 102 })
  }
  await sharp({ create: { width: CW * 6, height: CH * Math.ceil(rects.length / 6), channels: 3, background: '#fff' } }).composite(cells).jpeg().toFile(join(ROOT, '.cache/real/sheet.jpg'))
}
