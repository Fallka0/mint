// The only server code Mint has: optional "Sign in with Epic Games" (Epic Account Services,
// official OAuth). Everything else is the static site, served straight from assets.
//
// Epic's login only shares the player's display name (scope basic_profile) and never the
// locker. We exchange the code for a token, read the display name from it, revoke the token
// right away and keep nothing on the server: the name lives in a signed cookie on the device.
//
// Secrets (wrangler secret put …): EPIC_CLIENT_ID, EPIC_CLIENT_SECRET, SESSION_SECRET.
// Optional: EPIC_DEPLOYMENT_ID. Without them sign-in is simply switched off.

type Env = {
  ASSETS: { fetch: (req: Request) => Promise<Response> }
  EPIC_CLIENT_ID?: string
  EPIC_CLIENT_SECRET?: string
  EPIC_DEPLOYMENT_ID?: string
  SESSION_SECRET?: string
}

const AUTHORIZE = 'https://www.epicgames.com/id/authorize'
const TOKEN = 'https://api.epicgames.dev/epic/oauth/v2/token'
const REVOKE = 'https://api.epicgames.dev/epic/oauth/v2/revoke'
const STATE_COOKIE = 'mint_state'
const SESSION_COOKIE = 'mint_epic'
const SESSION_DAYS = 30

const worker = {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/auth/')) return env.ASSETS.fetch(req)
    try {
      switch (url.pathname) {
        case '/auth/epic/status': return await status(req, env)
        case '/auth/epic/start': return start(url, env)
        case '/auth/epic/callback': return await callback(req, url, env)
        case '/auth/epic/logout': return logout(req)
      }
      return new Response('Not found', { status: 404 })
    } catch {
      return redirect('/?epic=error', [clear(STATE_COOKIE, '/auth/epic')])
    }
  },
}
export default worker

const configured = (env: Env) => !!(env.EPIC_CLIENT_ID && env.EPIC_CLIENT_SECRET && env.SESSION_SECRET)
/** Must match a redirect URL registered with Epic exactly; always https except on this machine. */
const callbackUrl = (url: URL) =>
  `${['127.0.0.1', 'localhost'].includes(url.hostname) ? url.origin : `https://${url.host}`}/auth/epic/callback`

/** Whether sign-in is available and, if signed in, the display name. */
async function status(req: Request, env: Env): Promise<Response> {
  const name = configured(env) ? await readSession(req, env.SESSION_SECRET!) : null
  return Response.json({ enabled: configured(env), name }, { headers: { 'cache-control': 'no-store' } })
}

function start(url: URL, env: Env): Response {
  if (!configured(env)) return new Response('Sign-in is not set up', { status: 404 })
  const state = randomHex(16)
  const to = new URL(AUTHORIZE)
  to.searchParams.set('client_id', env.EPIC_CLIENT_ID!)
  to.searchParams.set('response_type', 'code')
  to.searchParams.set('scope', 'basic_profile')
  to.searchParams.set('redirect_uri', callbackUrl(url))
  to.searchParams.set('state', state)
  return redirect(to.toString(), [cookie(STATE_COOKIE, state, { path: '/auth/epic', maxAge: 600 })])
}

async function callback(req: Request, url: URL, env: Env): Promise<Response> {
  if (!configured(env)) return new Response('Sign-in is not set up', { status: 404 })
  const code = url.searchParams.get('code'), state = url.searchParams.get('state')
  const clearState = clear(STATE_COOKIE, '/auth/epic')
  // cancelled on Epic's page, or a forged / stale callback
  if (!code || !state || state !== getCookie(req, STATE_COOKIE)) return redirect('/?epic=cancelled', [clearState])

  const basic = btoa(`${env.EPIC_CLIENT_ID}:${env.EPIC_CLIENT_SECRET}`)
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(url), scope: 'basic_profile' })
  if (env.EPIC_DEPLOYMENT_ID) body.set('deployment_id', env.EPIC_DEPLOYMENT_ID)
  const res = await fetch(TOKEN, { method: 'POST', headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' }, body })
  if (!res.ok) return redirect('/?epic=error', [clearState])
  const token = (await res.json()) as { access_token: string }
  const name = displayName(token.access_token)
  // we only needed the name: give the token back so it can't be used for anything else
  await fetch(REVOKE, { method: 'POST', headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: token.access_token }) }).catch(() => {})
  if (!name) return redirect('/?epic=error', [clearState])

  const session = await sign({ n: name, exp: Date.now() + SESSION_DAYS * 864e5 }, env.SESSION_SECRET!)
  return redirect('/?epic=signed-in', [clearState, cookie(SESSION_COOKIE, session, { path: '/', maxAge: SESSION_DAYS * 86400 })])
}

function logout(req: Request): Response {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  return new Response(null, { status: 204, headers: { 'set-cookie': clear(SESSION_COOKIE, '/') } })
}

/** The display name from the access token (a JWT straight from Epic's token endpoint). */
function displayName(jwt: string): string | null {
  try {
    const part = jwt.replace(/^eg1~/, '').split('.')[1]
    const json = JSON.parse(new TextDecoder().decode(fromB64url(part))) as { dn?: string }
    return typeof json.dn === 'string' && json.dn ? json.dn.slice(0, 64) : null
  } catch {
    return null
  }
}

// --- signed session cookie: base64url(json).base64url(hmac) ---

async function key(secret: string) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

async function sign(data: { n: string; exp: number }, secret: string): Promise<string> {
  const payload = toB64url(new TextEncoder().encode(JSON.stringify(data)))
  const mac = await crypto.subtle.sign('HMAC', await key(secret), new TextEncoder().encode(payload))
  return `${payload}.${toB64url(new Uint8Array(mac))}`
}

async function readSession(req: Request, secret: string): Promise<string | null> {
  const raw = getCookie(req, SESSION_COOKIE)
  if (!raw) return null
  const [payload, mac] = raw.split('.')
  if (!payload || !mac) return null
  const ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64url(mac), new TextEncoder().encode(payload))
  if (!ok) return null
  const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { n: string; exp: number }
  return data.exp > Date.now() ? data.n : null
}

// --- small helpers ---

function redirect(to: string, cookies: string[]): Response {
  const headers = new Headers({ location: to, 'cache-control': 'no-store' })
  for (const c of cookies) headers.append('set-cookie', c)
  return new Response(null, { status: 302, headers })
}

function cookie(name: string, value: string, o: { path: string; maxAge: number }): string {
  return `${name}=${value}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; Secure; SameSite=Lax`
}

function clear(name: string, path: string): string {
  return `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
}

function getCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=')
  }
  return null
}

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function toB64url(b: Uint8Array): string {
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
