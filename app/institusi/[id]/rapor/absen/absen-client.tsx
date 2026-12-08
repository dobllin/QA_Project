'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/absen/absen-client.tsx
// ============================================================

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useIstilah } from '@/app/components/istilah-context'
import PageHeader from '@/app/components/shell/page-header'
import { JENIS_DOKUMEN } from '@/lib/rapor/template'
import { semuaHadirMapel, setAbsenMapel, type StatusAbsen } from './actions'

type Props = {
  institusiId: number
  jenis: 'formal' | 'mahad'
  mapelList: { key: string; label: string; grup: string }[]
  mapel: string | null
  kelasList: string[]
  kelas: string | null
  tanggal: string
  santriList: { id: string; nama: string; kelas: string; status: string | null }[]
}

const selectCls =
  'w-full px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'

const OPSI: { value: StatusAbsen; label: string; aktif: string }[] = [
  { value: 'hadir', label: 'H', aktif: 'bg-success-500 text-white border-success-500' },
  { value: 'sakit', label: 'S', aktif: 'bg-forest-700 text-cream-50 border-forest-700' },
  { value: 'izin', label: 'I', aktif: 'bg-copper-600 text-cream-50 border-copper-600' },
  { value: 'alpha', label: 'A', aktif: 'bg-error-500 text-white border-error-500' },
]
const NAMA: Record<string, string> = { hadir: 'Hadir', sakit: 'Sakit', izin: 'Izin', alpha: 'Alpha' }

export default function AbsenClient(p: Props) {
  const istilah = useIstilah()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [cari, setCari] = useState('')

  // Status lokal (optimistis); disinkronkan ulang bila data server berubah.
  const awal = useMemo(() => Object.fromEntries(p.santriList.map((s) => [s.id, s.status])), [p.santriList])
  const [status, setStatus] = useState<Record<string, string | null>>(awal)
  const [awalSebelum, setAwalSebelum] = useState(awal)
  if (awalSebelum !== awal) {
    setAwalSebelum(awal)
    setStatus(awal)
  }

  const ganti = (key: string, value: string) => {
    const cur: Record<string, string> = {
      jenis: p.jenis,
      mapel: p.mapel ?? '',
      kelas: p.kelas ?? '',
      tanggal: p.tanggal,
      [key]: value,
    }
    if (key === 'jenis') cur.mapel = ''
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(cur)) if (v && v !== '__semua') q.set(k, v)
    router.push(`/institusi/${p.institusiId}/rapor/absen?${q.toString()}`)
  }

  const target = { jenis: p.jenis, barisKey: p.mapel ?? '', tanggal: p.tanggal }

  const pilih = (santriId: string, nilai: StatusAbsen) => {
    const lama = status[santriId] ?? null
    const baru = lama === nilai ? null : nilai // klik lagi = hapus
    setStatus((s) => ({ ...s, [santriId]: baru }))
    start(async () => {
      const r = await setAbsenMapel(p.institusiId, { ...target, santriId, status: baru })
      if (!r.ok) {
        setStatus((s) => ({ ...s, [santriId]: lama }))
        setPesan({ ok: false, teks: r.error })
      }
    })
  }

  const daftar = p.santriList.filter((s) => s.nama.toLowerCase().includes(cari.trim().toLowerCase()))

  const semuaHadir = () =>
    start(async () => {
      setPesan(null)
      const ids = daftar.filter((s) => !status[s.id]).map((s) => s.id)
      if (!ids.length) return
      const r = await semuaHadirMapel(p.institusiId, { ...target, santriIds: ids })
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({ ok: true, teks: `${ids.length} ${istilah.murid} ditandai hadir.` })
      router.refresh()
    })

  const ringkas = { hadir: 0, sakit: 0, izin: 0, alpha: 0, belum: 0 }
  for (const s of p.santriList) {
    const v = status[s.id]
    if (v && v in ringkas) ringkas[v as keyof typeof ringkas]++
    else ringkas.belum++
  }

  const grupMapel = Array.from(new Set(p.mapelList.map((m) => m.grup)))

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/rapor`, label: 'Kembali ke rapor' }}
        eyebrow="Rapor"
        title="Absen mata pelajaran"
        subtitle={
          <>
            Mapel diambil dari baris rapor. Rekap hadir/sakit/izin/alpha per mapel otomatis masuk ke rapor dan tetap bisa
            diubah di sana. Kehadiran harian/halaqoh tidak berubah.
          </>
        }
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <label className="text-xs text-ink-500">
          Jenis rapor
          <select className={selectCls} value={p.jenis} onChange={(e) => ganti('jenis', e.target.value)}>
            {JENIS_DOKUMEN.filter((j) => j.value !== 'perkembangan').map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Mata pelajaran
          <select className={selectCls} value={p.mapel ?? ''} onChange={(e) => ganti('mapel', e.target.value)}>
            {grupMapel.map((g) => (
              <optgroup key={g} label={g}>
                {p.mapelList
                  .filter((m) => m.grup === g)
                  .map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Kelas
          <select className={selectCls} value={p.kelas ?? '__semua'} onChange={(e) => ganti('kelas', e.target.value)}>
            <option value="__semua">Semua kelas</option>
            {p.kelasList.map((k) => (
              <option key={k} value={k}>
                {k || '(tanpa kelas)'}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Tanggal
          <input
            type="date"
            className={selectCls}
            value={p.tanggal}
            onChange={(e) => e.target.value && ganti('tanggal', e.target.value)}
          />
        </label>
      </div>

      {!p.mapel ? (
        <div className="bg-cream-50 border border-line rounded-xl p-6 text-sm text-ink-700">
          Belum ada mata pelajaran.{' '}
          <Link href={`/institusi/${p.institusiId}/rapor/pengaturan`} className="text-forest-700 underline">
            Atur baris rapor di Pengaturan rapor
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4 text-xs">
            {(['hadir', 'sakit', 'izin', 'alpha'] as const).map((k) => (
              <span key={k} className="px-2.5 py-1 rounded-full bg-cream-50 border border-line text-ink-700">
                {NAMA[k]}: <b>{ringkas[k]}</b>
              </span>
            ))}
            <span className="px-2.5 py-1 rounded-full bg-cream-50 border border-line text-ink-400">
              Belum: <b>{ringkas.belum}</b>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            <input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder={`Cari ${istilah.murid}...`}
              className="flex-1 min-w-[180px] px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700"
            />
            <button className={btnUtama} disabled={pending || !daftar.some((s) => !status[s.id])} onClick={semuaHadir}>
              Tandai sisanya hadir
            </button>
          </div>

          {pesan && (
            <div
              role="status"
              className={`mb-4 rounded-lg px-4 py-3 text-sm ${
                pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'
              }`}
            >
              {pesan.teks}
            </div>
          )}

          <div className="bg-cream-50 border border-line rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-500 border-b border-line">
                  <th className="px-4 py-3 font-medium">{istilah.Murid}</th>
                  <th className="px-4 py-3 font-medium">Kelas</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {daftar.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-ink-500">
                      Tidak ada {istilah.murid} {p.kelas !== null ? 'di kelas ini' : 'yang bisa Anda akses'}.
                    </td>
                  </tr>
                )}
                {daftar.map((s) => (
                  <tr key={s.id} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-3 text-ink-900">{s.nama}</td>
                    <td className="px-4 py-3 text-ink-500">{s.kelas || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {OPSI.map((o) => {
                          const aktif = status[s.id] === o.value
                          return (
                            <button
                              key={o.value}
                              type="button"
                              title={aktif ? `${NAMA[o.value]} (klik lagi untuk hapus)` : NAMA[o.value]}
                              aria-pressed={aktif}
                              aria-label={`${s.nama}: ${NAMA[o.value]}`}
                              onClick={() => pilih(s.id, o.value)}
                              className={`w-9 h-9 rounded-lg border text-sm font-medium transition ${
                                aktif ? o.aktif : 'bg-white border-line text-ink-500 hover:bg-cream-200/60'
                              }`}
                            >
                              {o.label}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-ink-400 mt-2">
            Tersimpan otomatis tiap klik.
          </p>
        </>
      )}
    </div>
  )
}
