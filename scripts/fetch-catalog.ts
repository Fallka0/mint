// Downloads the Battle Royale cosmetics catalog and the small icon of every item type
// Mint indexes, into .cache/. Safe to re-run: icons already on disk are skipped.
//
//   node scripts/fetch-catalog.ts
//
// Source: https://fortnite-api.com (community API, no key needed).

import { mkdir, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'
import { INDEXED_TYPES } from '../src/lib/catalog.ts'

const CACHE = join(import.meta.dirname, '..', '.cache')
const ICONS = join(CACHE, 'icons')
const CONCURRENCY = 8

type RawItem = {
  id: string
  name: string
  type: { value: string }
  images: { smallIcon?: string; icon?: string }
}

async function exists(p: string) {
  try { await access(p); return true } catch { return false }
}

async function main() {
  await mkdir(ICONS, { recursive: true })

  console.log('Fetching catalog…')
  // responseFlags=7 adds gameplay tags (item source) and shop history.
  const res = await fetch('https://fortnite-api.com/v2/cosmetics/br?language=en&responseFlags=7')
  if (!res.ok) throw new Error(`catalog: HTTP ${res.status}`)
  const body = await res.text()
  await writeFile(join(CACHE, 'catalog.json'), body)
  const items: RawItem[] = JSON.parse(body).data
  const wanted = items.filter((i) => (INDEXED_TYPES as readonly string[]).includes(i.type.value))
  console.log(`${items.length} cosmetics, ${wanted.length} of indexed types`)

  let done = 0, failed = 0, skipped = 0
  const queue = [...wanted]
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const url = item.images.smallIcon ?? item.images.icon
      const file = join(ICONS, `${item.id.toLowerCase()}.png`)
      if (!url) { failed++; continue }
      if (await exists(file)) { skipped++; continue }
      try {
        const r = await fetch(url)
        if (!r.ok) throw new Error(String(r.status))
        await writeFile(file, Buffer.from(await r.arrayBuffer()))
        done++
      } catch {
        failed++
      }
      const n = done + failed + skipped
      if (n % 500 === 0) console.log(`  ${n}/${wanted.length}`)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  console.log(`icons: ${done} downloaded, ${skipped} already cached, ${failed} failed`)
}

main().catch((e) => { console.error(e); process.exit(1) })
