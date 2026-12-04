'use client'

// ============================================================
// FILE: app/components/shell/page-header.tsx
//
// Header halaman bersama: eyebrow emas + judul serif + subjudul,
// logo (BrandLogo lg) di kanan, garis pemisah krem-emas di bawah.
// Logo mengikuti institusi (RA punya logo sendiri) lewat useIstilah().
// ============================================================

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { useIstilah } from '../istilah-context'
import BrandLogo from './brand-logo'

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  back,
  children,
  divider = true,
  logo = true,
}: {
  eyebrow?: React.ReactNode
  title: React.ReactNode
  subtitle?: React.ReactNode
  /** Tombol aksi di kanan (mis. "Tambah santri"). */
  actions?: React.ReactNode
  /** Link kembali di atas eyebrow. */
  back?: { href: string; label: string }
  /** Isi tambahan di bawah subjudul (mis. detail santri). */
  children?: React.ReactNode
  divider?: boolean
  /** false = tanpa logo (mis. bagian kedua di halaman yang sama). */
  logo?: boolean
}) {
  const istilah = useIstilah()
  return (
    <header className="mb-8">
      {back && (
        <Link
          href={back.href}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-forest-800 transition"
        >
          <ArrowLeft size={15} aria-hidden /> {back.label}
        </Link>
      )}
      <div className="flex items-start gap-4 sm:gap-6">
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="qa-eyebrow mb-2">{eyebrow}</div>}
          <h1 className="qa-page-title">{title}</h1>
          {subtitle && <p className="qa-page-sub mt-3">{subtitle}</p>}
          {children}
        </div>
        {logo && (
          <BrandLogo size="lg" src={istilah.logo} alt={istilah.logoAlt} />
        )}
      </div>
      {actions && <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>}
      {divider && <div className="qa-page-rule mt-6" />}
    </header>
  )
}
