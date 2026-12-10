'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { TIERS, type Appraisal } from '@/lib/value'
import { Slab } from './Slab'

type Props = { a: Appraisal; name?: string; onDone: () => void }

const fmt = (n: number) => n.toLocaleString('en-US')

/**
 * The grade climbs through the tiers in stages: it counts up within a tier, pauses, a ring
 * pulses as it crosses into the next tier and the tier name changes. The last stage slows
 * right down before it lands. Then the top items rise in their slabs.
 */
export function Reveal({ a, onDone }: Props) {
  const final = a.tier
  const [stage, setStage] = useState(final + 1) // final + 1 = done (also the reduced-motion state)
  const [v, setV] = useState(a.grade)
  const raf = useRef(0)

  const play = useCallback(() => {
    cancelAnimationFrame(raf.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setStage(final + 1); setV(a.grade); return }
    const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    const out = (t: number) => 1 - Math.pow(1 - t, 4)
    const steps = TIERS.slice(0, final + 1).map((tier, i) => {
      const last = i === final
      const to = last ? a.grade : TIERS[i + 1].from - 0.1
      return { stage: i, from: tier.from, to, dur: last ? 2600 : 1800, hold: last ? 500 : 700, ease: last ? out : io }
    })
    let t0: number | null = null
    setStage(0); setV(0)
    const tick = (now: number) => {
      t0 ??= now + 700
      let el = now - t0
      if (el >= 0) {
        for (const s of steps) {
          if (el < s.dur) { setStage(s.stage); setV(s.from + (s.to - s.from) * s.ease(el / s.dur)); raf.current = requestAnimationFrame(tick); return }
          el -= s.dur
          if (el < s.hold) { setStage(s.stage); setV(s.to); raf.current = requestAnimationFrame(tick); return }
          el -= s.hold
        }
        setStage(final + 1); setV(a.grade)
        return
      }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }, [a.grade, final])

  useEffect(() => {
    raf.current = requestAnimationFrame(play)
    return () => cancelAnimationFrame(raf.current)
  }, [play])

  const done = stage > final
  const tier = Math.min(stage, final)
  const shade = ['#8c8a84', '#c9c7c1', '#f2f0eb', '#f2f0eb'][Math.min(tier, 3)]
  const captions = [
    `Counting ${fmt(a.items)} items…`,
    [a.counts.outfit && `${fmt(a.counts.outfit)} outfits`, a.counts.emote && `${fmt(a.counts.emote)} emotes`, a.counts.pickaxe && `${fmt(a.counts.pickaxe)} pickaxes`].filter(Boolean).join(' · '),
    a.og ? `${a.og} OG ${a.og === 1 ? 'item' : 'items'} from Chapter 1, Seasons 1–2` : `${a.battlePasses} battle passes`,
    a.top[0] ? `Rarest: ${a.top[0].item.n}` : '',
  ]
  const ringColor = (i: number) => (i === final + 1 ? 'rgba(111,227,180,.8)' : 'rgba(242,240,235,.55)')
  const top3 = a.top.slice(0, 3)
  const fan = [
    { at: 1, left: '-2%', bottom: -64, rot: -12, w: 150, h: 210, delay: 450 },
    { at: 2, left: '62%', bottom: -64, rot: 12, w: 150, h: 210, delay: 600 },
    { at: 0, left: '28%', bottom: -28, rot: 0, w: 174, h: 236, delay: 300 },
  ].filter((f) => top3[f.at])

  return (
    <main className="screen screen--deep" style={{ alignItems: 'center' }}>
      <div aria-hidden="true" style={{ position: 'absolute', left: -100, right: -100, top: 120, height: 520, background: `radial-gradient(45% 50% at 50% 45%, rgba(255,255,255,${[0.02, 0.04, 0.06, 0.07, 0.08][Math.min(stage, 4)]}), rgba(255,255,255,0) 70%)`, transition: 'background 1s' }} />
      <nav className="nav" style={{ alignSelf: 'stretch' }}>
        <span className="wordmark">mint<span>.</span></span>
        <button type="button" className="nav-link" onClick={play}>
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2.5 7a4.5 4.5 0 1 0 1.3-3.2M2.5 2v2.5H5" /></svg>
          Replay
        </button>
      </nav>

      <span className="m-rise" style={{ position: 'relative', marginTop: 'clamp(28px, 8vh, 70px)', fontSize: 11, fontWeight: 600, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--t2)' }}>
        Your locker grades
      </span>
      <div style={{ position: 'relative', marginTop: 6, display: 'flex', justifyContent: 'center' }}>
        {stage > 0 && <span key={stage} className="m-ring" aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 300, height: 300, borderRadius: '50%', border: `1px solid ${ringColor(stage)}` }} />}
        <span className="h-display" role="status" aria-label={done ? `Grade ${a.grade.toFixed(1)}, ${a.label}` : undefined} style={{ position: 'relative', fontSize: 'clamp(150px, 48vw, 196px)', lineHeight: 0.92, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums', color: shade, transition: 'color .8s' }}>
          {v.toFixed(1)}
        </span>
      </div>

      <div style={{ position: 'relative', height: 40, marginTop: 4, display: 'flex', alignItems: 'center' }}>
        <span key={done ? 'done' : tier} className="m-swap h-display" style={{ fontStyle: 'italic', fontSize: 36, lineHeight: 1, color: done ? 'var(--mint)' : shade }}>
          {done ? a.label : TIERS[tier].name}
        </span>
      </div>

      <div className="m-rise" style={{ position: 'relative', marginTop: 22, width: 280, animationDelay: '300ms' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
          {TIERS.map((t, i) => {
            const end = TIERS[i + 1]?.from ?? 10
            const f = Math.max(0, Math.min(1, (v - t.from) / (end - t.from)))
            return (
              <span key={t.name} style={{ position: 'relative', height: 3, borderRadius: 2, background: 'var(--track)', overflow: 'hidden' }}>
                <span style={{ position: 'absolute', inset: 0, width: `${f * 100}%`, background: done ? 'var(--mint)' : 'var(--ink)' }} />
              </span>
            )
          })}
        </div>
        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, fontSize: 11 }}>
          {TIERS.map((t, i) => (
            <span key={t.name} style={{ color: i === tier ? 'var(--ink)' : i < tier ? 'var(--t3)' : '#5e5c57', transition: 'color .6s' }}>{t.name}</span>
          ))}
        </div>
      </div>

      <div style={{ position: 'relative', minHeight: 44, marginTop: 18, display: 'flex', alignItems: 'center', fontSize: 13, color: 'var(--t2)', textAlign: 'center' }}>
        {done ? (
          <button type="button" className="btn-ghost m-swap" style={{ animationDelay: '1200ms' }} onClick={onDone}>
            See what it&apos;s worth
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 7h8M7.5 3.5 11 7l-3.5 3.5" /></svg>
          </button>
        ) : (
          <span key={tier} className="m-swap">{captions[tier]}</span>
        )}
      </div>

      {done && fan.map((f) => (
        <div key={f.at} className="m-up" style={{ position: 'absolute', left: f.left, bottom: f.bottom, width: f.w, zIndex: f.at === 0 ? 2 : 1, animationDelay: `${f.delay}ms` }}>
          <div style={{ transform: `rotate(${f.rot}deg)` }}>
            <Slab item={top3[f.at].item} height={f.h} className="m-float" />
          </div>
        </div>
      ))}
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, zIndex: 4, background: 'linear-gradient(rgba(6,6,7,0), var(--bg-deep))' }} />
    </main>
  )
}
