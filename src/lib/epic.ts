// Optional "Sign in with Epic Games" (official Epic Account Services login, handled by
// worker/index.ts). It only gives Mint the player's display name, to put on their result.

import { useEffect, useState } from 'react'
import type { Item } from './catalog.ts'

export type EpicStatus = { enabled: boolean; name: string | null }

const OFF: EpicStatus = { enabled: false, name: null }
const PENDING = 'mint-pending'

/** A result to come back to after Epic's sign-in page. */
export type Pending = { items: Item[]; unsure: number; demo: boolean }

export async function epicStatus(): Promise<EpicStatus> {
  try {
    const r = await fetch('/auth/epic/status', { cache: 'no-store' })
    return r.ok ? ((await r.json()) as EpicStatus) : OFF
  } catch {
    return OFF
  }
}

/** Sign-in state, fetched once on mount; `null` while loading. */
export function useEpic(): [EpicStatus | null, (s: EpicStatus) => void] {
  const [s, set] = useState<EpicStatus | null>(null)
  useEffect(() => {
    let live = true
    epicStatus().then((x) => { if (live) set(x) })
    return () => { live = false }
  }, [])
  return [s, set]
}

/** Goes to Epic's sign-in page, keeping the current result to return to. */
export function epicSignIn(pending: Pending) {
  try { sessionStorage.setItem(PENDING, JSON.stringify(pending)) } catch { /* private mode: result is lost */ }
  // a Worker route, not a Next page: needs a full page load
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.href = '/auth/epic/start'
}

export async function epicSignOut() {
  await fetch('/auth/epic/logout', { method: 'POST' }).catch(() => {})
}

/** The result saved before signing in, once (it's removed when read). */
export function takePending(): Pending | null {
  try {
    const s = sessionStorage.getItem(PENDING)
    sessionStorage.removeItem(PENDING)
    return s ? (JSON.parse(s) as Pending) : null
  } catch {
    return null
  }
}
