'use client'

// ============================================================
// FILE: app/components/shell/rapor-cepat.tsx
//
// Kartu "Rapor santri" di halaman home, supaya rapor tidak perlu
// dicari. Hanya navigasi: hak akses tetap dijaga halaman rapor.
//  - RaporCepatSuper     : super admin pilih institusi dari dropdown.
//  - RaporCepatInstitusi : admin/guru pilih jenis rapor & penilaian.
// ============================================================

import { useState } from 'react'
import Link from 'next/link'
import { BookOpenCheck, Settings, ArrowUpRight } from 'lucide-react'
import { JENIS_DOKUMEN, JENIS_PENILAIAN } from '@/lib/rapor/template'

const selectCls =
  'w-full min-h-[44px] px-3 bg-white border border-qa-border rounded-xl text-sm text-qa-text focus:outline-none focus:border-qa-green-line'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 text-sm font-medium text-white rounded-xl transition hover:brightness-110'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 text-sm font-medium text-forest-800 border border-qa-border rounded-xl hover:bg-cream-200/60 transition'

function Kerangka({ children, deskripsi }: { children: React.ReactNode; deskripsi: React.ReactNode }) {
  return (
    <section className="qa-card qa-rise p-5 mb-8" style={{ '--i': 0 } as React.CSSProperties} aria-labelledby="judul-rapor-cepat">
      <div className="flex items-start gap-3 mb-4">
        <span className="qa-stat__icon" style={{ width: 38, height: 38, borderRadius: 11 }}>
          <BookOpenCheck size={18} strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <div className="qa-eyebrow">Akses cepat</div>
          <h2 id="judul-rapor-cepat" className="font-display text-xl text-forest-800 leading-tight">
            Rapor santri
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">{deskripsi}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

export function RaporCepatSuper({ institusi }: { institusi: { id: number; nama: string; jenis: string }[] }) {
  const [id, setId] = useState<string>(institusi[0] ? String(institusi[0].id) : '')
  // Jangan pernah disembunyikan: kalau daftar kosong, beri tahu alasannya.
  if (!institusi.length) {
    return (
      <Kerangka deskripsi="Belum ada institusi yang bisa dipilih.">
        <p className="text-sm text-ink-700">
          Daftar institusi kosong. Pastikan institusi sudah terdaftar di menu Institusi.
        </p>
      </Kerangka>
    )
  }
  return (
    <Kerangka deskripsi="Pilih institusi, lalu buka daftar rapor atau atur periode & mapping-nya.">
      <div className="grid sm:grid-cols-[1fr_auto_auto] gap-2 items-end">
        <label className="text-xs text-ink-500">
          Institusi
          <select className={selectCls} value={id} onChange={(e) => setId(e.target.value)}>
            {institusi.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nama}
              </option>
            ))}
          </select>
        </label>
        <Link href={`/institusi/${id}/rapor`} className={btnUtama} style={{ background: 'var(--qa-active-bg)' }}>
          Buka rapor <ArrowUpRight size={16} aria-hidden />
        </Link>
        <Link href={`/institusi/${id}/rapor/pengaturan`} className={btnGaris}>
          <Settings size={16} aria-hidden /> Pengaturan rapor
        </Link>
      </div>
    </Kerangka>
  )
}

export function RaporCepatInstitusi({
  institusiId,
  isAdmin,
  adaPeriode,
}: {
  institusiId: number
  isAdmin: boolean
  /** null = tidak diketahui (mis. tabel rapor belum dibuat). */
  adaPeriode: boolean | null
}) {
  const [jenis, setJenis] = useState<string>(JENIS_DOKUMEN[0].value)
  const [penilaian, setPenilaian] = useState<string>(JENIS_PENILAIAN[0].value)
  const base = `/institusi/${institusiId}/rapor`

  if (adaPeriode === false) {
    return (
      <Kerangka deskripsi="Periode semester belum dibuat, jadi rapor belum bisa diisi.">
        {isAdmin ? (
          <Link href={`${base}/pengaturan`} className={btnUtama} style={{ background: 'var(--qa-active-bg)' }}>
            <Settings size={16} aria-hidden /> Buat periode semester
          </Link>
        ) : (
          <p className="text-sm text-ink-700">Minta admin institusi membuat periode semester terlebih dahulu.</p>
        )}
      </Kerangka>
    )
  }

  return (
    <Kerangka deskripsi="Pilih jenis rapor dan penilaian, lalu buka daftar santri.">
      <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
        <label className="text-xs text-ink-500">
          Jenis rapor
          <select className={selectCls} value={jenis} onChange={(e) => setJenis(e.target.value)}>
            {JENIS_DOKUMEN.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Penilaian
          <select className={selectCls} value={penilaian} onChange={(e) => setPenilaian(e.target.value)}>
            {JENIS_PENILAIAN.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <Link
          href={`${base}?jenis=${jenis}&penilaian=${penilaian}`}
          className={btnUtama}
          style={{ background: 'var(--qa-active-bg)' }}
        >
          Buka <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
      {isAdmin && (
        <Link href={`${base}/pengaturan`} className="inline-flex items-center gap-1.5 mt-3 text-sm text-forest-700 hover:underline">
          <Settings size={15} aria-hidden /> Pengaturan rapor
        </Link>
      )}
    </Kerangka>
  )
}
