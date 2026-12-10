// Shared catalog types. Used by the build scripts (Node, type stripping) and the app,
// so this file sticks to erasable TypeScript: no enums, no namespaces.

export const INDEXED_TYPES = ['outfit', 'backpack', 'pickaxe', 'glider', 'emote', 'wrap', 'contrail', 'shoe', 'spray', 'emoji', 'toy'] as const
export type ItemType = (typeof INDEXED_TYPES)[number]

export const TYPE_LABEL: Record<ItemType, { one: string; many: string }> = {
  outfit: { one: 'Outfit', many: 'Outfits' },
  backpack: { one: 'Back bling', many: 'Back blings' },
  pickaxe: { one: 'Pickaxe', many: 'Pickaxes' },
  glider: { one: 'Glider', many: 'Gliders' },
  emote: { one: 'Emote', many: 'Emotes' },
  wrap: { one: 'Wrap', many: 'Wraps' },
  contrail: { one: 'Contrail', many: 'Contrails' },
  shoe: { one: 'Kicks', many: 'Kicks' },
  spray: { one: 'Spray', many: 'Sprays' },
  emoji: { one: 'Emoticon', many: 'Emoticons' },
  toy: { one: 'Toy', many: 'Toys' },
}

/** Item types the locker shows together in one tab (the Emotes tab also holds sprays,
 * emoticons and toys). Matching searches a tab's whole group. */
export const TAB_GROUP: Partial<Record<ItemType, ItemType[]>> = {
  emote: ['emote', 'spray', 'emoji', 'toy'],
  spray: ['emote', 'spray', 'emoji', 'toy'],
  emoji: ['emote', 'spray', 'emoji', 'toy'],
  toy: ['emote', 'spray', 'emoji', 'toy'],
}

/** Where an item came from, reduced from the API's Cosmetics.Source.* gameplay tags. */
export type Source = 'shop' | 'battlepass' | 'promo' | 'event' | 'free' | 'crew' | 'pack' | 'default' | 'other'

/** One catalog entry as shipped to the browser (meta.json). Short keys keep the file small. */
export type Item = {
  /** id, lower case */
  i: string
  /** name */
  n: string
  /** type */
  t: ItemType
  /** rarity value from the API: common … legendary, or a series (icon, marvel, …) */
  r: string
  /** chapter and season it was introduced, e.g. [1, 1]; [0, 0] when unknown */
  cs: [number, number]
  /** source */
  s: Source
  /** number of days it was in the item shop */
  sd: number
  /** first and last day in the shop, as days since 2017-01-01; 0 when never */
  sf: number
  sl: number
}

export const EPOCH = Date.UTC(2017, 0, 1)
export const DAY = 86_400_000

export function dayNumber(iso: string): number {
  return Math.round((Date.parse(iso) - EPOCH) / DAY)
}

export function iconUrl(id: string): string {
  return `https://fortnite-api.com/images/cosmetics/br/${id}/icon.png`
}

export function featuredUrl(id: string): string {
  return `https://fortnite-api.com/images/cosmetics/br/${id}/featured.png`
}
