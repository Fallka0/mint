'use client'

import { useRef } from 'react'
import { iconUrl, type ItemType } from '@/lib/catalog'
import type { ScanOutcome } from '@/lib/scan'
import { itemValue } from '@/lib/value'
import { isVideo } from '@/lib/video'

type Props = { out: ScanOutcome; onMore: (files: File[]) => void; onReveal: () => void; onRestart: () => void }

/** The locker's tabs, in the order Fortnite shows them. The Emotes tab also holds sprays,
 * emoticons and toys. */
const TABS: { label: string; types: ItemType[] }[] = [
  { label: 'Outfits', types: ['outfit'] },
  { label: 'Back blings', types: ['backpack'] },
  { label: 'Pickaxes', types: ['pickaxe'] },
  { label: 'Gliders', types: ['glider'] },
  { label: 'Kicks', types: ['shoe'] },
  { label: 'Contrails', types: ['contrail'] },
  { label: 'Emotes', types: ['emote', 'spray', 'emoji', 'toy'] },
  { label: 'Wraps', types: ['wrap'] },
]

const fmt = (n: number) => n.toLocaleString('en-US')

/** After scanning: what we found per locker tab, which tabs are missing, and a chance to add
 * more screenshots before the grade is revealed. */
export function Review({ out, onMore, onReveal, onRestart }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const count = (types: ItemType[]) => out.items.filter((it) => types.includes(it.t)).length
  const rows = TABS.map((t) => ({ ...t, n: count(t.types) }))
  const missing = rows.filter((r) => r.n === 0)
  const outfits = out.items.filter((it) => it.t === 'outfit').sort((a, b) => itemValue(b) - itemValue(a))
  const shown = outfits.slice(0, 12)

  return (
    <main className="screen">
      <nav className="nav m-rise">
        <button type="button" className="wordmark" onClick={onRestart} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} aria-label="Mint, start over">
          mint<span>.</span>
        </button>
        <span style={{ fontSize: 13, color: 'var(--t2)' }}>{sources(out)}</span>
      </nav>

      <div className="m-rise" style={{ marginTop: 18, animationDelay: '80ms' }}>
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--t2)' }}>Found in your locker</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
          <span className="h-display" style={{ fontSize: 64, lineHeight: 1, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>{fmt(out.items.length)}</span>
          <span className="h-display" style={{ fontSize: 24, fontStyle: 'italic', color: 'var(--t2)' }}>items</span>
        </div>
      </div>

      {shown.length > 0 && (
        <div className="m-rise review-strip" style={{ animationDelay: '160ms' }} aria-label="Some of the outfits we found">
          {shown.map((it) => (
            <span key={it.i} className="review-thumb" title={it.n}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={iconUrl(it.i)} alt={it.n} loading="lazy" decoding="async" />
            </span>
          ))}
          {outfits.length > shown.length && <span className="review-more">+{fmt(outfits.length - shown.length)}</span>}
        </div>
      )}

      <ul className="m-rise review-list" style={{ animationDelay: '240ms' }}>
        {rows.map((r) => (
          <li key={r.label} data-missing={r.n === 0 || undefined}>
            <span>{r.label}</span>
            <span>{r.n ? fmt(r.n) : 'Not scanned'}</span>
          </li>
        ))}
      </ul>

      <div className="m-rise" style={{ marginTop: 'auto', paddingTop: 24, animationDelay: '320ms' }}>
        {missing.length > 0 && (
          <p style={{ margin: '0 0 16px', fontSize: 14, lineHeight: 1.5, color: 'var(--t2)' }}>
            {count(['outfit']) === 0
              ? 'No outfits yet. They count the most, so screenshot the Outfits tab first.'
              : `Missing ${listOf(missing.map((m) => m.label.toLowerCase()))}. Add those tabs for a fuller price, or reveal now.`}
          </p>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(e) => { const f = [...(e.target.files ?? [])].filter((x) => x.type.startsWith('image/') || isVideo(x)); e.target.value = ''; if (f.length) onMore(f) }}
        />
        <button type="button" className="btn" onClick={onReveal}>Reveal my grade</button>
        <button type="button" className="btn-ghost" style={{ width: '100%', marginTop: 10, minHeight: 52 }} onClick={() => input.current?.click()}>
          Add screenshots or a recording
        </button>
        {out.unsure > 0 && (
          <p className="fine">{fmt(out.unsure)} tile{out.unsure === 1 ? ' was' : 's were'} too unclear to identify and won&apos;t count.</p>
        )}
      </div>
    </main>
  )
}

function listOf(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

function sources(out: ScanOutcome): string {
  const parts = []
  if (out.screenshots) parts.push(`${out.screenshots} screenshot${out.screenshots === 1 ? '' : 's'}`)
  if (out.recordings) parts.push(`${out.recordings} recording${out.recordings === 1 ? '' : 's'}`)
  return parts.join(' · ')
}
