import { iconUrl, featuredUrl, TYPE_LABEL, type Item } from '@/lib/catalog'
import { isOg } from '@/lib/value'
import { RARITY_COLOR, rarityLabel } from '@/lib/rarity'

type Props = {
  item: Item
  /** window height in px */
  height: number
  large?: boolean
  sheen?: boolean
  className?: string
  style?: React.CSSProperties
}

/** A graded slab: the label (with a rarity-coloured rule) over the item in a studio window. */
export function Slab({ item, height, large, sheen, className = '', style }: Props) {
  const [c, s] = item.cs
  const intro = c ? (s ? `Ch${c} S${s}` : `Ch${c}`) : 'Fortnite'
  const tag = isOg(item) ? 'OG' : c === 1 && s ? `S${s}` : c ? `C${c}` : ''
  return (
    <div className={`slab ${large ? 'slab--lg' : ''} ${className}`} style={{ ...style, ['--rarity' as string]: RARITY_COLOR[item.r] ?? '#8a8a90' }}>
      <div className="slab-label">
        <div className="slab-meta">
          <span>Fortnite · {intro}</span>
          <b>{item.n}</b>
          <i>{TYPE_LABEL[item.t].one} · {rarityLabel(item.r)}</i>
        </div>
        {tag && <span className="slab-tag">{tag}</span>}
      </div>
      <div className="slab-window" style={{ height }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote art, static export */}
        <img
          src={item.t === 'outfit' ? featuredUrl(item.i) : iconUrl(item.i)}
          alt={item.n}
          loading="lazy"
          crossOrigin="anonymous"
          onError={(e) => {
            const img = e.currentTarget
            if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = iconUrl(item.i) }
          }}
        />
      </div>
      {sheen && <div className="slab-sheen m-sheen" aria-hidden="true" />}
    </div>
  )
}
