// Main-thread side of scanning: turns screenshots and screen recordings into frames, hands them
// to a few workers in parallel and collects the items found, de-duplicated across frames
// (scrolling overlaps).

import type { Item } from './catalog.ts'
import type { ScanResult, ScanError } from './match/scan.worker.ts'
import { isVideo, videoFrames } from './video.ts'

export type ScanProgress = { fraction: number; status: string; found: number }
export type ScanOutcome = {
  items: Item[]; tiles: number; unsure: number; screenshots: number; recordings?: number
  /** the files already read, so adding the same screenshot again is skipped */
  seen?: string[]
  /** best guesses for tiles not identified for sure, to count each unclear item once */
  unsureIds?: string[]
}

const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`

/** Each worker holds its own copy of the index (~13 MB) and one decoded screenshot (~15 MB),
 * so phones with little memory get fewer. */
function poolSize(): number {
  const cores = navigator.hardwareConcurrency || 2
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
  return Math.max(1, Math.min(cores - 1, mem <= 2 ? 1 : mem <= 4 ? 2 : 3))
}

let pool: Worker[] = []

function getPool(): Worker[] {
  if (!pool.length) pool = Array.from({ length: poolSize() }, () => new Worker(new URL('./match/scan.worker.ts', import.meta.url)))
  return pool
}

/** Starts loading the index in the background (call when the user opens the picker). */
export function warmUp() {
  for (const w of getPool()) w.postMessage({ type: 'warm' })
}

function scanOn(w: Worker, id: number, bitmap: ImageBitmap): Promise<ScanResult> {
  return new Promise((resolve, reject) => {
    const onMsg = (e: MessageEvent<ScanResult | ScanError>) => {
      if (e.data.id !== id) return
      w.removeEventListener('message', onMsg)
      if (e.data.type === 'error') reject(new Error(e.data.message))
      else resolve(e.data)
    }
    w.addEventListener('message', onMsg)
    w.postMessage({ type: 'scan', id, bitmap }, [bitmap])
  })
}

/** Scans `files` (screenshots and screen recordings). With `prior`, adds to an earlier outcome
 * (more screenshots of the same locker). */
export async function scanScreenshots(all: File[], onProgress: (p: ScanProgress) => void, prior?: ScanOutcome): Promise<ScanOutcome> {
  const seen = new Set(prior?.seen)
  const files = all.filter((f) => !seen.has(fileKey(f)))
  for (const f of files) seen.add(fileKey(f))
  const owned = new Map<string, Item>(prior?.items.map((it) => [it.i, it]))
  const unsureIds = new Set(prior?.unsureIds)
  let tiles = prior?.tiles ?? 0, id = 0

  // per file: how far through it we are (0..1)
  const share = files.map(() => 0)
  const recordings = files.filter(isVideo).length
  const videoDone = files.map(() => ({ read: 0, made: 0, pos: 0 }))
  let current = 0
  const report = () => {
    const f = files[current]
    const status = !f ? 'Grading your locker…'
      : isVideo(f) ? `Watching your recording${recordings > 1 ? ` (${files.slice(0, current + 1).filter(isVideo).length} of ${recordings})` : ''}`
      : `Reading screenshot ${files.slice(0, current + 1).filter((x) => !isVideo(x)).length} of ${files.length - recordings}`
    const fraction = files.length ? share.reduce((s, x) => s + x, 0) / files.length : 1
    onProgress({ fraction, status, found: owned.size })
  }

  // frames, one at a time, in file order; the workers pull from this together
  async function* frames(): AsyncGenerator<{ bitmap: ImageBitmap; file: number }> {
    for (let n = 0; n < files.length; n++) {
      current = n
      report()
      if (isVideo(files[n])) {
        const v = videoDone[n]
        for await (const bitmap of videoFrames(files[n], (p) => { v.pos = p; share[n] = p * (v.made ? v.read / v.made : 0); report() })) {
          v.made++
          yield { bitmap, file: n }
        }
      } else {
        yield { bitmap: await createImageBitmap(files[n]), file: n }
      }
    }
    current = files.length
  }
  const source = frames()

  const run = async (w: Worker) => {
    for (let next = await source.next(); !next.done; next = await source.next()) {
      const { bitmap, file } = next.value
      const res = await scanOn(w, id++, bitmap)
      if (location.hostname === '127.0.0.1') console.debug('[mint] scan', file, res.tiles, 'tiles', res.itemType, res.ms)
      tiles += res.tiles
      for (const it of res.items) owned.set(it.i, it)
      for (const u of res.unsure) unsureIds.add(u)
      if (isVideo(files[file])) { const v = videoDone[file]; v.read++; share[file] = v.pos * (v.read / v.made) }
      else share[file] = 1
      report()
    }
  }
  await Promise.all(getPool().map(run))
  // an unclear tile whose item was found for sure elsewhere isn't missing anything
  for (const u of unsureIds) if (owned.has(u)) unsureIds.delete(u)
  return {
    items: [...owned.values()],
    tiles,
    unsure: unsureIds.size,
    screenshots: (prior?.screenshots ?? 0) + files.length - recordings,
    recordings: (prior?.recordings ?? 0) + recordings,
    seen: [...seen],
    unsureIds: [...unsureIds],
  }
}

const KEY = 'mint-result'

export function saveOutcome(o: ScanOutcome) {
  try { sessionStorage.setItem(KEY, JSON.stringify(o)) } catch { /* storage full or disabled */ }
}

export function loadOutcome(): ScanOutcome | null {
  try {
    const s = sessionStorage.getItem(KEY)
    return s ? (JSON.parse(s) as ScanOutcome) : null
  } catch {
    return null
  }
}
