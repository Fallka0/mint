import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'How Mint works' }

const steps: [string, string][] = [
  ['Screenshot your locker', 'Open each locker tab (outfits, back blings, pickaxes, gliders, emotes, wraps) and screenshot it. Scroll and take more until you have everything. Overlap is fine: duplicates are removed.'],
  ['We find every item', 'Your phone finds the item tiles in each screenshot and compares them with all 12,000+ Fortnite cosmetics. This runs entirely on your device. Your screenshots are never uploaded.'],
  ['We grade the collection', 'What counts is how hard items are to get today: Chapter 1 battle pass items, promos and event rewards can never be bought again. Shop items count more the fewer days they were sold and the longer they have been gone.'],
  ['We price it', 'Spent in the shop adds up standard item shop prices plus one battle pass per season you own items from. The resale range comes from the same scarcity scores. It is an estimate for fun, not an offer, and there is no reliable public data on account sales.'],
]

export default function How() {
  return (
    <main className="screen">
      <nav className="nav">
        <Link className="wordmark" href="/">mint<span>.</span></Link>
      </nav>
      <h1 className="h-display m-rise" style={{ marginTop: 28, fontSize: 44, lineHeight: 1.02 }}>
        How it <em>works</em>
      </h1>
      <ol style={{ listStyle: 'none', margin: '28px 0 0', padding: 0 }}>
        {steps.map(([h, p], i) => (
          <li key={h} className="m-rise" style={{ padding: '18px 0', borderTop: '1px solid var(--rule)', display: 'grid', gridTemplateColumns: '34px 1fr', animationDelay: `${120 + i * 80}ms` }}>
            <span className="h-display" style={{ fontSize: 22, lineHeight: 1.1, color: 'var(--t3)' }}>{i + 1}</span>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{h}</h2>
              <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.55, color: 'var(--t2)' }}>{p}</p>
            </div>
          </li>
        ))}
      </ol>
      <div style={{ marginTop: 'auto', paddingTop: 24 }}>
        <Link className="btn" href="/">Price my locker</Link>
        <p className="fine">Item data and images from fortnite-api.com. Mint is a fan project, not affiliated with or endorsed by Epic Games. Fortnite is a trademark of Epic Games, Inc.</p>
      </div>
    </main>
  )
}
