// ============================================================
// FILE: app/super/perangkat/page.tsx
//
// Halaman "Perangkat Ajar AI" untuk super admin.
// Server component tipis: cuma judul + render shell interaktif.
// Akses sudah dijaga oleh app/super/layout.tsx (cek is_super_admin),
// jadi tidak perlu verifikasi ulang di sini.
// ============================================================

import PerangkatClient from './perangkat-client'
import PageHeader from '@/app/components/shell/page-header'

// Modul ajar panjang + retry bisa > 60 detik. 300 = batas maksimal Vercel Hobby.
export const maxDuration = 300
export default function PerangkatPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Perangkat Ajar AI"
        title="Rakit perangkat ajar"
        subtitle={<>Susun modul ajar, bahan ajar, asesmen, media interaktif, dan infografis
          dengan bantuan AI. Hasilnya bisa langsung diunduh.</>}
      />

      <PerangkatClient />
    </div>
  )
}