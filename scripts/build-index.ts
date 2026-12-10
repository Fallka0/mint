// Builds the matching index the app downloads:
//   public/index/meta.json  catalog entries (Item[]), in index order
//   public/index/fp.bin     one int8 fingerprint (DIM bytes) per entry, same order
//
//   node scripts/build-index.ts        (run scripts/fetch-catalog.ts first)

import { readFile, writeFile, mkdir, access } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { INDEXED_TYPES, dayNumber, type Item, type ItemType, type Source } from '../src/lib/catalog.ts'
import { fingerprintIcon, DIM } from '../src/lib/match/fingerprint.ts'

const ROOT = join(import.meta.dirname, '..')
const CACHE = join(ROOT, '.cache')
const OUT = join(ROOT, 'public', 'index')

type RawItem = {
  id: string
  name: string
  type: { value: string }
  rarity: { value: string }
  introduction?: { chapter: string; season: string }
  gameplayTags?: string[]
  shopHistory?: string[]
}

export function sourceOf(tags: string[] = []): Source {
  const t = tags.find((x) => x.startsWith('Cosmetics.Source.')) ?? ''
  if (/BattlePass|AnnualPass/.test(t)) return 'battlepass'
  if (/ItemShop|SeasonShop/.test(t)) return 'shop'
  if (/Promo|Platform|RMT|Twitch|Prime/.test(t)) return 'promo'
  if (/Event|Tournament|Winterfest|Granted/.test(t)) return 'event'
  if (/CrewPack/.test(t)) return 'crew'
  if (/StarterPack|Bundle|Pack/.test(t)) return 'pack'
  if (/DefaultItem/.test(t)) return 'default'
  return 'other'
}

async function exists(p: string) {
  try { await access(p); return true } catch { return false }
}

async function main() {
  const raw: RawItem[] = JSON.parse(await readFile(join(CACHE, 'catalog.json'), 'utf8')).data
  const items: Item[] = []
  const fps: Int8Array[] = []

  for (const r of raw) {
    if (!(INDEXED_TYPES as readonly string[]).includes(r.type.value)) continue
    // unreleased or placeholder entries
    if (!r.name || /^(tbd|null|placeholder)$/i.test(r.name.trim())) continue
    const id = r.id.toLowerCase()
    const file = join(CACHE, 'icons', `${id}.png`)
    if (!(await exists(file))) continue
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    fps.push(fingerprintIcon({ data, width: info.width, height: info.height }))
    const shop = (r.shopHistory ?? []).map(dayNumber).sort((a, b) => a - b)
    items.push({
      i: id,
      n: r.name,
      t: r.type.value as ItemType,
      r: r.rarity.value,
      cs: [Number(r.introduction?.chapter) || 0, Number(r.introduction?.season) || 0],
      s: sourceOf(r.gameplayTags),
      sd: shop.length,
      sf: shop[0] ?? 0,
      sl: shop[shop.length - 1] ?? 0,
    })
    if (items.length % 1000 === 0) console.log(`  ${items.length}`)
  }

  const fp = new Int8Array(items.length * DIM)
  fps.forEach((f, i) => fp.set(f, i * DIM))
  await mkdir(OUT, { recursive: true })
  await writeFile(join(OUT, 'meta.json'), JSON.stringify({ v: 1, built: new Date().toISOString().slice(0, 10), dim: DIM, items }))
  await writeFile(join(OUT, 'fp.bin'), Buffer.from(fp.buffer))
  console.log(`${items.length} items, fp.bin ${(fp.length / 1e6).toFixed(1)} MB`)
}

main().catch((e) => { console.error(e); process.exit(1) })
