// Nearest-neighbour search over catalog fingerprints (cosine similarity on int8 vectors).

import { DIM, norm, fingerprintTile, type Rect, type Rgba } from './fingerprint.ts'

export type FpIndex = {
  /** DIM int8 values per item, in catalog order */
  fp: Int8Array
  norms: Float32Array
  count: number
}

export function makeIndex(fp: Int8Array): FpIndex {
  const count = Math.floor(fp.length / DIM)
  const norms = new Float32Array(count)
  for (let i = 0; i < count; i++) norms[i] = norm(fp, i * DIM)
  return { fp, norms, count }
}

export type Hit = { index: number; score: number }

/** Best k matches for a query fingerprint. `allow` can restrict the search (e.g. by rarity). */
export function topK(ix: FpIndex, q: Int8Array, k = 5, allow?: (i: number) => boolean): Hit[] {
  const qn = norm(q)
  const best: Hit[] = []
  const { fp, norms, count } = ix
  for (let i = 0; i < count; i++) {
    if (allow && !allow(i)) continue
    let dot = 0
    const o = i * DIM
    for (let j = 0; j < DIM; j++) dot += q[j] * fp[o + j]
    const score = dot / (qn * norms[i])
    if (best.length < k || score > best[best.length - 1].score) {
      best.push({ index: i, score })
      best.sort((a, b) => b.score - a.score)
      if (best.length > k) best.pop()
    }
  }
  return best
}


/**
 * Matches one tile, trying the rect and a few slightly shifted and scaled copies of it, since
 * tile edges found in a screenshot are only accurate to a few pixels. Keeps each item's best score.
 */
export function matchTile(ix: FpIndex, img: Rgba, r: Rect, k = 5, allow?: (i: number) => boolean): Hit[] {
  const d = 0.03
  const variants: Rect[] = [r]
  for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) variants.push({ ...r, x: r.x + dx * r.w, y: r.y + dy * r.h })
  for (const s of [0.96, 1.04]) variants.push({ x: r.x + (r.w * (1 - s)) / 2, y: r.y + (r.h * (1 - s)) / 2, w: r.w * s, h: r.h * s })
  const best = new Map<number, number>()
  for (const v of variants) for (const h of topK(ix, fingerprintTile(img, v), k, allow)) {
    if ((best.get(h.index) ?? -1) < h.score) best.set(h.index, h.score)
  }
  return [...best].map(([index, score]) => ({ index, score })).sort((a, b) => b.score - a.score).slice(0, k)
}
