// ============================================================
// FILE: app/components/shell/cards.tsx
//
// Kartu statistik & kartu "Tindakan cepat" bersama.
// `urutan` mengatur jeda animasi masuk (0.07s per kartu).
// Komponen murni (tanpa hook) → bisa dipakai di server & client.
// ============================================================

import Link from 'next/link'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'

export function StatCard({
  label,
  value,
  suffix,
  icon: Icon,
  href,
  progress,
  urutan = 0,
  hint,
}: {
  label: React.ReactNode
  value: React.ReactNode
  suffix?: React.ReactNode
  icon?: LucideIcon
  href?: string
  /** 0–100 → tampilkan progress bar tipis. */
  progress?: number | null
  urutan?: number
  hint?: React.ReactNode
}) {
  const isi = (
    <>
      <div className="flex items-center gap-2.5 mb-3">
        {Icon && (
          <span className="qa-stat__icon">
            <Icon size={16} strokeWidth={2} aria-hidden />
          </span>
        )}
        <span className="text-xs text-ink-500 leading-tight">{label}</span>
      </div>
      <div className="qa-stat__value">
        {value}
        {suffix && <span className="text-base text-ink-500 ml-1 font-sans">{suffix}</span>}
      </div>
      {hint && <div className="text-xs text-ink-500 mt-1">{hint}</div>}
      {progress !== undefined && progress !== null && (
        <div
          className="qa-progress mt-3"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
    </>
  )
  const cls = 'qa-card qa-card--hover qa-rise p-5'
  const style = { '--i': urutan } as React.CSSProperties
  return href ? (
    <Link href={href} className={cls} style={style}>
      {isi}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {isi}
    </div>
  )
}

export function QuickAction({
  title,
  description,
  href,
  icon: Icon,
  urutan = 0,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  href: string
  icon?: LucideIcon
  urutan?: number
}) {
  return (
    <Link href={href} className="qa-card qa-action qa-rise" style={{ '--i': urutan } as React.CSSProperties}>
      {Icon && (
        <span className="qa-stat__icon" style={{ width: 38, height: 38, borderRadius: 11 }}>
          <Icon size={18} strokeWidth={1.9} aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <span className="qa-action__title block">{title}</span>
        {description && <span className="qa-action__desc block">{description}</span>}
      </span>
      <ArrowUpRight className="qa-action__arrow" size={20} aria-hidden />
    </Link>
  )
}
