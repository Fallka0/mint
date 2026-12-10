'use client'

import { useEffect, useState } from 'react'
import type { Item } from '@/lib/catalog'
import { INDEX_VERSION } from '@/lib/match/index-version'
import { STALE } from '@/lib/match/errors'
import { epicSignIn, takePending } from '@/lib/epic'
import { appraise, type Appraisal } from '@/lib/value'
import { scanScreenshots, warmUp, type ScanOutcome, type ScanProgress } from '@/lib/scan'
import { Home } from '@/components/Home'
import { Scanning } from '@/components/Scanning'
import { Reveal } from '@/components/Reveal'
import { Result } from '@/components/Result'
import { Review } from '@/components/Review'

type View =
  | { k: 'home'; error?: string }
  | { k: 'scanning'; progress: ScanProgress | null }
  | { k: 'review'; out: ScanOutcome }
  | { k: 'reveal' | 'result'; a: Appraisal; items: Item[]; unsure: number; demo: boolean }

const DEMO_OG = ['Renegade Raider', 'Black Knight', 'Aerial Assault Trooper', 'Sparkle Specialist', 'Galaxy', 'IKONIK', 'Raven', 'Skull Trooper', 'Ghoul Trooper', 'Blue Squire']

/** An example locker: some well-known OG outfits plus a few hundred ordinary items. */
async function demoLocker(): Promise<Item[]> {
  const { items }: { items: Item[] } = await fetch(`/index/${INDEX_VERSION}/meta.json`).then((r) => r.json())
  const picked = DEMO_OG.map((n) => items.find((x) => x.n === n && x.t === 'outfit')).filter((x): x is Item => !!x)
  let seed = 11
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const pool = items.filter((x) => x.s === 'shop' || x.s === 'battlepass')
  const owned = new Map(picked.map((x) => [x.i, x]))
  while (owned.size < 420) { const x = pool[Math.floor(rnd() * pool.length)]; owned.set(x.i, x) }
  return [...owned.values()]
}

export default function Page() {
  const [view, setView] = useState<View>({ k: 'home' })

  // back from Epic's sign-in page: show the result again (it was kept in sessionStorage)
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (!params.has('epic')) return
    history.replaceState(null, '', '/')
    const p = takePending()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring state from before a full-page redirect
    if (p) setView({ k: 'result', a: appraise(p.items), items: p.items, unsure: p.unsure, demo: p.demo })
  }, [])

  const run = async (files: File[], prior?: ScanOutcome) => {
    setView({ k: 'scanning', progress: null })
    try {
      const out = await scanScreenshots(files, (progress) => setView({ k: 'scanning', progress }), prior)
      if (out.items.length === 0) {
        setView({
          k: 'home',
          error: out.tiles === 0
            ? "We couldn't find a locker grid in those screenshots. Open a locker tab so the item tiles fill the screen, then screenshot it."
            : "We found item tiles but couldn't identify any of them. Try sharper, uncropped screenshots.",
        })
        return
      }
      setView({ k: 'review', out })
      window.scrollTo(0, 0)
    } catch (e) {
      // adding to an earlier scan: keep what we had
      if (prior) { setView({ k: 'review', out: prior }); return }
      setView({
        k: 'home',
        error: e instanceof Error && e.message === STALE
          ? 'Mint was just updated. Reload this page, then pick your screenshots again.'
          : 'Something went wrong reading those screenshots. Please try again.',
      })
    }
  }

  const demo = async () => {
    setView({ k: 'scanning', progress: null })
    const items = await demoLocker()
    setView({ k: 'reveal', a: appraise(items), items, unsure: 0, demo: true })
  }

  switch (view.k) {
    case 'home':
      return <Home onFiles={run} onDemo={demo} onPick={warmUp} error={view.error} />
    case 'scanning':
      return <Scanning progress={view.progress} />
    case 'review':
      return (
        <Review
          out={view.out}
          onMore={(files) => run(files, view.out)}
          onReveal={() => setView({ k: 'reveal', a: appraise(view.out.items), items: view.out.items, unsure: view.out.unsure, demo: false })}
          onRestart={() => setView({ k: 'home' })}
        />
      )
    case 'reveal':
      return <Reveal a={view.a} onDone={() => { setView({ ...view, k: 'result' }); window.scrollTo(0, 0) }} />
    case 'result':
      return <Result a={view.a} unsure={view.unsure} demo={view.demo} onRestart={() => setView({ k: 'home' })} onSignIn={() => epicSignIn({ items: view.items, unsure: view.unsure, demo: view.demo })} />
  }
}
