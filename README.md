# Mint

What's your Fortnite locker worth? Screenshot your locker, and Mint finds every item, grades the
collection 0–10 and estimates its value. No Epic login; screenshots are processed on the device.

Live at https://mint.planary.ch (Cloudflare Workers, static assets).

## How it works

- `scripts/fetch-catalog.ts` downloads the cosmetics catalog and item icons from fortnite-api.com into `.cache/`.
- `scripts/build-index.ts` turns the icons into compact colour/shape fingerprints:
  `public/index/fp.bin` (int8 vectors) and `public/index/meta.json` (item facts). Both are committed.
- In the browser, a web worker (`src/lib/match/scan.worker.ts`) finds the tile grid in each
  screenshot (`grid.ts`), fingerprints every tile (`fingerprint.ts`) and finds the closest items (`matcher.ts`).
- `src/lib/value.ts` is the pricing model: shop prices for V-Bucks spent, and a transparent scarcity
  formula for the grade and the € estimate.

## Commands

```sh
npm run dev                          # local dev server
npm run build                        # static export to out/
npx wrangler deploy                  # deploy out/ to mint.planary.ch

node scripts/fetch-catalog.ts        # refresh catalog + icons (~200 MB in .cache)
node scripts/build-index.ts          # rebuild the fingerprint index
node scripts/eval-synthetic.ts 600 type+rarity   # matching accuracy on synthetic tiles
node scripts/eval-grid.ts 9          # detection + matching on synthetic locker screenshots
```

Mint is a fan project, not affiliated with or endorsed by Epic Games.
