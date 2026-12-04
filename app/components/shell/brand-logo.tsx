// ============================================================
// FILE: app/components/shell/brand-logo.tsx
//
// Satu-satunya cara menampilkan logo di aplikasi. Membungkus file
// logo ASLI (tanpa diubah) dengan lingkaran kaca putih + ring conic
// emas–hijau yang berputar pelan. Gaya & animasi ada di qais-shell.css
// (.qa-logo*), termasuk mode reduced-motion.
//
// Ukuran: sm 36px (header mobile), md 48px (sidebar), lg 64px (header
// halaman / login). Lebar & tinggi eksplisit + priority supaya tidak
// ada layout shift dan logo tidak muncul terlambat.
// ============================================================

import Image from 'next/image'

const UKURAN = { sm: 36, md: 48, lg: 64 } as const

export default function BrandLogo({
  size = 'md',
  src = '/logo-qa.jpg',
  alt = 'Logo QAIS',
  className = '',
}: {
  size?: keyof typeof UKURAN
  src?: string
  alt?: string
  className?: string
}) {
  const px = UKURAN[size]
  // Gambar di-render 2x ukuran tampil supaya tajam di layar retina.
  const img = Math.round(px * 0.8)
  return (
    <span className={`qa-logo ${className}`} style={{ width: px, height: px }}>
      <span className="qa-logo__ring" aria-hidden />
      <span className="qa-logo__face">
        <Image
          src={src}
          alt={alt}
          width={img * 2}
          height={img * 2}
          priority
          unoptimized
          className="qa-logo__img"
          style={{ width: img, height: img }}
        />
      </span>
    </span>
  )
}
