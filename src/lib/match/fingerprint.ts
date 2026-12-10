// Image fingerprints for matching locker tiles to catalog icons.
//
// A catalog icon has a transparent background; in the locker the same art sits on a background
// (usually flat blue, sometimes a series pattern). For each icon we store, per cell of a G×G
// grid, how much of the cell the item covers (a) and its colour premultiplied by that (P = a·c).
// A tile cell then should look like P + (1 − a)·B for some background colour B, which the
// matcher solves for per candidate. No mask has to be guessed from the screenshot.
//
// Locker tiles are portrait: the square icon is scaled to the tile's height and centred, so its
// sides are cut off. Both sides are fingerprinted over the same central strip of the icon (CROP),
// measured on real iPad screenshots of the Chapter 7 locker.
//
// Pure functions on RGBA buffers, shared by the Node build scripts and the browser worker.

export const S = 48 // working resolution
export const G = 12 // grid cells per side
export const CELLS = G * G
/** Bytes per catalog fingerprint: a, Pr, Pg, Pb per cell. */
export const DIM = CELLS * 4

export type Rgba = { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
export type Rect = { x: number; y: number; w: number; h: number }

/** Part of the icon used for matching, as fractions of the icon's side. Narrower than what a
 * tile shows (about 0.10–0.90), so the tile's rim never gets in. */
const CROP = { x0: 0.15, x1: 0.85, y0: 0.06, y1: 0.94 }
/** Where the icon sits in a tile, relative to the tile's height. */
const ICON_IN_TILE = { side: 1, dy: 0.01 }

/** 1 for cells used in matching, 0 where the locker draws badges (new-item dot top right;
 * styles "+", "…" and favourite heart bottom right). */
export const USE = new Uint8Array(CELLS).map((_, k) => {
  const u = ((k % G) + 0.5) / G, v = (Math.floor(k / G) + 0.5) / G
  return (u > 0.82 && v < 0.15) || (u > 0.55 && v > 0.78) ? 0 : 1
})

/** Per cell of the G×G grid: mean coverage and mean premultiplied colour (0..255). */
function cells(img: Rgba, rect: Rect) {
  const a = new Float32Array(CELLS), P = new Float32Array(CELLS * 3)
  const { data, width, height } = img
  const n = S / G
  for (let ty = 0; ty < S; ty++) {
    const y0 = Math.max(0, Math.floor(rect.y + (ty * rect.h) / S))
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(rect.y + ((ty + 1) * rect.h) / S)))
    for (let tx = 0; tx < S; tx++) {
      const x0 = Math.max(0, Math.floor(rect.x + (tx * rect.w) / S))
      const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(rect.x + ((tx + 1) * rect.w) / S)))
      let sr = 0, sg = 0, sb = 0, sa = 0, m = 0
      for (let y = y0; y < y1; y++) {
        let o = (y * width + x0) * 4
        for (let x = x0; x < x1; x++, o += 4) {
          const al = data[o + 3] / 255
          sr += data[o] * al; sg += data[o + 1] * al; sb += data[o + 2] * al; sa += al; m++
        }
      }
      const k = Math.floor(ty / n) * G + Math.floor(tx / n)
      if (m) { a[k] += sa / m; P[k * 3] += sr / m; P[k * 3 + 1] += sg / m; P[k * 3 + 2] += sb / m }
    }
  }
  const per = n * n
  for (let k = 0; k < CELLS; k++) { a[k] /= per; P[k * 3] /= per; P[k * 3 + 1] /= per; P[k * 3 + 2] /= per }
  return { a, P }
}

/** The CROP strip of a square icon placed at (x, y) with the given side. */
function cropOf(x: number, y: number, side: number): Rect {
  return { x: x + CROP.x0 * side, y: y + CROP.y0 * side, w: (CROP.x1 - CROP.x0) * side, h: (CROP.y1 - CROP.y0) * side }
}

/** Fingerprint of a catalog icon (transparent background): a, Pr, Pg, Pb per cell. */
export function fingerprintIcon(img: Rgba): Uint8Array {
  const { a, P } = cells(img, cropOf(0, 0, Math.min(img.width, img.height)))
  const out = new Uint8Array(DIM)
  for (let k = 0; k < CELLS; k++) {
    out[k * 4] = Math.round(a[k] * 255)
    out[k * 4 + 1] = Math.round(P[k * 3]); out[k * 4 + 2] = Math.round(P[k * 3 + 1]); out[k * 4 + 3] = Math.round(P[k * 3 + 2])
  }
  return out
}

/** The region of the screenshot matching CROP, for a tile found at `tile`. */
export function tileCrop(tile: Rect): Rect {
  const side = tile.h * ICON_IN_TILE.side
  return cropOf(tile.x + tile.w / 2 - side / 2, tile.y + tile.h * ICON_IN_TILE.dy, side)
}

/** Fingerprint of a locker tile cut from a screenshot: mean colour per cell (r, g, b, 0..255). */
export function fingerprintTile(img: Rgba, tile: Rect): Float32Array {
  return cells(img, tileCrop(tile)).P
}
