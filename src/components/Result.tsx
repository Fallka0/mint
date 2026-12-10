'use client'

import { useState } from 'react'
import Link from 'next/link'
import { TIERS, type Appraisal } from '@/lib/value'
import { Slab } from './Slab'
import { epicSignOut, useEpic } from '@/lib/epic'

type Props = { a: Appraisal; unsure: number; demo: boolean; onRestart: () => void; onSignIn: () => void }

const fmt = (n: number) => n.toLocaleString('en-US')

export function Result({ a, unsure, demo, onRestart, onSignIn }: Props) {
  const [epic, setEpic] = useEpic()
  const name = demo ? null : epic?.name ?? null
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
  const [shared, setShared] = useState('')

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('mint-theme', next) } catch { /* private mode */ }
  }

  const share = async () => {
    const who = name ? `${name}'s Fortnite locker` : 'My Fortnite locker'
    const text = `${who} grades ${a.grade.toFixed(1)} (${a.label}) on Mint, est. €${fmt(a.eurLow)}–${fmt(a.eurHigh)}. What's yours worth?`
    const url = 'https://mint.planary.ch'
    try {
      if (navigator.share) { await navigator.share({ title: 'Mint', text, url }); return }
      await navigator.clipboard.writeText(`${text} ${url}`)
      setShared('Copied to clipboard')
    } catch { /* dismissed */ }
  }

  const tierEnd = TIERS[a.tier + 1]?.from ?? 10
  const within = Math.max(0.04, Math.min(0.96, (a.grade - TIERS[a.tier].from) / (tierEnd - TIERS[a.tier].from)))
  const c = a.counts
  const rows = [
    ['Outfits', c.outfit],
    ['Back blings', c.backpack],
    ['Pickaxes', c.pickaxe],
    ['Gliders', c.glider],
    ['Emotes', c.emote],
    ['Kicks', c.shoe],
    ['Wraps & contrails', (c.wrap ?? 0) + (c.contrail ?? 0) || undefined],
    ['Sprays, emoticons & toys', (c.spray ?? 0) + (c.emoji ?? 0) + (c.toy ?? 0) || undefined],
  ].filter((r): r is [string, number] => !!r[1])

  return (
    <main className="screen themed" style={{ paddingLeft: 0, paddingRight: 0 }}>
      <nav className="nav" style={{ padding: '0 24px' }}>
        <button type="button" className="wordmark" onClick={onRestart} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} aria-label="Mint, start over">
          mint<span>.</span>
        </button>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            {theme === 'dark' ? (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10" cy="10" r="3.5" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" /></svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M16.5 12.3A7 7 0 0 1 7.7 3.5a7 7 0 1 0 8.8 8.8z" /></svg>
            )}
          </button>
          <button type="button" className="icon-btn" onClick={share} aria-label="Share">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 13V3M6.5 6.5 10 3l3.5 3.5M4 11v5.5h12V11" /></svg>
          </button>
        </div>
      </nav>

      <div className="m-rise" style={{ padding: '16px 24px 0', display: 'flex', flexDirection: 'column', gap: 2, animationDelay: '80ms' }}>
        <span style={{ fontSize: 13, color: 'var(--t2)' }}>{demo ? 'Example locker' : name ? `${name}'s locker` : 'Your locker'} · {fmt(a.items)} items</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span className="h-display" style={{ fontSize: 68, lineHeight: 1, letterSpacing: '-0.04em' }}>{a.grade.toFixed(1)}</span>
          <span className="h-display" style={{ fontStyle: 'italic', fontSize: 26, color: 'var(--mint)' }}>{a.label}</span>
        </div>
      </div>

      {a.top.length > 0 && (
        <div className="rail" style={{ marginTop: 22, display: 'flex', gap: 14, padding: '4px 24px 30px', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollPaddingLeft: 24 }}>
          {a.top.map((t, i) => (
            <Slab key={t.item.i} item={t.item} height={200} className="m-rise" style={{ flex: 'none', width: 164, scrollSnapAlign: 'start', animationDelay: `${180 + i * 90}ms` }} />
          ))}
        </div>
      )}

      <div className="m-rise" style={{ padding: '0 24px', display: 'flex', flexDirection: 'column', animationDelay: '500ms' }}>
        <span style={{ fontSize: 13, color: 'var(--t2)' }}>Likely sale price</span>
        <span style={{ marginTop: 4, fontSize: 46, fontWeight: 600, lineHeight: 1.05, letterSpacing: '-0.035em', fontVariantNumeric: 'tabular-nums' }}>
          €{fmt(a.eurLow)} – {fmt(a.eurHigh)}
        </span>
        <div style={{ marginTop: 18, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
          {TIERS.map((t, i) => (
            <span key={t.name} style={{ position: 'relative', height: 4, borderRadius: 2, background: i < a.tier ? 'var(--t3)' : 'var(--track)' }}>
              {i === a.tier && (
                <>
                  <span className="m-fill" style={{ position: 'absolute', inset: 0, width: `${within * 100}%`, borderRadius: 2, background: 'var(--mint)' }} />
                  <span className="m-slide" style={{ position: 'absolute', left: `calc(${within * 100}% - 7px)`, top: -5, width: 14, height: 14, borderRadius: '50%', background: 'var(--mint)', boxShadow: '0 0 0 3px var(--bg)' }} />
                </>
              )}
            </span>
          ))}
        </div>
        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, fontSize: 12, color: 'var(--t2)' }}>
          {TIERS.map((t, i) => <span key={t.name} style={i === a.tier ? { color: 'var(--ink)', fontWeight: 600 } : undefined}>{t.name}</span>)}
        </div>
      </div>

      <div className="m-rise" style={{ animationDelay: '650ms', margin: '28px 24px 0', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', borderTop: '1px solid var(--rule)', borderBottom: '1px solid var(--rule)' }}>
        <div style={{ padding: '16px 12px 16px 0', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 12, color: 'var(--t2)' }}>Spent in the shop</span>
          <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{fmt(a.vbucks)} V</span>
          <span style={{ fontSize: 12, color: 'var(--t2)' }}>≈ €{fmt(a.vbucksEur)} at store prices</span>
        </div>
        <div style={{ padding: '16px 0 16px 16px', borderLeft: '1px solid var(--rule)', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 12, color: 'var(--t2)' }}>OG items</span>
          <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{fmt(a.og)}</span>
          <span style={{ fontSize: 12, color: 'var(--t2)' }}>Chapter 1, Seasons 1–2</span>
        </div>
      </div>

      <dl style={{ margin: '22px 24px 0', display: 'flex', flexDirection: 'column' }}>
        {rows.map(([k, v], i) => (
          <div key={k} className="m-rise" style={{ animationDelay: `${800 + i * 60}ms`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 42, borderBottom: '1px solid var(--rule)', fontSize: 15 }}>
            <dt style={{ color: 'var(--t2)' }}>{k}</dt>
            <dd style={{ margin: 0, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{fmt(v)}</dd>
          </div>
        ))}
      </dl>
      {unsure > 0 && (
        <p className="m-rise" style={{ margin: '14px 24px 0', fontSize: 13, lineHeight: 1.5, color: 'var(--t2)', animationDelay: '1100ms' }}>
          {fmt(unsure)} {unsure === 1 ? 'tile was' : 'tiles were'} too unclear to identify and {unsure === 1 ? 'is' : 'are'} not counted. Sharper screenshots help.
        </p>
      )}

      <div className="m-rise" style={{ marginTop: 'auto', paddingTop: 32, padding: '32px 24px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', animationDelay: '1200ms' }}>
        <button type="button" className="btn" onClick={share}>{shared || 'Share your grade'}</button>
        {!demo && epic?.enabled && (
          name ? (
            <p className="fine" style={{ marginTop: 12 }}>
              Signed in as {name} ·{' '}
              <button type="button" className="link-btn" onClick={async () => { await epicSignOut(); setEpic({ enabled: true, name: null }) }}>Sign out</button>
            </p>
          ) : (
            <>
              <button type="button" className="btn-ghost epic-btn" onClick={onSignIn}>Sign in with Epic Games</button>
              <p className="fine" style={{ marginTop: 8 }}>Optional. Puts your Epic name on your grade. Mint only gets your display name, never your locker or login.</p>
            </>
          )
        )}
        <button type="button" className="nav-link" style={{ marginTop: 6 }} onClick={onRestart}>
          {demo ? 'Price my own locker' : 'Start over'}
        </button>
        <p className="fine" style={{ marginTop: 6 }}>
          An estimate, not an offer. <Link href="/how" style={{ color: 'var(--t2)' }}>How we estimate</Link>
          <br />Not affiliated with Epic Games.
        </p>
      </div>
    </main>
  )
}
