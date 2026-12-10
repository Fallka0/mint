// Finds the catalog items that best explain a locker tile.
//
// For a candidate icon (coverage a and premultiplied colour P per cell) the tile should look
// like P + (1 − a)·B, with B the tile's background colour. B is solved per candidate and channel
// by least squares, pulled towards the screenshot's usual background (`bg`) so a candidate that
// covers almost the whole tile can't pick an arbitrary one. The error left over (RMS, 0..255)
// is the match quality: lower is better.

import { CELLS, DIM, USE, fingerprintTile, type Rect, type Rgba } from './fingerprint.ts'

export type FpIndex = { fp: Uint8Array; count: number }

export function makeIndex(fp: Uint8Array): FpIndex {
  return { fp, count: Math.floor(fp.length / DIM) }
}

export type Hit = { index: number; err: number }

/** How strongly B is pulled towards `bg`, in cells' worth of evidence. */
const PRIOR = 6

/** RMS error of explaining tile colours `t` with item i on its best background. */
function errorOf(fp: Uint8Array, i: number, t: Float32Array, bg: [number, number, number] | null): number {
  const o = i * DIM
  let used = 0, err = 0
  for (let c = 0; c < 3; c++) {
    // B = Σ (1−a)(t−P) / Σ (1−a)²  (+ prior)
    let num = 0, den = 0
    for (let k = 0; k < CELLS; k++) {
      if (!USE[k]) continue
      const q = 1 - fp[o + k * 4] / 255
      num += q * (t[k * 3 + c] - fp[o + k * 4 + 1 + c]); den += q * q
    }
    if (bg) { num += PRIOR * bg[c]; den += PRIOR }
    const B = den > 1e-6 ? num / den : 0
    for (let k = 0; k < CELLS; k++) {
      if (!USE[k]) continue
      const q = 1 - fp[o + k * 4] / 255
      const d = t[k * 3 + c] - fp[o + k * 4 + 1 + c] - q * B
      err += d * d; used++
    }
  }
  return Math.sqrt(err / used)
}

/** Best k items for a tile fingerprint. `allow` can restrict the search (e.g. to one type). */
export function topK(ix: FpIndex, t: Float32Array, k = 5, allow?: (i: number) => boolean, bg: [number, number, number] | null = null): Hit[] {
  const best: Hit[] = []
  for (let i = 0; i < ix.count; i++) {
    if (allow && !allow(i)) continue
    const err = errorOf(ix.fp, i, t, bg)
    if (best.length < k || err < best[best.length - 1].err) {
      best.push({ index: i, err })
      best.sort((a, b) => a.err - b.err)
      if (best.length > k) best.pop()
    }
  }
  return best
}

/**
 * Matches one tile. Tile edges and the icon's placement are only accurate to a few pixels, so the
 * best candidates for the tile as found are re-scored on slightly shifted and scaled crops, and
 * each keeps its best error. (Only the shortlist is re-scored: that's most of the speed.)
 */
export function matchTile(ix: FpIndex, img: Rgba, r: Rect, k = 5, allow?: (i: number) => boolean, bg: [number, number, number] | null = null): Hit[] {
  const shortlist = topK(ix, fingerprintTile(img, r), 40, allow, bg)
  const d = 0.025
  const variants: Rect[] = []
  for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) variants.push({ ...r, x: r.x + dx * r.h, y: r.y + dy * r.h })
  for (const s of [0.95, 1.05]) variants.push({ x: r.x + (r.w * (1 - s)) / 2, y: r.y, w: r.w * s, h: r.h * s })
  for (const v of variants) {
    const t = fingerprintTile(img, v)
    for (const h of shortlist) h.err = Math.min(h.err, errorOf(ix.fp, h.index, t, bg))
  }
  return shortlist.sort((a, b) => a.err - b.err).slice(0, k)
}

/**
 * The screenshot's usual tile background: the most common colour along the tiles' upper side
 * edges, where characters rarely reach. Null if there's no clear majority.
 */
export function commonBackground(img: Rgba, tiles: Rect[]): [number, number, number] | null {
  const votes = new Map<number, { n: number; r: number; g: number; b: number }>()
  let total = 0
  for (const t of tiles) for (const u of [0.08, 0.92]) for (const v of [0.1, 0.2, 0.3, 0.4]) {
    const x = Math.round(t.x + u * t.w), y = Math.round(t.y + v * t.h)
    const o = (y * img.width + x) * 4
    const r = img.data[o], g = img.data[o + 1], b = img.data[o + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const e = votes.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += r; e.g += g; e.b += b; votes.set(key, e)
    total++
  }
  const top = [...votes.values()].sort((a, b) => b.n - a.n)[0]
  return top && top.n >= total * 0.25 ? [top.r / top.n, top.g / top.n, top.b / top.n] : null
}
