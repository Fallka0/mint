/// <reference lib="webworker" />
// Runs the matching off the main thread: loads the index once, then for each screenshot finds
// the tiles and matches them. Screenshots stay on the device; nothing is uploaded.

import type { Item, ItemType } from '../catalog.ts'
import { makeIndex, type FpIndex } from './matcher.ts'
import { scanImage, type TileMatch } from './scan-image.ts'
import { INDEX_VERSION } from './index-version.ts'
import { W } from './grid.ts'
import { DIM } from './fingerprint.ts'
import { STALE } from './errors.ts'

export type ScanRequest = { type: 'scan'; id: number; bitmap: ImageBitmap }
export type ScanResult = {
  type: 'result'; id: number; tiles: number; itemType: ItemType | null; matches: TileMatch[]; items: Item[]
  /** best guess (item id) for each tile that wasn't identified for sure */
  unsure: string[]
  ms: Record<string, number>
}
export type ScanError = { type: 'error'; id: number; message: string }
export type { TileMatch }

let ready: Promise<{ ix: FpIndex; items: Item[] }> | null = null

function load() {
  ready ??= (async () => {
    const get = async (f: string) => {
      const r = await fetch(`/index/${INDEX_VERSION}/${f}`)
      // gone: this page is from an older deploy
      if (!r.ok) throw new Error(STALE)
      return r
    }
    const [meta, bin] = await Promise.all([
      get('meta.json').then((r) => r.json() as Promise<{ items: Item[] }>),
      get('fp.bin').then((r) => r.arrayBuffer()),
    ])
    if (bin.byteLength !== meta.items.length * DIM) throw new Error(STALE)
    return { ix: makeIndex(new Uint8Array(bin), (i) => meta.items[i].r), items: meta.items }
  })()
  // a failed download (flaky network) shouldn't stick: the next scan tries again
  ready.catch(() => { ready = null })
  return ready
}

self.onmessage = async (e: MessageEvent<ScanRequest | { type: 'warm' }>) => {
  if (e.data.type === 'warm') { load().catch(() => {}); return }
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
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const img = { data, width, height }
    // a copy scaled down for tile detection
    let small
    if (bitmap.width > W) {
      const h = Math.round((bitmap.height * W) / bitmap.width)
      const c2 = new OffscreenCanvas(W, h).getContext('2d', { willReadFrequently: true })!
      c2.imageSmoothingQuality = 'high'
      c2.drawImage(bitmap, 0, 0, W, h)
      const s = c2.getImageData(0, 0, W, h)
      small = { data: s.data, width: W, height: h }
    }
    bitmap.close()
    lap('decode')
    const scan = scanImage(ix, items, img, ms, small)
    lap('scan')
    self.postMessage({ type: 'result', id, tiles: scan.tiles.length, itemType: scan.itemType, matches: scan.matches, items: scan.items, unsure: scan.matches.filter((m) => !m.sure).map((m) => items[m.index].i), ms } satisfies ScanResult)
  } catch (err) {
    self.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) } satisfies ScanError)
  }
}
