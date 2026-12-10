// Main-thread side of scanning: hands screenshots to a few workers in parallel and collects
// the items found, de-duplicated across screenshots (scrolling overlaps).

import type { Item } from './catalog.ts'
import type { ScanResult, ScanError } from './match/scan.worker.ts'

export type ScanProgress = { done: number; total: number; tiles: number; found: number; unsure: number }
export type ScanOutcome = {
  items: Item[]; tiles: number; unsure: number; screenshots: number; empty: number
  /** the files already read, so adding the same screenshot again is skipped */
  seen?: string[]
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

/** Scans `files`. With `prior`, adds to an earlier outcome (more screenshots of the same locker). */
export async function scanScreenshots(all: File[], onProgress: (p: ScanProgress) => void, prior?: ScanOutcome): Promise<ScanOutcome> {
  const seen = new Set(prior?.seen)
  const files = all.filter((f) => !seen.has(fileKey(f)))
  for (const f of files) seen.add(fileKey(f))
  const owned = new Map<string, Item>(prior?.items.map((it) => [it.i, it]))
  let tiles = prior?.tiles ?? 0, unsure = prior?.unsure ?? 0, empty = prior?.empty ?? 0, done = 0, next = 0
  const run = async (w: Worker) => {
    while (next < files.length) {
      const n = next++
      const res = await scanOn(w, n, await createImageBitmap(files[n]))
      if (location.hostname === '127.0.0.1') console.debug('[mint] scan', n, res.tiles, 'tiles', res.itemType, res.ms)
      tiles += res.tiles
      if (res.tiles === 0) empty++
      unsure += res.matches.filter((m) => !m.sure).length
      for (const it of res.items) owned.set(it.i, it)
      onProgress({ done: ++done, total: files.length, tiles, found: owned.size, unsure })
    }
  }
  await Promise.all(getPool().map(run))
  return { items: [...owned.values()], tiles, unsure, screenshots: (prior?.screenshots ?? 0) + files.length, empty, seen: [...seen] }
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
