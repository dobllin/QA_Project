'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/badal/badal-client.tsx
// ============================================================

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import { labelTanggal, rentangJam, type Pengajar } from '@/lib/jadwal/inti'
import { NamaPengajar } from '../tabel-jadwal'
import { KotakPesan, btnKedua, inputCls, useUbahUrl } from '../pemilih'
import { hapusBadal } from '../actions'

type Item = {
  id: number
  tanggal: string
  mulai: string
  selesai: string
  judul: string
  konteks: string
  alasan: string
  asliId: number | null
  penggantiId: number
}

const geserBulan = (bulan: string, n: number) => {
  const [y, m] = bulan.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const labelBulan = (bulan: string) => {
  const [y, m] = bulan.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' })
}

export default function BadalClient(p: {
  institusiId: number
  bolehEdit: boolean
  bulan: string
  hariIni: string
  g: number | null
  pengajar: Pengajar[]
  daftar: Item[]
}) {
  const { ubah } = useUbahUrl()
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const peta = useMemo(() => new Map(p.pengajar.map((x) => [x.id, x])), [p.pengajar])

  const perTanggal = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const b of p.daftar) m.set(b.tanggal, [...(m.get(b.tanggal) ?? []), b])
    return [...m.entries()]
  }, [p.daftar])
  const rekap = useMemo(() => {
    const absen = new Map<number, number>()
    const ganti = new Map<number, number>()
    for (const b of p.daftar) {
      if (b.asliId) absen.set(b.asliId, (absen.get(b.asliId) ?? 0) + 1)
      ganti.set(b.penggantiId, (ganti.get(b.penggantiId) ?? 0) + 1)
    }
    const urut = (m: Map<number, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])
    return { absen: urut(absen), ganti: urut(ganti) }
  }, [p.daftar])

  const batalkan = (b: Item) => {
    if (!confirm(`Batalkan badal ${labelTanggal(b.tanggal)} (${b.judul})?`)) return
    start(async () => {
      setError('')
      const r = await hapusBadal(p.institusiId, b.id)
      if (!r.ok) setError(r.error)
    })
  }

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/jadwal`, label: 'Kembali ke jadwal' }}
        eyebrow="Jadwal"
        title="Riwayat badal"
        subtitle="Guru pengganti sementara per tanggal. Catat badal dari sel di halaman Jadwal madrasah → Catat badal."
      />

      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`${btnKedua} !px-3`}
            onClick={() => ubah({ bulan: geserBulan(p.bulan, -1) })}
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <span className="min-w-36 text-center font-medium text-ink-900" aria-live="polite">
            {labelBulan(p.bulan)}
          </span>
          <button
            type="button"
            className={`${btnKedua} !px-3`}
            onClick={() => ubah({ bulan: geserBulan(p.bulan, 1) })}
            aria-label="Bulan berikutnya"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <label className="text-xs text-ink-500 w-full sm:w-64">
          Guru
          <select
            className={`${inputCls} mt-1`}
            value={p.g ?? ''}
            onChange={(e) => ubah({ g: e.target.value || null })}
          >
            <option value="">Semua guru</option>
            {p.pengajar.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nama}
              </option>
            ))}
          </select>
        </label>
        {pending && <span className="text-xs text-ink-500 self-center">Menyimpan…</span>}
      </div>

      {error && (
        <div className="mb-4">
          <KotakPesan jenis="error">{error}</KotakPesan>
        </div>
      )}

      {p.daftar.length === 0 ? (
        <KotakPesan jenis="info">
          Belum ada badal di {labelBulan(p.bulan)}.{' '}
          <Link className="underline" href={`/institusi/${p.institusiId}/jadwal`}>
            Buka jadwal
          </Link>{' '}
          lalu klik sel yang ada pengajarnya → <b>Catat badal</b>.
        </KotakPesan>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-5">
            {perTanggal.map(([tgl, list]) => (
              <section key={tgl} aria-labelledby={`tgl-${tgl}`}>
                <h2 id={`tgl-${tgl}`} className="font-display text-lg text-ink-900 mb-2">
                  {labelTanggal(tgl)}
                  {tgl === p.hariIni && <span className="text-sm font-sans text-ink-500"> · hari ini</span>}
                </h2>
                <ul className="space-y-2">
                  {list.map((b) => (
                    <li key={b.id} className="qa-card p-4 flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-ink-500">
                          {rentangJam(b.mulai, b.selesai)} · {b.konteks}
                        </div>
                        <div className="font-medium text-ink-900 mt-0.5">{b.judul}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <s className="qj-dicoret">
                            <NamaPengajar p={b.asliId ? peta.get(b.asliId) : undefined} />
                          </s>
                          <span aria-hidden>→</span>
                          <span className="qj-badal">
                            <b>Badal</b> {peta.get(b.penggantiId)?.nama ?? '—'}
                          </span>
                        </div>
                        {b.alasan && <div className="text-xs text-ink-500 mt-1">Alasan: {b.alasan}</div>}
                      </div>
                      {p.bolehEdit && (
                        <button type="button" className={btnKedua} disabled={pending} onClick={() => batalkan(b)}>
                          Batalkan
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <aside className="space-y-4" aria-label="Rekap bulan ini">
            <Rekap judul="Paling sering berhalangan" list={rekap.absen} peta={peta} />
            <Rekap judul="Paling sering menggantikan" list={rekap.ganti} peta={peta} />
          </aside>
        </div>
      )}
    </div>
  )
}

function Rekap({ judul, list, peta }: { judul: string; list: [number, number][]; peta: Map<number, Pengajar> }) {
  return (
    <div className="qa-card p-4">
      <h3 className="text-sm font-medium text-ink-900 mb-2">{judul}</h3>
      <ol className="space-y-1.5">
        {list.slice(0, 8).map(([id, n]) => (
          <li key={id} className="flex items-center justify-between gap-2 text-sm">
            <NamaPengajar p={peta.get(id)} />
            <b className="text-ink-900">{n}×</b>
          </li>
        ))}
      </ol>
    </div>
  )
}
