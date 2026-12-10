// Pulls the useful frames out of a screen recording of the locker: frames where the picture
// holds still (no scroll blur) and shows something the last kept frame didn't. Runs on the main
// thread because decoding uses a <video> element; frames go one at a time to the scan workers.

/** Seconds between the frames we look at. */
const STEP = 0.2
/** Thumbnail width used to compare frames, and its block size. */
const TW = 128
const BLOCK = 8
/** A block counts as changed when its mean brightness difference is above this (0..255). */
const CHANGED = 6
/** Share of changed blocks above which the picture is moving (scrolling, switching tabs). */
const MOVING = 0.06
/** Share of changed blocks vs the last kept frame above which a frame shows something new. */
const NEW = 0.12
/** During a long continuous scroll, still keep a new frame at least this often (seconds). */
const MAX_GAP = 1.5
/** Upper bound on frames taken from one recording. */
const MAX_FRAMES = 240

export function isVideo(f: File): boolean {
  return f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name)
}

function once(el: HTMLElement, ok: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => { el.removeEventListener(ok, done); el.removeEventListener('error', fail); resolve() }
    const fail = () => { el.removeEventListener(ok, done); el.removeEventListener('error', fail); reject(new Error('video')) }
    el.addEventListener(ok, done)
    el.addEventListener('error', fail)
  })
}

/** Mean brightness per block of a small copy of the current frame. */
function blocks(ctx: CanvasRenderingContext2D, v: HTMLVideoElement, w: number, h: number): Float32Array {
  ctx.drawImage(v, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data
  const bw = Math.ceil(w / BLOCK), bh = Math.ceil(h / BLOCK)
  const out = new Float32Array(bw * bh), n = new Float32Array(bw * bh)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, b = Math.floor(y / BLOCK) * bw + Math.floor(x / BLOCK)
    out[b] += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n[b]++
  }
  for (let b = 0; b < out.length; b++) out[b] /= n[b]
  return out
}

function changed(a: Float32Array, b: Float32Array): number {
  let c = 0
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > CHANGED) c++
  return c / a.length
}

/** Yields the useful frames of a recording; `onProgress` gets how far through it we are (0..1). */
export async function* videoFrames(file: File, onProgress: (p: number) => void): AsyncGenerator<ImageBitmap> {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.src = url
  try {
    await once(v, 'loadeddata')
    let duration = v.duration
    if (!Number.isFinite(duration)) {
      // some recorders don't store a duration: seeking far ahead makes the browser find it
      v.currentTime = 1e7
      await once(v, 'seeked')
      duration = v.duration
    }
    const w = TW, h = Math.max(1, Math.round((TW * v.videoHeight) / v.videoWidth))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    let prev: Float32Array | null = null, kept: Float32Array | null = null, keptAt = -Infinity, count = 0, wasMoving = true
    for (let t = 0; t < duration && count < MAX_FRAMES; t += STEP) {
      v.currentTime = t
      await once(v, 'seeked')
      const now = blocks(ctx, v, w, h)
      const moving = prev !== null && changed(now, prev) > MOVING
      // still for two samples in a row: the scroll has settled and tiles have finished loading in
      const settled = !moving && !wasMoving
      wasMoving = moving
      const fresh = kept === null || changed(now, kept) > NEW
      prev = now
      onProgress(Math.min(1, t / duration))
      if (!fresh || (!settled && t - keptAt < MAX_GAP)) continue
      kept = now
      keptAt = t
      count++
      yield await createImageBitmap(v)
    }
    onProgress(1)
  } finally {
    v.removeAttribute('src')
    v.load()
    URL.revokeObjectURL(url)
  }
}
