// Image fingerprints for matching locker tiles to catalog icons.
//
// An icon from the catalog has a transparent background; the same art in the locker sits on
// a rarity-coloured background. So a fingerprint describes only the item itself: a G×G grid
// where each cell holds how much of it is covered by the item and the item's mean colour there.
// For icons, coverage comes from the alpha channel. For tiles, the background is estimated
// row by row from the tile's left and right edges and subtracted.
//
// Pure functions on RGBA buffers, shared by the Node build scripts and the browser worker.

export const S = 48 // working resolution
export const G = 8 // grid cells per side
export const DIM = G * G * 4

export type Rgba = { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
export type Rect = { x: number; y: number; w: number; h: number }

type Planes = { r: Float32Array; g: Float32Array; b: Float32Array; a: Float32Array }

/** Box-filter resample of a rect of the image to S×S planes in 0..1. */
function resample(img: Rgba, rect: Rect): Planes {
  const r = new Float32Array(S * S), g = new Float32Array(S * S), b = new Float32Array(S * S), a = new Float32Array(S * S)
  const { data, width, height } = img
  for (let ty = 0; ty < S; ty++) {
    const y0 = Math.max(0, Math.floor(rect.y + (ty * rect.h) / S))
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(rect.y + ((ty + 1) * rect.h) / S)))
    for (let tx = 0; tx < S; tx++) {
      const x0 = Math.max(0, Math.floor(rect.x + (tx * rect.w) / S))
      const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(rect.x + ((tx + 1) * rect.w) / S)))
      let sr = 0, sg = 0, sb = 0, sa = 0, n = 0
      for (let y = y0; y < y1; y++) {
        let o = (y * width + x0) * 4
        for (let x = x0; x < x1; x++, o += 4) {
          const al = data[o + 3] / 255
          // premultiply so transparent pixels don't leak their (often garbage) colour
          sr += data[o] * al; sg += data[o + 1] * al; sb += data[o + 2] * al; sa += al; n++
        }
      }
      const k = ty * S + tx
      if (sa > 0) { r[k] = sr / sa / 255; g[k] = sg / sa / 255; b[k] = sb / sa / 255 }
      a[k] = n ? sa / n : 0
    }
  }
  return { r, g, b, a }
}

/** Solves the n×n system A·x = b in place (Gaussian elimination, partial pivoting). */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    ;[A[c], A[p]] = [A[p], A[c]]
    ;[b[c], b[p]] = [b[p], b[c]]
    const d = A[c][c] || 1e-9
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / d
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]
      b[r] -= f * b[c]
    }
  }
  const x = new Array(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]
    x[r] = s / (A[r][r] || 1e-9)
  }
  return x
}

const BASIS = (() => {
  // quadratic surface terms per pixel: 1, x, y, x², y², xy (x, y in -1..1)
  const out: number[][] = []
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (2 * x) / (S - 1) - 1, v = (2 * y) / (S - 1) - 1
    out.push([1, u, v, u * u, v * v, u * v])
  }
  return out
})()

/**
 * Coverage of the item per pixel. The tile background is a smooth gradient (often lighter in
 * the middle), so it is modelled as a quadratic surface per channel, fitted by reweighted
 * least squares: start from the edges, then keep refitting to the pixels that look like it.
 */
function estimateMask(p: Planes): Float32Array {
  const N = S * S
  const w = new Float32Array(N)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const edge = Math.min(x, y, S - 1 - x, S - 1 - y)
    w[y * S + x] = edge < 3 ? 1 : 0.05
  }
  const planes = [p.r, p.g, p.b]
  let fit: number[][] = []
  const resid = new Float32Array(N)
  for (let iter = 0; iter < 4; iter++) {
    fit = planes.map((ch) => {
      const A = Array.from({ length: 6 }, () => new Array(6).fill(0))
      const b = new Array(6).fill(0)
      for (let k = 0; k < N; k++) {
        const wk = w[k]
        if (wk < 1e-3) continue
        const f = BASIS[k]
        for (let i = 0; i < 6; i++) {
          b[i] += wk * f[i] * ch[k]
          for (let j = 0; j < 6; j++) A[i][j] += wk * f[i] * f[j]
        }
      }
      for (let i = 0; i < 6; i++) A[i][i] += 1e-4 // keep it well-posed
      return solve(A, b)
    })
    for (let k = 0; k < N; k++) {
      const f = BASIS[k]
      let d2 = 0
      for (let c = 0; c < 3; c++) {
        let bgv = 0
        for (let i = 0; i < 6; i++) bgv += fit[c][i] * f[i]
        d2 += (planes[c][k] - bgv) ** 2
      }
      resid[k] = Math.sqrt(d2)
      w[k] = Math.exp(-((resid[k] / 0.06) ** 2))
    }
  }
  const m = new Float32Array(N)
  for (let k = 0; k < N; k++) m[k] = Math.min(1, Math.max(0, (resid[k] - 0.07) / 0.15))
  return m
}

function features(p: Planes, mask: Float32Array): Int8Array {
  const out = new Int8Array(DIM)
  const c = S / G
  const q = (v: number) => Math.max(-127, Math.min(127, Math.round(v)))
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    let sm = 0, sr = 0, sg = 0, sb = 0
    for (let y = gy * c; y < (gy + 1) * c; y++) for (let x = gx * c; x < (gx + 1) * c; x++) {
      const k = y * S + x, w = mask[k]
      sm += w; sr += p.r[k] * w; sg += p.g[k] * w; sb += p.b[k] * w
    }
    const cov = sm / (c * c)
    const o = (gy * G + gx) * 4
    out[o] = q(cov * 90)
    if (sm > 1e-3) {
      const r = sr / sm, g = sg / sm, b = sb / sm
      // opponent colour space: lightness and two colour differences
      out[o + 1] = q(((r + g + b) / 3) * cov * 110)
      out[o + 2] = q((r - g) * cov * 140)
      out[o + 3] = q(((r + g) / 2 - b) * cov * 140)
    }
  }
  return out
}

/** Fingerprint of a catalog icon (transparent background). */
export function fingerprintIcon(img: Rgba): Int8Array {
  const p = resample(img, { x: 0, y: 0, w: img.width, h: img.height })
  return features(p, p.a)
}

/** Fingerprint of a locker tile cut from a screenshot (opaque, rarity background). */
export function fingerprintTile(img: Rgba, rect: Rect): Int8Array {
  const p = resample(img, rect)
  return features(p, estimateMask(p))
}

/** Mean colour of a tile's edges: the rarity background, used as a prior. */
export function edgeColor(img: Rgba, rect: Rect): [number, number, number] {
  const p = resample(img, rect)
  let r = 0, g = 0, b = 0, n = 0
  for (let y = 0; y < S; y++) for (const x of [0, 1, S - 2, S - 1]) {
    const k = y * S + x
    r += p.r[k]; g += p.g[k]; b += p.b[k]; n++
  }
  return [r / n, g / n, b / n]
}

export function norm(v: Int8Array, off = 0): number {
  let s = 0
  for (let i = 0; i < DIM; i++) s += v[off + i] * v[off + i]
  return Math.sqrt(s) || 1
}
