// Finds the catalog items that best explain a locker tile.
//
// For a candidate icon (coverage a and premultiplied colour P per cell) the tile should look
// like P + (1 − a)·B, with B the tile's background. Which background depends on the item: most
// sit on the screenshot's flat colour, series items (Icon, Gaming Legends, Marvel, …) on their
// series art, for which we have templates learned from real screenshots (backgrounds.ts).
// B = template + δ, with a uniform δ solved per candidate and channel by least squares and
// pulled towards the expected value: the screenshot's usual colour for flat backgrounds, zero
// for templates. The error left over (RMS, 0..255) is the match quality: lower is better.

import { CELLS, DIM, G, USE, fingerprintTile, type Rect, type Rgba } from './fingerprint.ts'
import { BACKGROUNDS } from './backgrounds.ts'

export type FpIndex = {
  fp: Uint8Array
  count: number
  /** per item: index into `templates`, or 255 for a flat background */
  tpl: Uint8Array
  templates: Float32Array[]
  /** the same fingerprints at CG×CG: a (0..1), P per cell, for a fast first pass */
  coarse: Float32Array
  coarseTemplates: Float32Array[]
}

/** Coarse grid: every CF×CF block of cells averaged into one. */
const CF = 3
const CG = G / CF
const CCELLS = CG * CG
/** For each coarse cell, the fine cells in it that are used for matching. */
const BLOCKS: number[][] = Array.from({ length: CCELLS }, (_, c) => {
  const cx = c % CG, cy = Math.floor(c / CG), out: number[] = []
  for (let y = 0; y < CF; y++) for (let x = 0; x < CF; x++) {
    const k = (cy * CF + y) * G + cx * CF + x
    if (USE[k]) out.push(k)
  }
  return out
})
/** How many fine cells each coarse cell stands for (its weight in the error). */
const BLOCK_W = Float32Array.from(BLOCKS, (b) => b.length)

/** Averages a per-cell rgb array (CELLS × 3) to the coarse grid. */
function coarsen(v: ArrayLike<number>, stride = 3, off = 0): Float32Array {
  const out = new Float32Array(CCELLS * 3)
  for (let c = 0; c < CCELLS; c++) {
    const b = BLOCKS[c]
    if (!b.length) continue
    for (let ch = 0; ch < 3; ch++) {
      let s = 0
      for (const k of b) s += v[k * stride + off + ch]
      out[c * 3 + ch] = s / b.length
    }
  }
  return out
}

const FLAT = 255

/** `rarity` gives each item's rarity or series (Item.r), to pick its background template. */
export function makeIndex(fp: Uint8Array, rarity?: (i: number) => string): FpIndex {
  const count = Math.floor(fp.length / DIM)
  const keys = Object.keys(BACKGROUNDS)
  const templates = keys.map((k) => Float32Array.from(BACKGROUNDS[k]))
  const tpl = new Uint8Array(count).fill(FLAT)
  if (rarity) for (let i = 0; i < count; i++) { const k = keys.indexOf(rarity(i)); if (k >= 0) tpl[i] = k }
  const coarse = new Float32Array(count * CCELLS * 4)
  for (let i = 0; i < count; i++) {
    const o = i * DIM
    for (let c = 0; c < CCELLS; c++) {
      const b = BLOCKS[c]
      if (!b.length) continue
      let a = 0, r = 0, g = 0, bl = 0
      for (const k of b) { a += fp[o + k * 4]; r += fp[o + k * 4 + 1]; g += fp[o + k * 4 + 2]; bl += fp[o + k * 4 + 3] }
      const n = b.length, q = (i * CCELLS + c) * 4
      coarse[q] = a / n / 255; coarse[q + 1] = r / n; coarse[q + 2] = g / n; coarse[q + 3] = bl / n
    }
  }
  return { fp, count, tpl, templates, coarse, coarseTemplates: templates.map((t) => coarsen(t)) }
}

export type Hit = { index: number; err: number }

/** How strongly B is pulled towards `bg`, in cells' worth of evidence. */
const PRIOR = 6

/** RMS error of explaining tile colours `t` with item i on its best background. */
function errorOf(ix: FpIndex, i: number, t: Float32Array, bg: [number, number, number] | null): number {
  const fp = ix.fp, o = i * DIM
  const T = ix.tpl[i] === FLAT ? null : ix.templates[ix.tpl[i]]
  const prior = T ? ZERO : bg
  let used = 0, err = 0
  for (let c = 0; c < 3; c++) {
    // δ = Σ q(t − P − qT) / Σ q²  (+ prior), q = 1 − a
    let num = 0, den = 0
    for (let k = 0; k < CELLS; k++) {
      if (!USE[k]) continue
      const q = 1 - fp[o + k * 4] / 255
      num += q * (t[k * 3 + c] - fp[o + k * 4 + 1 + c] - (T ? q * T[k * 3 + c] : 0)); den += q * q
    }
    if (prior) { num += PRIOR * prior[c]; den += PRIOR }
    const d0 = den > 1e-6 ? num / den : 0
    for (let k = 0; k < CELLS; k++) {
      if (!USE[k]) continue
      const q = 1 - fp[o + k * 4] / 255
      const d = t[k * 3 + c] - fp[o + k * 4 + 1 + c] - q * ((T ? T[k * 3 + c] : 0) + d0)
      err += d * d; used++
    }
  }
  return Math.sqrt(err / used)
}

const ZERO: [number, number, number] = [0, 0, 0]

/** errorOf on the coarse grid: same model, about a tenth of the work. */
function coarseErrorOf(ix: FpIndex, i: number, t: Float32Array, bg: [number, number, number] | null): number {
  const f = ix.coarse, o = i * CCELLS * 4
  const T = ix.tpl[i] === FLAT ? null : ix.coarseTemplates[ix.tpl[i]]
  const prior = T ? ZERO : bg
  let err = 0
  for (let c = 0; c < 3; c++) {
    let num = 0, den = 0
    for (let k = 0; k < CCELLS; k++) {
      const w = BLOCK_W[k], q = 1 - f[o + k * 4]
      num += w * q * (t[k * 3 + c] - f[o + k * 4 + 1 + c] - (T ? q * T[k * 3 + c] : 0)); den += w * q * q
    }
    if (prior) { num += PRIOR * prior[c]; den += PRIOR }
    const d0 = den > 1e-6 ? num / den : 0
    for (let k = 0; k < CCELLS; k++) {
      const q = 1 - f[o + k * 4]
      const d = t[k * 3 + c] - f[o + k * 4 + 1 + c] - q * ((T ? T[k * 3 + c] : 0) + d0)
      err += BLOCK_W[k] * d * d
    }
  }
  return err
}

/** How many candidates the coarse pass hands to the full comparison. */
const SHORTLIST = 150

/** Best k items for a tile fingerprint. `allow` can restrict the search (e.g. to one type). */
export function topK(ix: FpIndex, t: Float32Array, k = 5, allow?: (i: number) => boolean, bg: [number, number, number] | null = null): Hit[] {
  // coarse pass over everything allowed, keeping the SHORTLIST best
  const tc = coarsen(t)
  const errs = new Float32Array(ix.count).fill(Infinity)
  for (let i = 0; i < ix.count; i++) if (!allow || allow(i)) errs[i] = coarseErrorOf(ix, i, tc, bg)
  const n = Math.min(SHORTLIST, ix.count)
  const cut = [...errs].sort((a, b) => a - b)[n - 1]
  const best: Hit[] = []
  for (let i = 0; i < ix.count; i++) {
    if (!(errs[i] <= cut)) continue
    const err = errorOf(ix, i, t, bg)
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
    for (const h of shortlist) h.err = Math.min(h.err, errorOf(ix, h.index, t, bg))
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
