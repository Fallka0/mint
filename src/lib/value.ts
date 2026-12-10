// Turns a list of owned items into the numbers Mint shows: what the locker cost at standard
// shop prices, an estimated resale range, a 0–10 grade and its tier, and the standout items.
//
// There is no clean public data on account resale prices, so the € estimate is a transparent
// formula over what makes items sought after: how exclusive they are (battle pass from early
// seasons, promos, events), how rarely they were in the shop and how long ago. The constants
// below are the model; the "How we estimate" page explains it in plain words.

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

/** Estimated resale contribution of one item, in euros. */
export function itemValue(it: Item, now = Date.now()): number {
  const [c, s] = it.cs
  let v: number
  switch (it.s) {
    case 'battlepass':
      // early battle passes can never be bought again; the top tiers of Seasons 1–2 most of all
      v = c === 1 && s <= 2 ? ({ legendary: 90, epic: 50 } as Record<string, number>)[it.r] ?? 30
        : c === 1 && s <= 4 ? 10 : c === 1 ? 3 : c === 2 ? 0.6 : 0.25
      break
    case 'promo':
      // promo outfits (console bundles, Galaxy, Ikonik) move account prices; the pickaxes and
      // back blings handed out with drops and subscriptions much less
      v = it.t === 'outfit' ? 35 : 8
      break
    case 'event':
      // earned in a limited-time event or tournament
      v = 8
      break
    case 'free':
      v = 0.3
      break
    case 'shop': {
      // no recorded shop days means unknown (bundles, pre-tracking), not rare
      if (it.sd === 0) { v = 0.5; break }
      // fewer days in the shop and longer since the last one = harder to get
      const scarcity = Math.exp(-it.sd / 8)
      const gone = Math.min(1, yearsSince(it.sl, now) / 3)
      v = 0.12 + 12 * scarcity * (0.2 + 0.8 * gone)
      // early items only count as rare while they're out of the shop
      if (c === 1 && s <= 2) v += 3 * gone
      break
    }
    case 'crew':
      v = 1.2
      break
    default:
      v = 0.2
  }
  return v * TYPE_WEIGHT[it.t]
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
  const total = valued.reduce((s, v) => s + v.value, 0)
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
    top: valued.sort((a, b) => b.value - a.value).slice(0, 9),
  }
}
