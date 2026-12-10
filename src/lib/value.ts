// Turns a list of owned items into the numbers Mint shows: what the locker cost at standard
// shop prices, an estimated resale range, a 0–10 grade and its tier, and the standout items.
//
// The € range estimates what a similar account would realistically sell for. Market data
// (checked 2026-12-10: PriceMyGame sale data, BuyAccount's price index, Eldorado listings) shows
// accounts are priced the way buyers browse them: first by how many outfits they have, then by a
// few named rare items that add a lot each. V-Bucks spent barely matter. So the model is:
//   outfit-count curve  +  a little per other cosmetic  +  a premium per rare item.
// The constants below are the model; the "How we estimate" page explains it in plain words.

import { DAY, EPOCH, type Item, type ItemType } from './catalog.ts'

/** €89.99 buys 12,500 V-Bucks since Epic's 19 March 2026 change (was 13,500). */
export const EUR_PER_VBUCK = 89.99 / 12_500
export const BATTLE_PASS_VBUCKS = 950

const SERIES = new Set(['icon', 'marvel', 'dc', 'starwars', 'gaminglegends', 'dark', 'frozen', 'lava', 'shadow', 'slurp'])

/** Standard item shop prices in V-Bucks, by type and rarity. Checked against the official item
 * shop on 2026-12-10 (about 170 items). Re-released older epic outfits now often cost 800; we keep
 * 1500 since this estimates what was paid at the time. */
export const SHOP_PRICE_TABLE: Record<ItemType, Record<string, number>> = {
  outfit: { common: 800, uncommon: 800, rare: 1200, epic: 1500, legendary: 2000, mythic: 2000, series: 1500 },
  // back blings almost always come bundled with an outfit, so they add nothing on their own
  backpack: {},
  pickaxe: { common: 500, uncommon: 500, rare: 800, epic: 1200, legendary: 1500, series: 1200 },
  glider: { common: 500, uncommon: 500, rare: 800, epic: 1200, legendary: 1500, series: 1200 },
  emote: { common: 200, uncommon: 400, rare: 500, epic: 800, legendary: 800, series: 500 },
  wrap: { common: 300, uncommon: 300, rare: 500, epic: 500, legendary: 500, series: 500 },
  contrail: { common: 200, uncommon: 200, rare: 300, epic: 300, legendary: 300, series: 300 },
  // kicks: all uncommon in the shop, 600–1200 (median 900) on 2026-12-10
  shoe: { common: 900, uncommon: 900, rare: 900, epic: 900, legendary: 900, series: 900 },
  // sprays, emoticons and toys come with passes and bundles; rarely sold alone
  spray: {},
  emoji: {},
  toy: {},
}

/** How much a type counts towards resale value, relative to outfits. */
const TYPE_WEIGHT: Record<ItemType, number> = { outfit: 1, pickaxe: 0.35, glider: 0.3, emote: 0.3, backpack: 0.1, wrap: 0.12, contrail: 0.08, shoe: 0.15, spray: 0.02, emoji: 0.02, toy: 0.05 }

export function shopPrice(it: Item): number {
  if (it.s !== 'shop' || it.sd === 0) return 0
  const table = SHOP_PRICE_TABLE[it.t]
  return table[SERIES.has(it.r) ? 'series' : it.r] ?? 0
}

function yearsSince(day: number, now: number) {
  return Math.max(0, (now - (EPOCH + day * DAY)) / (365 * DAY))
}

/** Items from Chapter 1, Seasons 1–2: what players call OG. */
export function isOg(it: Item): boolean {
  const [c, s] = it.cs
  return c === 1 && s >= 1 && s <= 2
}

/** Likely sale price (€) of an account by outfit count, with nothing rare in it. Fitted below
 * the market's bracket averages (100–149 outfits ≈ $64, 150–199 ≈ $88, 200+ ≈ $305), which are
 * pulled up by the few accounts holding rare skins; those come in through the premiums. */
const OUTFIT_CURVE: [number, number][] = [[0, 0], [10, 2], [25, 6], [50, 13], [100, 30], [150, 48], [200, 72], [300, 120], [500, 210], [1000, 400]]

export function outfitBase(n: number): number {
  for (let i = 1; i < OUTFIT_CURVE.length; i++) {
    const [n1, v1] = OUTFIT_CURVE[i], [n0, v0] = OUTFIT_CURVE[i - 1]
    if (n <= n1) return v0 + ((n - n0) / (n1 - n0)) * (v1 - v0)
  }
  const [nl, vl] = OUTFIT_CURVE[OUTFIT_CURVE.length - 1]
  return vl + (n - nl) * 0.3
}

/** What each non-outfit cosmetic adds on its own (€). Buyers look at outfits first. */
const EXTRA: Record<ItemType, number> = { outfit: 0, pickaxe: 0.08, glider: 0.06, emote: 0.04, shoe: 0.1, backpack: 0.01, wrap: 0.02, contrail: 0.01, spray: 0, emoji: 0, toy: 0.02 }

/** Items buyers pay extra for, by name (€ added to a likely sale). From asking-price and sale data
 * for accounts holding them (e.g. IKONIK accounts ~$390 median ask, Black Knight ~$235, Renegade
 * Raider $45–108 since its 2024/2025 returns), scaled down to sale prices. */
const NAMED: Record<string, number> = {
  'outfit:Black Knight': 120, 'outfit:Sparkle Specialist': 25, 'outfit:Blue Squire': 20, 'outfit:Royale Knight': 20,
  'outfit:Renegade Raider': 25, 'outfit:Aerial Assault Trooper': 25, 'pickaxe:Raider\'s Revenge': 20, 'outfit:Ghoul Trooper': 15,
  'outfit:Galaxy': 80, 'outfit:IKONIK': 80, 'outfit:Glow': 50, 'outfit:Honor Guard': 35, 'outfit:Eon': 35, 'outfit:Wonder': 30,
  'outfit:Havoc': 30, 'outfit:Stealth Reflex': 15, 'outfit:Wildcat': 15, 'outfit:Sub Commander': 10, 'outfit:Trailblazer': 10,
  'outfit:Double Helix': 5, 'outfit:Royale Bomber': 5,
  'outfit:Travis Scott': 40, 'outfit:Astro Jack': 10, 'pickaxe:Leviathan Axe': 25,
  'outfit:The Reaper': 15, 'outfit:Dark Voyager': 12, 'outfit:Omega': 12, 'outfit:Elite Agent': 10, 'outfit:Carbide': 10,
}

/** What one item adds on top of the outfit-count base, in euros: its premium if buyers seek it out. */
export function itemPremium(it: Item, now = Date.now()): number {
  const named = NAMED[`${it.t}:${it.n}`]
  if (named !== undefined) return named
  const [c, s] = it.cs
  const outfit = it.t === 'outfit'
  switch (it.s) {
    case 'battlepass':
      // battle pass items never return; only the early seasons are scarce enough to matter
      if (c === 1 && s <= 2) return outfit ? 20 : 5
      if (c === 1 && s <= 4) return outfit ? (it.r === 'legendary' ? 10 : 3) : 1
      if (c === 1) return outfit ? 0.5 : 0.1
      return outfit ? 0.1 : 0
    case 'promo':
      return outfit ? 8 : 1.5
    case 'event':
      return outfit ? 4 : 1
    case 'crew':
      return outfit ? 0.5 : 0
    case 'shop': {
      if (it.sd === 0) return 0
      // fewer days in the shop and longer since the last one = harder to get
      const scarcity = Math.exp(-it.sd / 8)
      const gone = Math.min(1, yearsSince(it.sl, now) / 3)
      return 4 * scarcity * (0.2 + 0.8 * gone) * TYPE_WEIGHT[it.t] + (c === 1 && s <= 2 && outfit ? 1 : 0)
    }
    default:
      return 0
  }
}

/** One item's share of the estimate (premium plus what it adds by being there), for ranking. */
export function itemValue(it: Item, now = Date.now()): number {
  return itemPremium(it, now) + (it.t === 'outfit' ? 0.5 : EXTRA[it.t])
}

export const TIERS = [
  { name: 'Starter', from: 0 },
  { name: 'Solid', from: 4 },
  { name: 'Stacked', from: 7 },
  { name: 'OG vault', from: 9.5 },
] as const

export function tierOf(grade: number) {
  let t = 0
  for (let i = 0; i < TIERS.length; i++) if (grade >= TIERS[i].from) t = i
  return t
}

/** "Gem Stacked" for the top of a tier, otherwise the tier name. */
export function gradeLabel(grade: number): string {
  const t = tierOf(grade)
  const next = TIERS[t + 1]?.from ?? 10.01
  const top = grade >= TIERS[t].from + (next - TIERS[t].from) * 0.7
  return t < 3 && top ? `Gem ${TIERS[t].name}` : TIERS[t].name
}

export type Appraisal = {
  items: number
  counts: Partial<Record<ItemType, number>>
  vbucks: number
  vbucksEur: number
  battlePasses: number
  eurLow: number
  eurHigh: number
  og: number
  grade: number
  tier: number
  label: string
  top: { item: Item; value: number }[]
}

const round10 = (x: number) => Math.max(0, Math.round(x / 10) * 10)

export function appraise(owned: Item[], now = Date.now()): Appraisal {
  const counts: Partial<Record<ItemType, number>> = {}
  let vbucks = 0
  const passes = new Set<string>()
  const valued = owned.map((item) => {
    counts[item.t] = (counts[item.t] ?? 0) + 1
    vbucks += shopPrice(item)
    if (item.s === 'battlepass' && item.cs[0]) passes.add(item.cs.join('.'))
    return { item, value: itemValue(item, now) }
  })
  vbucks += passes.size * BATTLE_PASS_VBUCKS
  const total = outfitBase(counts.outfit ?? 0)
    + owned.reduce((s, it) => s + EXTRA[it.t] + itemPremium(it, now), 0)
  // 0–10 on a log scale: about €30 → 5, €100 → 6.7, €500 → 9, €1,000 → 10
  const grade = Math.min(10, Math.max(0, (10 * Math.log10(1 + total)) / Math.log10(1001)))
  const g = Math.round(grade * 10) / 10
  return {
    items: owned.length,
    counts,
    vbucks,
    vbucksEur: Math.round(vbucks * EUR_PER_VBUCK),
    battlePasses: passes.size,
    eurLow: round10(total * 0.8),
    eurHigh: Math.max(round10(total * 1.25), round10(total * 0.8) + 10),
    og: owned.filter(isOg).length,
    grade: g,
    tier: tierOf(g),
    label: gradeLabel(g),
    // buyers look at outfits first, so the showcase does too
    top: valued.sort((a, b) => b.value * (b.item.t === 'outfit' ? 2 : 1) - a.value * (a.item.t === 'outfit' ? 2 : 1)).slice(0, 9),
  }
}
