// Accuracy check without real screenshots: renders fake locker tiles from catalog icons
// (rarity background, random size and offset, corner badge, JPEG compression), fingerprints
// them like the app does, and reports how often the right item comes back.
//
//   node scripts/eval-synthetic.ts [samples=600]

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderTile, rand, between } from './lib/synth.ts'
import type { Item } from '../src/lib/catalog.ts'
import { fingerprintTile, DIM } from '../src/lib/match/fingerprint.ts'
import { makeIndex, topK } from '../src/lib/match/matcher.ts'
import { INDEX_VERSION } from '../src/lib/match/index-version.ts'

const ROOT = join(import.meta.dirname, '..')

async function main() {
  const N = Number(process.argv[2] ?? 600)
  const { items }: { items: Item[] } = JSON.parse(await readFile(join(ROOT, `public/index/${INDEX_VERSION}/meta.json`), 'utf8'))
  const fp = new Uint8Array((await readFile(join(ROOT, `public/index/${INDEX_VERSION}/fp.bin`))).buffer.slice(0))
  const ix = makeIndex(fp)
  if (ix.count !== items.length || fp.length !== items.length * DIM) throw new Error('index mismatch')

  let top1 = 0, top1name = 0, top5 = 0
  const byType: Record<string, [number, number]> = {}
  const misses: string[] = []
  const t0 = Date.now()
  for (let n = 0; n < N; n++) {
    const k = Math.floor(rand() * items.length)
    const it = items[k]
    const { img, T, W } = await renderTile(join(ROOT, '.cache/icons', `${it.i}.png`), it.r)
    const j = Math.round(between(-2, 2))
    const mode = process.argv[3] ?? 'all'
    const allow = mode === 'type' ? (i: number) => items[i].t === it.t
      : mode === 'type+rarity' ? (i: number) => items[i].t === it.t && items[i].r === it.r
      : undefined
    const hits = topK(ix, fingerprintTile(img, { x: j, y: -j, w: W, h: T }), 5, allow)
    const ok1 = hits[0].index === k
    const okName = items[hits[0].index].n === it.n && items[hits[0].index].t === it.t
    if (ok1) top1++
    if (ok1 || okName) top1name++
    if (hits.some((h) => h.index === k)) top5++
    byType[it.t] ??= [0, 0]
    byType[it.t][0]++
    if (ok1 || okName) byType[it.t][1]++
    else if (misses.length < 12) misses.push(`${it.n} (${it.t}) -> ${items[hits[0].index].n} ${hits[0].err.toFixed(1)}`)
  }
  const pct = (x: number) => `${((100 * x) / N).toFixed(1)}%`
  console.log(`samples ${N}  top1 ${pct(top1)}  top1(same name) ${pct(top1name)}  top5 ${pct(top5)}  ${((Date.now() - t0) / N).toFixed(0)} ms/tile`)
  console.log(Object.entries(byType).map(([t, [a, b]]) => `${t} ${b}/${a}`).join('  '))
  console.log('misses:\n  ' + misses.join('\n  '))
}

main().catch((e) => { console.error(e); process.exit(1) })
