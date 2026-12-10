import type { Metadata, Viewport } from 'next'
import { Bodoni_Moda, Host_Grotesk } from 'next/font/google'
import './globals.css'

const display = Bodoni_Moda({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-display', display: 'swap' })
const text = Host_Grotesk({ subsets: ['latin'], variable: '--font-text', display: 'swap' })

export const metadata: Metadata = {
  title: 'Mint · What is your locker worth?',
  description: 'Screenshot your Fortnite locker. Mint finds every item, grades the collection and prices it. No login needed, and your screenshots never leave your phone.',
  metadataBase: new URL('https://mint.planary.ch'),
  openGraph: { title: 'Mint · What is your locker worth?', description: 'Grade and price your locker from screenshots. No login needed.', url: '/' },
}

export const viewport: Viewport = { themeColor: '#08080a', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

// Applies the saved theme before first paint so the light theme doesn't flash dark.
const themeScript = `try{var t=localStorage.getItem('mint-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
