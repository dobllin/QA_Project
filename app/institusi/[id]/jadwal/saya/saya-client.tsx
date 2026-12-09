'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/saya/saya-client.tsx
// ============================================================

import { useMemo } from 'react'
import Link from 'next/link'
import { Clock } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import { HARI, hariDariTanggal, keMenit, labelDurasi, namaHari, rentangJam } from '@/lib/jadwal/inti'
import { KotakPesan, inputCls, useSekarang, useUbahUrl } from '../pemilih'

export type SesiSaya = {
  kunci: string
  hari: number
  mulai: string
  selesai: string
  judul: string
  konteks: string
  mapelUmum: boolean
}

const MINGGU = 7 * 1440

export default function SayaClient(p: {
  institusiId: number
  nama: string
  punyaPengajar: boolean
  ta: string
  taList: string[]
  sesi: SesiSaya[]
  infoMinggu: string | null
}) {
  const { ubah } = useUbahUrl()
  const sekarang = useSekarang()
  const urut = useMemo(
    () => [...p.sesi].sort((a, b) => a.hari - b.hari || keMenit(a.mulai) - keMenit(b.mulai)),
    [p.sesi]
  )
  // Menit sejak Senin 00.00 minggu ini.
  const kini = sekarang ? (hariDariTanggal(sekarang) - 1) * 1440 + sekarang.getHours() * 60 + sekarang.getMinutes() : null
  const { berikut, berlangsung } = useMemo(() => {
    if (kini === null || !urut.length) return { berikut: null, berlangsung: null }
    let best: SesiSaya | null = null
    let jarak = Infinity
    let jalan: SesiSaya | null = null
    for (const s of urut) {
      const a = (s.hari - 1) * 1440 + keMenit(s.mulai)
      const b = (s.hari - 1) * 1440 + keMenit(s.selesai)
      if (kini >= a && kini < b) jalan = s
      // jarak ke mulai berikutnya (melingkar ke minggu depan)
      const d = (a - kini + MINGGU) % MINGGU
      if (d > 0 && d < jarak) {
        jarak = d
        best = s
      }
    }
    return { berikut: best, berlangsung: jalan }
  }, [urut, kini])
  const hariIni = sekarang ? hariDariTanggal(sekarang) : null
  const hariAda = HARI.filter((h) => urut.some((s) => s.hari === h.n))

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/jadwal`, label: 'Kembali ke jadwal' }}
        eyebrow="Jadwal"
        title="Jadwal saya"
        subtitle={`Sesi yang diampu ${p.nama || 'Anda'} · ${p.ta}${p.infoMinggu ? ` · ${p.infoMinggu}` : ''}`}
      />
      <label className="block text-xs text-ink-500 w-44 mb-5">
        Tahun ajaran
        <select className={`${inputCls} mt-1`} value={p.ta} onChange={(e) => ubah({ ta: e.target.value })}>
          {p.taList.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>

      {!p.punyaPengajar ? (
        <KotakPesan jenis="info">
          Akun Anda belum terdaftar sebagai pengajar jadwal (khusus akun ustadz/ustadzah). Hubungi admin bila ini keliru.
        </KotakPesan>
      ) : !urut.length ? (
        <KotakPesan jenis="info">Belum ada sesi yang diampu di tahun ajaran ini.</KotakPesan>
      ) : (
        <>
          {(berlangsung || berikut) && (
            <div className="grid gap-3 sm:grid-cols-2 mb-6">
              {berlangsung && <Sorot s={berlangsung} label="Sedang berlangsung" utama />}
              {berikut && berikut !== berlangsung && <Sorot s={berikut} label="Sesi berikutnya" utama={!berlangsung} />}
            </div>
          )}
          <div className="space-y-5">
            {hariAda.map((h) => (
              <section key={h.n} aria-labelledby={`hari-${h.n}`}>
                <h2 id={`hari-${h.n}`} className="font-display text-lg text-ink-900 mb-2">
                  {h.nama}
                  {h.n === hariIni && <span className="text-sm font-sans text-ink-500"> · hari ini</span>}
                </h2>
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {urut
                    .filter((s) => s.hari === h.n)
                    .map((s) => (
                      <li
                        key={s.kunci}
                        className={`qa-card p-4 ${s === berikut || s === berlangsung ? 'qj-kartu--sekarang' : ''}`}
                      >
                        <div className="text-xs text-ink-500">
                          {rentangJam(s.mulai, s.selesai)} · {labelDurasi(s.mulai, s.selesai)}
                        </div>
                        <div className="font-medium text-ink-900 mt-0.5">{s.judul}</div>
                        <div className="text-xs text-ink-500 mt-0.5">{s.konteks}</div>
                        {s.mapelUmum && <div className="text-[11px] text-copper-600 mt-1">Giliran minggu ini</div>}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-xs text-ink-500 mt-6">
            Mapel umum yang tampil hanya giliran minggu ini.{' '}
            <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/mapel`}>
              Lihat semua giliran
            </Link>
          </p>
        </>
      )}
    </div>
  )
}

function Sorot({ s, label, utama }: { s: SesiSaya; label: string; utama: boolean }) {
  return (
    <div
      className={`rounded-2xl p-5 qa-rise ${utama ? 'text-cream-50' : 'qa-card'}`}
      style={utama ? { background: 'var(--qa-active-bg)', boxShadow: 'var(--qa-card-hover-shadow)' } : undefined}
    >
      <div className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${utama ? 'text-[#d9b866]' : 'text-copper-600'}`}>
        <Clock size={14} aria-hidden /> {label}
      </div>
      <div className="font-display text-2xl mt-2 leading-tight">{s.judul}</div>
      <div className={`text-sm mt-1 ${utama ? 'text-cream-100' : 'text-ink-500'}`}>
        {namaHari(s.hari)}, {rentangJam(s.mulai, s.selesai)} · {s.konteks}
      </div>
    </div>
  )
}
