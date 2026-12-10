'use client'

import type { ScanProgress } from '@/lib/scan'

export function Scanning({ progress }: { progress: ScanProgress | null }) {
  const p = progress
  const pct = p ? p.done / p.total : 0
  const status = !p || p.done === 0
    ? 'Loading the item catalogue…'
    : p.done < p.total
      ? `Reading screenshot ${p.done + 1} of ${p.total}`
      : 'Grading your locker…'
  return (
    <main className="screen screen--deep" aria-busy="true">
      <div className="spot" aria-hidden="true" />
      <nav className="nav">
        <span className="wordmark">mint<span>.</span></span>
      </nav>
      <div style={{ position: 'relative', margin: 'auto 0', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <span className="m-rise" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--t2)' }}>
          Items found
        </span>
        <span className="h-display" aria-live="polite" style={{ marginTop: 8, fontSize: 120, lineHeight: 0.95, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums' }}>
          {p?.found ?? 0}
        </span>
        <div style={{ marginTop: 28, width: 220, height: 2, borderRadius: 1, background: 'var(--track)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: '100%', transformOrigin: 'left center', transform: `scaleX(${Math.max(0.04, pct)})`, background: 'var(--ink)', transition: 'transform .8s var(--ease)' }} />
        </div>
        <p style={{ marginTop: 16, fontSize: 14, color: 'var(--t2)', animation: 'm-pulse 2.4s ease-in-out infinite' }}>{status}</p>
      </div>
      <p className="fine">Everything runs on your device. Nothing is uploaded.</p>
    </main>
  )
}
