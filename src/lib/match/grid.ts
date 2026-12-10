// Finds the item tiles in a locker screenshot.
//
// Locker tiles sit in a regular grid with narrow gaps of plain background between them. A column
// of pixels that runs down a gap stays smooth for the whole height of the grid; a column through
// a tile is broken at every tile's top and bottom edge, so its longest smooth stretch is at most
// one tile tall. That contrast holds whatever else is on screen (the character preview, menus).
// So per column we take the longest smooth vertical run, find the comb of narrow gaps and
// equal-width tile columns, then do the same along rows within the grid's columns.
// Rows or columns cut off by the screen edge come out shorter than the rest and are dropped.

import type { Rect, Rgba } from './fingerprint.ts'

/** Width tile detection works at. Callers can pass an image already scaled to it. */
export const W = 1280
const EDGE = 0.045 // colour change between neighbouring pixels that counts as an edge

/** Per pixel: 1 where the colour changes sharply. The image is area-averaged down to the analysis
 * width and lightly blurred first, so JPEG noise in the plain gaps doesn't count as an edge. */
function edgeMap(img: Rgba) {
  const scale = img.width / W
  const w = W, h = Math.max(3, Math.round(img.height / scale))
  const raw = new Float32Array(w * h * 3)
  for (let y = 0; y < h; y++) {
    const sy0 = Math.floor(y * scale), sy1 = Math.min(img.height, Math.max(sy0 + 1, Math.floor((y + 1) * scale)))
    for (let x = 0; x < w; x++) {
      const sx0 = Math.floor(x * scale), sx1 = Math.min(img.width, Math.max(sx0 + 1, Math.floor((x + 1) * scale)))
      let r = 0, g = 0, b = 0, n = 0
      for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) {
        const o = (sy * img.width + sx) * 4
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; n++
      }
      const k = (y * w + x) * 3
      raw[k] = r / n / 255; raw[k + 1] = g / n / 255; raw[k + 2] = b / n / 255
    }
  }
  // 3×3 box blur
  const rgb = new Float32Array(raw.length)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) {
    let s = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += raw[((y + dy) * w + x + dx) * 3 + c]
    rgb[(y * w + x) * 3 + c] = s / 9
  }
  const E = new Uint8Array(w * h)
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    let m = 0
    for (let c = 0; c < 3; c++) {
      const k = (y * w + x) * 3 + c
      m = Math.max(m, Math.abs(rgb[k + 3] - rgb[k - 3]), Math.abs(rgb[k + w * 3] - rgb[k - w * 3]))
    }
    E[y * w + x] = m > EDGE ? 1 : 0
  }
  return { E, w, h, scale }
}

/** Longest run without edges, per column (vertical) or per row (horizontal) within [from, to). */
function longestRuns(E: Uint8Array, w: number, h: number, vertical: boolean, from: number, to: number) {
  const n = vertical ? w : h, len = vertical ? h : w
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let best = 0, cur = 0
    for (let j = Math.max(0, from); j < Math.min(len, to); j++) {
      const e = vertical ? E[j * w + i] : E[i * w + j]
      cur = e ? 0 : cur + 1
      if (cur > best) best = cur
    }
    out[i] = best
  }
  return out
}

type Span = [number, number]

/**
 * Splits a run profile into tile spans: stretches with short runs (tiles) separated by narrow
 * stretches with long runs (gaps). Returns the longest sequence of evenly sized tile spans.
 */
function comb(runs: Float32Array, limit: number): Span[] {
  let best: Span[] = []
  // the gap/tile threshold depends on grid size; try a few and keep the most regular result
  for (const f of [0.12, 0.18, 0.25, 0.33, 0.45]) {
    const t = limit * f
    const spans: Span[] = []
    let start = -1
    for (let i = 0; i <= runs.length; i++) {
      const tile = i < runs.length && runs[i] < t
      if (tile && start < 0) start = i
      if (!tile && start >= 0) { spans.push([start, i]); start = -1 }
    }
    // group neighbours separated by narrow gaps
    let group: Span[] = []
    const flush = () => {
      if (group.length >= 2) {
        const sizes = group.map(([a, b]) => b - a).sort((a, b) => a - b)
        const med = sizes[sizes.length >> 1]
        const even = group.filter(([a, b]) => Math.abs(b - a - med) <= med * 0.05 && med >= W / 40)
        if (even.length > best.length) best = even
      }
      group = []
    }
    for (const s of spans) {
      const prev = group[group.length - 1]
      if (prev && s[0] - prev[1] > (prev[1] - prev[0]) * 0.4) flush()
      group.push(s)
    }
    flush()
  }
  return best
}

export function detectTiles(img: Rgba): Rect[] {
  const { E, w, h, scale } = edgeMap(img)
  const cols = comb(longestRuns(E, w, h, true, 0, h), h)
  if (cols.length < 2) return []
  const x0 = cols[0][0], x1 = cols[cols.length - 1][1]
  const rows = comb(longestRuns(E, w, h, false, x0, x1), x1 - x0)
  if (rows.length < 1) return []
  const tiles: Rect[] = []
  // the blur widens every edge by about a pixel on each side
  for (const [t, b] of rows) for (const [l, r] of cols) {
    tiles.push({ x: (l + 1) * scale, y: (t + 1) * scale, w: (r - l - 2) * scale, h: (b - t - 2) * scale })
  }
  return tiles
}
