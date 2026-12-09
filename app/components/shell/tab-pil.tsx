'use client'

// ============================================================
// FILE: app/components/shell/tab-pil.tsx
//
// Tab bergaya pil bergerak (segmented control), senada dengan pil menu
// sidebar. Lebar tiap tab sama, jadi pil cukup digeser dengan
// transform: translateX (tanpa animasi lebar). Panah kiri/kanan,
// Home/End memindah tab. Mati di prefers-reduced-motion (lihat CSS).
// ============================================================

import { useRef, type ReactNode } from 'react'

export type OpsiTab<T extends string | number> = { value: T; label: ReactNode; labelSr?: string; tanda?: boolean }

export default function TabPil<T extends string | number>({
  opsi,
  value,
  onChange,
  label,
  kecil = false,
  className = '',
}: {
  opsi: OpsiTab<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  kecil?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const idx = Math.max(0, opsi.findIndex((o) => o.value === value))
  const pindah = (i: number) => {
    const n = (i + opsi.length) % opsi.length
    onChange(opsi[n].value)
    ref.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[n]?.focus()
  }
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className={`qa-tabpil ${kecil ? 'qa-tabpil--kecil' : ''} ${className}`}
      style={{ ['--n' as string]: opsi.length }}
    >
      <span
        aria-hidden
        className="qa-tabpil__pil"
        style={{ width: `calc((100% - 8px) / ${opsi.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {opsi.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          role="tab"
          aria-selected={i === idx}
          tabIndex={i === idx ? 0 : -1}
          className="qa-tabpil__tab"
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') pindah(i + 1)
            else if (e.key === 'ArrowLeft') pindah(i - 1)
            else if (e.key === 'Home') pindah(0)
            else if (e.key === 'End') pindah(opsi.length - 1)
            else return
            e.preventDefault()
          }}
        >
          {o.label}
          {o.tanda && <i className="qa-tabpil__titik" aria-hidden />}
          {o.labelSr && <span className="sr-only">{o.labelSr}</span>}
        </button>
      ))}
    </div>
  )
}
