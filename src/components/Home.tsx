'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import type { Item } from '@/lib/catalog'
import { Slab } from './Slab'
import { isVideo } from '@/lib/video'

// The hero item. Hard-coded so the home screen doesn't need the item index.
const HERO: Item = { i: 'cid_028_athena_commando_f', n: 'Renegade Raider', t: 'outfit', r: 'rare', cs: [1, 1], s: 'shop', sd: 84, sf: 0, sl: 0 }

type Props = { onFiles: (files: File[]) => void; onDemo: () => void; onPick: () => void; error?: string }

export function Home({ onFiles, onDemo, onPick, error }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)

  const take = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith('image/') || isVideo(f))
    if (files.length) onFiles(files)
  }

  return (
    <main
      className="screen"
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files) }}
    >
      <div className="spot" aria-hidden="true" />
      <nav className="nav m-rise">
        <span className="wordmark">mint<span>.</span></span>
        <Link className="nav-link" href="/how">How it works</Link>
      </nav>

      <div className="m-rise" style={{ position: 'relative', marginTop: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', animationDelay: '120ms' }}>
        <Slab item={HERO} height={300} large sheen className="m-float" style={{ width: 'min(256px, 68vw)' }} />
        <div className="m-shadow" aria-hidden="true" style={{ width: 220, height: 16, marginTop: 12, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(0,0,0,.9), rgba(0,0,0,0))' }} />
      </div>

      <h1 className="h-display m-rise" style={{ position: 'relative', marginTop: 20, fontSize: 'clamp(38px, 11vw, 46px)', lineHeight: 1.02, textAlign: 'center', animationDelay: '320ms' }}>
        What&apos;s your locker <em>worth?</em>
      </h1>
      <p className="m-rise" style={{ position: 'relative', margin: '14px auto 0', maxWidth: 300, fontSize: 15, lineHeight: 1.5, color: 'var(--t2)', textAlign: 'center', animationDelay: '440ms' }}>
        Screenshot or screen-record each tab of your locker. We find every item, grade the collection and price it.
      </p>

      <div className="m-rise" style={{ position: 'relative', marginTop: 'auto', paddingTop: 28, animationDelay: '560ms' }}>
        {error && <p role="alert" style={{ margin: '0 0 14px', fontSize: 14, lineHeight: 1.5, color: 'var(--ink)', textAlign: 'center' }}>{error}</p>}
        <input
          ref={input}
          id="shots"
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(e) => take(e.target.files)}
        />
        <button
          type="button"
          className="btn"
          style={drag ? { outline: '2px solid var(--mint)', outlineOffset: 4 } : undefined}
          onClick={() => { onPick(); input.current?.click() }}
        >
          {drag ? 'Drop your screenshots or recording' : 'Price my locker'}
        </button>
        <p className="fine">
          No login needed. Screenshots and recordings stay on your phone.{' '}
          <button type="button" className="nav-link" style={{ display: 'inline', minHeight: 0, fontSize: 12, textDecoration: 'underline', color: 'var(--t2)' }} onClick={onDemo}>
            See an example
          </button>
        </p>
        <p className="fine" style={{ marginTop: 4 }}>Not affiliated with Epic Games. <Link href="/privacy" style={{ color: 'var(--t3)' }}>Privacy</Link></p>
      </div>
    </main>
  )
}
