/// <reference lib="webworker" />
// Runs the matching off the main thread: loads the index once, then for each screenshot finds
// the tiles and matches them. Screenshots stay on the device; nothing is uploaded.

import type { Item, ItemType } from '../catalog.ts'
import { detectTiles } from './grid.ts'
import { commonBackground, makeIndex, matchTile, topK, type FpIndex, type Hit } from './matcher.ts'
import { fingerprintTile, type Rect } from './fingerprint.ts'
import { INDEX_VERSION } from './index-version.ts'

export type ScanRequest = { type: 'scan'; id: number; bitmap: ImageBitmap }
export type TileMatch = { rect: Rect; index: number; err: number; sure: boolean }
export type ScanResult = { type: 'result'; id: number; tiles: number; itemType: ItemType | null; matches: TileMatch[]; items: Item[]; ms: Record<string, number> }
export type ScanError = { type: 'error'; id: number; message: string }

/**
 * A match counts when it explains the tile well (RMS error, 0..255), or reasonably well and
 * clearly better than the runner-up (tiles on series backgrounds fit less tightly).
 * Tuned on real iPad screenshots (246 tiles): every match was correct and passed.
 */
function isSure(best: Hit, next: Hit | undefined) {
  return best.err < 18 || (best.err < 48 && (!next || next.err / best.err >= 1.25))
}

/** Locker tiles that aren't items: the "use default" hanger and the shuffle tile. */
const NOT_ITEMS = new Set(['Default', 'Random'])

let ready: Promise<{ ix: FpIndex; items: Item[] }> | null = null

function load() {
  ready ??= (async () => {
    const [meta, bin] = await Promise.all([
      fetch(`/index/meta.json?v=${INDEX_VERSION}`).then((r) => r.json() as Promise<{ items: Item[] }>),
      fetch(`/index/fp.bin?v=${INDEX_VERSION}`).then((r) => r.arrayBuffer()),
    ])
    return { ix: makeIndex(new Uint8Array(bin)), items: meta.items }
  })()
  return ready
}

self.onmessage = async (e: MessageEvent<ScanRequest | { type: 'warm' }>) => {
  if (e.data.type === 'warm') { void load(); return }
  const { id, bitmap } = e.data
  try {
    const ms: Record<string, number> = {}
    let t = performance.now()
    const lap = (k: string) => { const n = performance.now(); ms[k] = Math.round(n - t); t = n }
    const { ix, items } = await load()
    lap('load')
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const img = { data, width, height }
    lap('decode')
    const rects = detectTiles(img)
    lap('detect')
    const bg = commonBackground(img, rects)

    // A locker tab shows one item type. Find it from a few tiles searched against everything,
    // then search each tile within that type only (several times faster).
    const votes = new Map<ItemType, number>()
    const step = Math.max(1, Math.floor(rects.length / 8))
    for (let n = 0; n < rects.length; n += step) {
      const [best, next] = topK(ix, fingerprintTile(img, rects[n]), 2, undefined, bg)
      if (best && isSure(best, next) && !NOT_ITEMS.has(items[best.index].n)) votes.set(items[best.index].t, (votes.get(items[best.index].t) ?? 0) + 1)
    }
    const itemType = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    lap('vote')
    const allow = itemType ? (i: number) => items[i].t === itemType : undefined

    const matches: TileMatch[] = []
    for (const rect of rects) {
      const [best, next] = matchTile(ix, img, rect, 2, allow, bg)
      if (!best || NOT_ITEMS.has(items[best.index].n)) continue
      matches.push({ rect, index: best.index, err: best.err, sure: isSure(best, next) })
    }
    lap('match')
    const found = matches.filter((m) => m.sure).map((m) => items[m.index])
    self.postMessage({ type: 'result', id, tiles: rects.length, itemType, matches, items: found, ms } satisfies ScanResult)
  } catch (err) {
    self.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) } satisfies ScanError)
  }
}
