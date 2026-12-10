// Main-thread side of scanning: hands screenshots to the worker one by one and collects
// the items found, de-duplicated across screenshots (scrolling overlaps).

import type { Item } from './catalog.ts'
import type { ScanResult, ScanError } from './match/scan.worker.ts'

export type ScanProgress = { done: number; total: number; tiles: number; found: number; unsure: number }
export type ScanOutcome = { items: Item[]; tiles: number; unsure: number; screenshots: number; empty: number }

let worker: Worker | null = null

function getWorker(): Worker {
  if (!worker) worker = new Worker(new URL('./match/scan.worker.ts', import.meta.url))
  return worker
}

/** Starts loading the index in the background (call when the user opens the picker). */
export function warmUp() {
  getWorker().postMessage({ type: 'warm' })
}

export async function scanScreenshots(files: File[], onProgress: (p: ScanProgress) => void): Promise<ScanOutcome> {
  const w = getWorker()
  const owned = new Map<string, Item>()
  let tiles = 0, unsure = 0, empty = 0
  for (let n = 0; n < files.length; n++) {
    const bitmap = await createImageBitmap(files[n])
    const res = await new Promise<ScanResult>((resolve, reject) => {
      const onMsg = (e: MessageEvent<ScanResult | ScanError>) => {
        if (e.data.id !== n) return
        w.removeEventListener('message', onMsg)
        if (e.data.type === 'error') reject(new Error(e.data.message))
        else resolve(e.data)
      }
      w.addEventListener('message', onMsg)
      w.postMessage({ type: 'scan', id: n, bitmap }, [bitmap])
    })
    if (location.hostname === '127.0.0.1') console.debug('[mint] scan', n, res.tiles, 'tiles', res.itemType, res.ms)
    tiles += res.tiles
    if (res.tiles === 0) empty++
    unsure += res.matches.filter((m) => !m.sure).length
    for (const it of res.items) owned.set(it.i, it)
    onProgress({ done: n + 1, total: files.length, tiles, found: owned.size, unsure })
  }
  return { items: [...owned.values()], tiles, unsure, screenshots: files.length, empty }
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
