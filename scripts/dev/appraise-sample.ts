import { readFile } from 'node:fs/promises'
import { appraise, itemValue } from '../../src/lib/value.ts'
import type { Item } from '../../src/lib/catalog.ts'
import { INDEX_VERSION } from '../../src/lib/match/index-version.ts'
const { items }: { items: Item[] } = JSON.parse(await readFile(new URL(`../../public/index/${INDEX_VERSION}/meta.json`, import.meta.url), 'utf8'))
const by = (n: string, t = 'outfit') => items.find((x) => x.n === n && x.t === t)!
const og = ['Renegade Raider', 'Black Knight', 'Galaxy', 'IKONIK', 'Raven', 'Sparkle Specialist', 'Aerial Assault Trooper'].map((n) => by(n))
for (const it of og) console.log(it.n, it.s, it.cs, 'shopDays', it.sd, '€', itemValue(it).toFixed(1))
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const pool = items.filter((x) => x.s === 'shop' || x.s === 'battlepass')
const random = Array.from({ length: 400 }, () => pool[Math.floor(rnd() * pool.length)])
const a = appraise([...og, ...random]); console.log({ ...a, top: a.top.map((t) => `${t.item.n} ${t.value.toFixed(1)}`) })
const b = appraise(random); console.log('random only', b.grade, b.label, b.eurLow, b.eurHigh, b.vbucks)
const agg: Record<string, [number, number]> = {}
for (const it of random) { const k = it.s + ' c' + it.cs[0]; agg[k] ??= [0, 0]; agg[k][0]++; agg[k][1] += itemValue(it) }
console.log(Object.entries(agg).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, v]]) => `${k}: ${n} items €${v.toFixed(0)}`).join('\n'))
console.log(b.top.map((t) => `${t.item.n} ${t.item.t} ${t.item.s} sd${t.item.sd} ${t.value.toFixed(1)}`).join('\n'))
