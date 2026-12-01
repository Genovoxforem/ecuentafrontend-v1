/**
 * OfferBanner30 — reusable 30% offer banner injected into product pages.
 *
 * Variants:
 *   "banner"  – full-width dismissible strip (used at the top of ProductsList)
 *   "card"    – compact inline card (used inside ProductDetail under the hero)
 *   "row"     – tiny pill badge overlaid on a product table row price cell
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Tag, Zap, ExternalLink } from 'lucide-react'
import { ROUTES } from '../../routes'

const OFFER_CODE = 'ECU-30-SAVE'
const OFFER_PATH = ROUTES.offer30

// ─── Types ───────────────────────────────────────────────────────────────────
type Variant = 'banner' | 'card' | 'row'

interface OfferBanner30Props {
  variant?: Variant
  /** For "row" variant: original price to show discounted value next to it */
  originalPrice?: number
  className?: string
}

// ─── Helper: format price ─────────────────────────────────────────────────────
function discounted(price: number) {
  return Math.round(price * 0.7 * 100) / 100
}

// ─── VARIANT: banner (full-width, dismissible) ────────────────────────────────
function BannerVariant() {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null

  return (
    <div
      style={{
        background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 40%, #1e3a5f 100%)',
        borderBottom: '1px solid rgba(99,102,241,0.3)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Shimmer sweep */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.03) 50%, transparent 100%)',
          animation: 'bannerShimmer 3s ease-in-out infinite',
          pointerEvents: 'none',
        }}
      />

      <style>{`
        @keyframes bannerShimmer {
          0%,100% { transform: translateX(-100%); }
          50%      { transform: translateX(100%); }
        }
        @keyframes pulseBadge {
          0%,100% { transform: scale(1); }
          50%      { transform: scale(1.06); }
        }
      `}</style>

      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '10px 48px 10px 16px',
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        {/* 30% badge */}
        <div
          style={{
            background: 'linear-gradient(135deg, #f59e0b, #f97316)',
            borderRadius: 8,
            padding: '4px 10px',
            fontWeight: 900,
            fontSize: 13,
            color: '#fff',
            flexShrink: 0,
            animation: 'pulseBadge 2s ease-in-out infinite',
            boxShadow: '0 2px 8px rgba(245,158,11,0.4)',
          }}
        >
          🎯 30% OFF
        </div>

        <span style={{ color: '#e0e7ff', fontSize: 14, fontWeight: 600 }}>
          Special offer on Ecuenta subscriptions — use code{' '}
          <code
            style={{
              background: 'rgba(245,158,11,0.15)',
              border: '1px solid rgba(245,158,11,0.4)',
              borderRadius: 4,
              padding: '1px 7px',
              color: '#fbbf24',
              fontWeight: 800,
              letterSpacing: 1,
              fontSize: 13,
            }}
          >
            {OFFER_CODE}
          </code>{' '}
          at checkout.
        </span>

        <Link
          to={OFFER_PATH}
          style={{
            background: 'linear-gradient(135deg, #f59e0b, #f97316)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 13,
            borderRadius: 7,
            padding: '5px 14px',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            flexShrink: 0,
            boxShadow: '0 2px 10px rgba(245,158,11,0.3)',
          }}
        >
          <Zap size={13} /> Claim offer
        </Link>

        <span style={{ color: 'rgba(224,231,255,0.5)', fontSize: 12 }}>
          ZMW 5,500 instead of ZMW 8,950 · Limited time
        </span>
      </div>

      {/* Dismiss button */}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        title="Dismiss"
        style={{
          position: 'absolute',
          top: '50%',
          right: 12,
          transform: 'translateY(-50%)',
          background: 'rgba(255,255,255,0.08)',
          border: 'none',
          borderRadius: 6,
          color: 'rgba(224,231,255,0.6)',
          cursor: 'pointer',
          padding: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'background 0.15s',
        }}
        onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.15)')}
        onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.08)')}
      >
        <X size={15} />
      </button>
    </div>
  )
}

// ─── VARIANT: card (compact inline) ──────────────────────────────────────────
function CardVariant() {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(30,27,75,0.95) 0%, rgba(49,46,129,0.9) 50%, rgba(30,58,95,0.95) 100%)',
        border: '1px solid rgba(99,102,241,0.35)',
        borderRadius: 12,
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        flexWrap: 'wrap',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Glow blob */}
      <div
        style={{
          position: 'absolute',
          right: -30,
          top: -30,
          width: 100,
          height: 100,
          background: 'radial-gradient(circle, rgba(245,158,11,0.15) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Icon badge */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f59e0b, #f97316)',
          borderRadius: 10,
          width: 44,
          height: 44,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          boxShadow: '0 4px 12px rgba(245,158,11,0.35)',
        }}
      >
        <Tag size={20} color="#fff" />
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 160 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <span style={{ color: '#fbbf24', fontWeight: 800, fontSize: 14 }}>30% OFF — Ecuenta Subscription</span>
          <span
            style={{
              background: 'rgba(245,158,11,0.15)',
              border: '1px solid rgba(245,158,11,0.3)',
              borderRadius: 4,
              padding: '1px 6px',
              fontSize: 11,
              fontWeight: 700,
              color: '#f59e0b',
            }}
          >
            LIMITED
          </span>
        </div>
        <div style={{ color: 'rgba(224,231,255,0.7)', fontSize: 12, lineHeight: 1.5 }}>
          Use code{' '}
          <span style={{ color: '#fbbf24', fontWeight: 700, letterSpacing: 0.5 }}>{OFFER_CODE}</span>
          {' '}to get ZMW 5,500 instead of ZMW 8,950 · includes free installation &amp; training
        </div>
      </div>

      {/* CTA */}
      <Link
        to={OFFER_PATH}
        style={{
          background: 'linear-gradient(135deg, #f59e0b, #f97316)',
          color: '#fff',
          fontWeight: 700,
          fontSize: 13,
          borderRadius: 8,
          padding: '8px 16px',
          textDecoration: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          flexShrink: 0,
          boxShadow: '0 2px 10px rgba(245,158,11,0.3)',
          whiteSpace: 'nowrap',
        }}
      >
        <ExternalLink size={12} /> See offer
      </Link>

      {/* Dismiss */}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        title="Dismiss"
        style={{
          position: 'absolute',
          top: 8,
          right: 8,
          background: 'rgba(255,255,255,0.07)',
          border: 'none',
          borderRadius: 5,
          color: 'rgba(224,231,255,0.5)',
          cursor: 'pointer',
          padding: 3,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <X size={13} />
      </button>
    </div>
  )
}

// ─── VARIANT: row (tiny pill on a price cell) ─────────────────────────────────
function RowVariant({ originalPrice }: { originalPrice?: number }) {
  if (originalPrice == null) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          background: 'linear-gradient(135deg, #f59e0b, #f97316)',
          color: '#fff',
          fontSize: 10,
          fontWeight: 800,
          borderRadius: 4,
          padding: '1px 5px',
          marginLeft: 4,
          verticalAlign: 'middle',
          letterSpacing: 0.3,
        }}
      >
        30% OFF
      </span>
    )
  }

  const sale = discounted(originalPrice)
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
      <span style={{ textDecoration: 'line-through', color: 'var(--color-text-faint, #9ca3af)', fontSize: 11 }}>
        {originalPrice.toLocaleString()}
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ color: 'var(--color-text, #111)', fontWeight: 700, fontSize: 13 }}>
          {sale.toLocaleString()}
        </span>
        <span
          style={{
            background: 'linear-gradient(135deg, #f59e0b, #f97316)',
            color: '#fff',
            fontSize: 10,
            fontWeight: 800,
            borderRadius: 4,
            padding: '1px 5px',
            letterSpacing: 0.3,
          }}
        >
          -30%
        </span>
      </span>
    </span>
  )
}

// ─── Main export ──────────────────────────────────────────────────────────────
export function OfferBanner30({ variant = 'banner', originalPrice, className }: OfferBanner30Props) {
  return (
    <div className={className}>
      {variant === 'banner' && <BannerVariant />}
      {variant === 'card'   && <CardVariant />}
      {variant === 'row'    && <RowVariant originalPrice={originalPrice} />}
    </div>
  )
}
