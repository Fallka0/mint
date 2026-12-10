/// <reference lib="webworker" />
// Runs the matching off the main thread: loads the index once, then for each screenshot finds
// the tiles and matches them. Screenshots stay on the device; nothing is uploaded.

import type { Item, ItemType } from '../catalog.ts'
import { detectTiles } from './grid.ts'
import { makeIndex, matchTile, type FpIndex } from './matcher.ts'
import type { Rect } from './fingerprint.ts'

export type ScanRequest = { type: 'scan'; id: number; bitmap: ImageBitmap }
export type TileMatch = { rect: Rect; index: number; score: number; sure: boolean }
export type ScanResult = { type: 'result'; id: number; tiles: number; itemType: ItemType | null; matches: TileMatch[]; items: Item[] }
export type ScanError = { type: 'error'; id: number; message: string }

/** Below this cosine score a match is reported as unsure and not counted. Tuned on synthetic tiles. */
const SURE = 0.86

let ready: Promise<{ ix: FpIndex; items: Item[] }> | null = null

function load() {
  ready ??= (async () => {
    const [meta, bin] = await Promise.all([
      fetch('/index/meta.json').then((r) => r.json() as Promise<{ items: Item[] }>),
      fetch('/index/fp.bin').then((r) => r.arrayBuffer()),
    ])
    return { ix: makeIndex(new Int8Array(bin)), items: meta.items }
  })()
  return ready
}

self.onmessage = async (e: MessageEvent<ScanRequest | { type: 'warm' }>) => {
  if (e.data.type === 'warm') { void load(); return }
  const { id, bitmap } = e.data
  try {
    const { ix, items } = await load()
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const img = { data, width, height }
    const rects = detectTiles(img)

    // First pass over everything; a locker tab shows one item type, so take the type most
    // confident matches agree on and search again within it.
    const first = rects.map((rect) => ({ rect, hit: matchTile(ix, img, rect, 1)[0] }))
    const votes = new Map<ItemType, number>()
    for (const { hit } of first) if (hit && hit.score >= SURE) votes.set(items[hit.index].t, (votes.get(items[hit.index].t) ?? 0) + hit.score)
    const itemType = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    const matches: TileMatch[] = first.map(({ rect, hit }) => {
      const h = itemType ? matchTile(ix, img, rect, 1, (i) => items[i].t === itemType)[0] ?? hit : hit
      return { rect, index: h.index, score: h.score, sure: h.score >= SURE }
    })
    const found = matches.filter((m) => m.sure).map((m) => items[m.index])
    self.postMessage({ type: 'result', id, tiles: rects.length, itemType, matches, items: found } satisfies ScanResult)
  } catch (err) {
    self.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) } satisfies ScanError)
  }
}
