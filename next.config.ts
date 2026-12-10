import type { NextConfig } from 'next'

// Static export: everything (including matching) runs in the browser, served from Cloudflare.
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  turbopack: { root: import.meta.dirname },
}

export default nextConfig
