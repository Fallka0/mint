// Scans one screenshot: finds the tiles, works out which item type the tab shows, and matches
// every tile. Shared by the browser worker and the Node test scripts, so both run the same code.

import { TAB_GROUP, type Item, type ItemType } from '../catalog.ts'
import { detectTiles } from './grid.ts'
import { commonBackground, matchTile, topK, type FpIndex, type Hit } from './matcher.ts'
import { fingerprintTile, type Rect, type Rgba } from './fingerprint.ts'

export type TileMatch = { rect: Rect; index: number; err: number; next: number; sure: boolean }
export type ImageScan = { tiles: Rect[]; itemType: ItemType | null; matches: TileMatch[]; items: Item[] }

/**
 * A match counts when it explains the tile well (RMS error, 0..255), or reasonably well and
 * clearly better than the runner-up (tiles on series backgrounds fit less tightly).
 * Tuned on real iPad screenshots: every match was correct and passed.
 */
export function isSure(best: Hit, next: Hit | undefined) {
  return best.err < 18 || (best.err < 48 && (!next || next.err / best.err >= 1.25))
}

/** Locker tiles that aren't items: the "use default" hanger and the shuffle tile. */
const NOT_ITEMS = new Set(['Default', 'Random'])

/**
 * `small`, if given, is the same screenshot already scaled to the detection width (browsers can
 * do that on the GPU). `ms`, if given, receives how long each stage took.
 */
export function scanImage(ix: FpIndex, items: Item[], img: Rgba, ms?: Record<string, number>, small?: Rgba): ImageScan {
  let t0 = performance.now()
  const lap = (k: string) => { if (ms) { const n = performance.now(); ms[k] = Math.round(n - t0); t0 = n } }
  const k = small ? img.width / small.width : 1
  const tiles = detectTiles(small ?? img).map((r) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k }))
  lap('detect')
  const bg = commonBackground(img, tiles)

  // A locker tab shows one item type (the Emotes tab a group of them). Find it from a sample of
  // tiles searched against everything, then search each tile within that group only (several
  // times faster). Some items look identical across types (a mic as back bling and as pickaxe),
  // so the sample has to be big enough for the real type to win clearly.
  const votes = new Map<ItemType, number>()
  // sample tiles spread over the grid, in an order that covers it evenly early on
  const order = [...Array(tiles.length).keys()].sort((a, b) => bitReverse(a) - bitReverse(b)).slice(0, 16)
  for (const n of order) {
    const [best] = topK(ix, fingerprintTile(img, tiles[n]), 1, undefined, bg)
    if (!best || best.err > 30 || NOT_ITEMS.has(items[best.index].n)) continue
    const t = TAB_GROUP[items[best.index].t]?.[0] ?? items[best.index].t
    votes.set(t, (votes.get(t) ?? 0) + 1)
    // stop once one type clearly leads
    const [first = 0, second = 0] = [...votes.values()].sort((x, y) => y - x)
    if (first >= 6 && first >= 4 * second) break
  }
  const itemType = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  lap('vote')
  const group = itemType ? new Set(TAB_GROUP[itemType] ?? [itemType]) : null
  const allow = group ? (i: number) => group.has(items[i].t) : undefined

  const matches: TileMatch[] = []
  for (const rect of tiles) {
    const [best, next] = matchTile(ix, img, rect, 2, allow, bg)
    if (!best || NOT_ITEMS.has(items[best.index].n)) continue
    matches.push({ rect, index: best.index, err: best.err, next: next?.err ?? Infinity, sure: isSure(best, next) })
  }
  lap('match')
  return { tiles, itemType, matches, items: matches.filter((m) => m.sure).map((m) => items[m.index]) }
}

/** Reverses the low 8 bits: 0, 128, 64, 192, … spreads a sample over a range evenly. */
function bitReverse(n: number) {
  let r = 0
  for (let i = 0; i < 8; i++) r = (r << 1) | ((n >> i) & 1)
  return r
}
