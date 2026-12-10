import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy · Mint', description: 'What Mint does with your data: screenshots stay on your device, no account needed.' }

const UPDATED = '10 December 2026'

const sections: [string, string][] = [
  ['Your screenshots and recordings', 'They are read in your browser, on your device. Mint finds the item tiles and matches them there. Nothing you pick is uploaded, stored or sent anywhere.'],
  ['Your result', 'The grade and the items found are kept in your browser for the current tab only (session storage), so a reload or a sign-in doesn’t lose them. They are never sent to us. Your light or dark choice is saved in your browser.'],
  ['Sign in with Epic Games (optional)', 'If you choose to sign in, Epic Games asks you to allow Mint to see your basic profile. Mint then receives your Epic display name, gives Epic’s access token back straight away and keeps nothing on its servers. Your name is stored in a signed cookie on your device for 30 days, only to show it on your result. Sign out on the result page to delete it. Mint never sees your password and has no access to your locker, purchases or account. Epic’s own privacy policy applies to the sign-in itself.'],
  ['Item data and pictures', 'The item catalogue comes with Mint. Item pictures are loaded from fortnite-api.com, a community service, which sees your IP address like any website you load images from.'],
  ['Hosting', 'Mint runs on Cloudflare, which processes standard request data (such as your IP address) to deliver the site and keep it secure. Mint has no analytics, no ads and no tracking cookies.'],
  ['Your rights', 'Mint stores no personal data on its servers, so there is nothing for us to look up, export or delete. To remove what is on your device, sign out and clear the site’s data in your browser.'],
]

export default function Privacy() {
  return (
    <main className="screen">
      <nav className="nav">
        <Link className="wordmark" href="/">mint<span>.</span></Link>
      </nav>
      <h1 className="h-display m-rise" style={{ marginTop: 28, fontSize: 44, lineHeight: 1.02 }}>
        <em>Privacy</em>
      </h1>
      <p className="m-rise" style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.55, color: 'var(--t2)', animationDelay: '80ms' }}>
        Short version: your screenshots never leave your device, and you don’t need an account.
      </p>
      <div style={{ marginTop: 24 }}>
        {sections.map(([h, p], i) => (
          <section key={h} className="m-rise" style={{ padding: '18px 0', borderTop: '1px solid var(--rule)', animationDelay: `${120 + i * 60}ms` }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{h}</h2>
            <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.55, color: 'var(--t2)' }}>{p}</p>
          </section>
        ))}
      </div>
      <p className="fine" style={{ marginTop: 'auto', paddingTop: 24, textAlign: 'left' }}>
        Questions: <a href="https://github.com/Fallka0/mint/issues" style={{ color: 'var(--t2)' }}>open an issue on GitHub</a>. Updated {UPDATED}.
        <br />Mint is a fan project, not affiliated with or endorsed by Epic Games. Fortnite is a trademark of Epic Games, Inc.
      </p>
    </main>
  )
}
