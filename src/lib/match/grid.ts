// Finds the item tiles in a locker screenshot.
//
// Locker tiles form a regular grid, so their borders make the column and row edge profiles
// periodic. We find the period (tile pitch) and phase on each axis by autocorrelation, cut the
// image into cells along it, and keep the cells whose borders actually show a tile edge.
//
// First version: tuned on synthetic screenshots, to be re-tuned on real ones.

import type { Rect, Rgba } from './fingerprint.ts'

const W = 1280 // analysis width

type Gray = { L: Float32Array; w: number; h: number; scale: number }

function toGray(img: Rgba): Gray {
  const scale = img.width / W
  const w = W, h = Math.max(1, Math.round(img.height / scale))
  const L = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y + 0.5) * scale))
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.width - 1, Math.floor((x + 0.5) * scale))
      const o = (sy * img.width + sx) * 4
      L[y * w + x] = (0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]) / 255
    }
  }
  return { L, w, h, scale }
}

function highpass(v: Float32Array, win: number): Float32Array {
  const out = new Float32Array(v.length)
  for (let i = 0; i < v.length; i++) {
    let s = 0, n = 0
    for (let j = Math.max(0, i - win); j <= Math.min(v.length - 1, i + win); j++) { s += v[j]; n++ }
    out[i] = Math.max(0, v[i] - s / n)
  }
  return out
}

/** Pitch and phase of the strongest periodic pattern in a profile. */
function periodic(profile: Float32Array, minP: number, maxP: number) {
  const h = highpass(profile, Math.round(maxP / 2))
  const n = h.length
  const r: number[] = []
  let best = 0
  for (let l = minP; l <= maxP && l < n / 2; l++) {
    let s = 0
    for (let i = 0; i + l < n; i++) s += h[i] * h[i + l]
    r[l] = s / (n - l)
    best = Math.max(best, r[l])
  }
  if (best <= 0) return null
  // the smallest lag close to the best one (multiples of the pitch also correlate)
  let p = minP
  for (let l = minP; l < r.length; l++) if (r[l] !== undefined && r[l] >= 0.8 * best) {
    // refine to the local maximum around l
    p = l
    while (r[p + 1] !== undefined && r[p + 1] > r[p]) p++
    break
  }
  let o = 0, os = -1
  for (let c = 0; c < p; c++) {
    let s = 0
    for (let i = c; i < n; i += p) s += h[i] + (h[i - 1] ?? 0) * 0.5 + (h[i + 1] ?? 0) * 0.5
    if (s > os) { os = s; o = c }
  }
  return { p, o }
}

/**
 * Where tiles start and end relative to the grid borders. Folding the edge profile onto one
 * period averages every border of the grid: around a border there are two edges with the gap
 * between them (the previous tile's end, then the next tile's start). Offsets are relative to
 * the border, so a cell [b, b+p] becomes the tile [b+start, b+p+end].
 */
function fold(profile: Float32Array, p: number, o: number) {
  const R = Math.max(2, Math.round(p * 0.2))
  const h = highpass(profile, Math.round(p / 2))
  const f: number[] = []
  for (let d = -R; d <= R; d++) {
    let s = 0, n = 0
    for (let c = o; c < h.length; c += p) if (c + d >= 0 && c + d < h.length) { s += h[c + d]; n++ }
    f.push(n ? s / n : 0)
  }
  const max = Math.max(...f)
  const peaks = f.map((v, i) => ({ d: i - R, v })).filter((e, i) => e.v >= max * 0.45 && e.v >= (f[i - 1] ?? 0) && e.v >= (f[i + 1] ?? 0))
  if (peaks.length < 2) return { start: 0, end: 0 }
  // the two strongest peaks, in order: end of the previous tile, start of the next
  const [e1, e2] = [...peaks].sort((x, y) => y.v - x.v).slice(0, 2).sort((x, y) => x.d - y.d)
  return { start: e2.d, end: e1.d }
}

export function detectTiles(img: Rgba): Rect[] {
  const g = toGray(img)
  const { L, w, h } = g
  const px = new Float32Array(w), py = new Float32Array(h)
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x
    gx[k] = Math.abs(L[k + 1] - L[k - 1])
    gy[k] = Math.abs(L[k + w] - L[k - w])
    px[x] += gx[k]; py[y] += gy[k]
  }
  const cx = periodic(px, Math.round(w / 16), Math.round(w / 3))
  const cy = periodic(py, Math.round(w / 16), Math.round(w / 3))
  if (!cx || !cy) return []

  // Average gradient over the image, to judge whether a cell border is a real tile edge.
  let gm = 0
  for (let k = 0; k < gx.length; k++) gm += gx[k] + gy[k]
  gm /= gx.length * 2

  const lineStrength = (ax: number, ay: number, bx: number, by: number, vertical: boolean) => {
    const x0 = Math.round(ax), y0 = Math.round(ay), x1 = Math.round(bx), y1 = Math.round(by)
    let s = 0, n = 0
    for (let y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
      const k = y * w + x
      // best of the 3-pixel band around the line
      s += vertical ? Math.max(gx[k], gx[k - 1] ?? 0, gx[k + 1] ?? 0) : Math.max(gy[k], gy[k - w] ?? 0, gy[k + w] ?? 0)
      n++
    }
    return n ? s / n : 0
  }

  const fx = fold(px, cx.p, cx.o), fy = fold(py, cy.p, cy.o)
  const tiles: Rect[] = []
  const inset = 0.01
  for (let y0 = cy.o - cy.p * Math.floor(cy.o / cy.p); y0 + cy.p <= h; y0 += cy.p) {
    for (let x0 = cx.o - cx.p * Math.floor(cx.o / cx.p); x0 + cx.p <= w; x0 += cx.p) {
      const x1 = x0 + cx.p, y1 = y0 + cy.p
      const span = 0.15
      const edges = [
        lineStrength(x0, y0 + cy.p * span, x0, y1 - cy.p * span, true),
        lineStrength(x1, y0 + cy.p * span, x1, y1 - cy.p * span, true),
        lineStrength(x0 + cx.p * span, y0, x1 - cx.p * span, y0, false),
        lineStrength(x0 + cx.p * span, y1, x1 - cx.p * span, y1, false),
      ].map((v) => v / gm)
      // a tile shows an edge on at least three sides
      if (edges.filter((e) => e > 2.2).length < 3) continue
      const l = x0 + fx.start, r = x1 + fx.end
      const t = y0 + fy.start, b = y1 + fy.end
      const iw = r - l, ih = b - t
      tiles.push({
        x: (l + iw * inset) * g.scale,
        y: (t + ih * inset) * g.scale,
        w: iw * (1 - 2 * inset) * g.scale,
        h: ih * (1 - 2 * inset) * g.scale,
      })
    }
  }
  return tiles
}
