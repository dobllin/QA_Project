'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/saya/saya-client.tsx
//
// Jadwal saya + badal:
//  - badal MASUK  : saya menggantikan guru lain di tanggal tertentu
//  - badal KELUAR : sesi saya dibadalkan guru lain di tanggal tertentu
// "Sesi berikutnya" melewati sesi yang dibadalkan minggu ini dan ikut
// menghitung badal masuk minggu ini.
// ============================================================

import { useMemo } from 'react'
import Link from 'next/link'
import { Clock } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import { HARI, hariDariTanggal, keMenit, labelDurasi, labelTanggal, namaHari, rentangJam } from '@/lib/jadwal/inti'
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

export type BadalSaya = {
  id: number
  /** Kunci sesi sumber (sel-<id> / pt-<id>). */
  kunci: string
  tanggal: string
  hari: number
  mulai: string
  selesai: string
  judul: string
  konteks: string
  alasan: string
  asli: string
  pengganti: string
  /** Tanggalnya di minggu berjalan. */
  mingguIni: boolean
}

type Kartu = SesiSaya & { badalMasuk?: BadalSaya; dibadalkan?: BadalSaya }

const MINGGU = 7 * 1440

export default function SayaClient(p: {
  institusiId: number
  nama: string
  punyaPengajar: boolean
  ta: string
  taList: string[]
  sesi: SesiSaya[]
  infoMinggu: string | null
  badalMasuk: BadalSaya[]
  badalKeluar: BadalSaya[]
}) {
  const { ubah } = useUbahUrl()
  const sekarang = useSekarang()

  // Sesi tetap + badal masuk minggu ini; tandai yang dibadalkan minggu ini.
  const urut = useMemo(() => {
    const keluar = new Map(p.badalKeluar.filter((b) => b.mingguIni).map((b) => [b.kunci, b]))
    const kartu: Kartu[] = p.sesi.map((s) => ({ ...s, dibadalkan: keluar.get(s.kunci) }))
    for (const b of p.badalMasuk.filter((x) => x.mingguIni)) {
      kartu.push({
        kunci: `badal-${b.id}`,
        hari: b.hari,
        mulai: b.mulai,
        selesai: b.selesai,
        judul: b.judul,
        konteks: b.konteks,
        mapelUmum: false,
        badalMasuk: b,
      })
    }
    return kartu.sort((a, b) => a.hari - b.hari || keMenit(a.mulai) - keMenit(b.mulai))
  }, [p.sesi, p.badalMasuk, p.badalKeluar])

  // Menit sejak Senin 00.00 minggu ini.
  const kini = sekarang ? (hariDariTanggal(sekarang) - 1) * 1440 + sekarang.getHours() * 60 + sekarang.getMinutes() : null
  const { berikut, berlangsung } = useMemo(() => {
    if (kini === null || !urut.length) return { berikut: null, berlangsung: null }
    let best: Kartu | null = null
    let jarak = Infinity
    let jalan: Kartu | null = null
    for (const s of urut) {
      const a = (s.hari - 1) * 1440 + keMenit(s.mulai)
      const b = (s.hari - 1) * 1440 + keMenit(s.selesai)
      // Dibadalkan & kejadian minggu ini belum selesai → lewati.
      if (s.dibadalkan && b > kini) continue
      // Badal masuk hanya berlaku minggu ini.
      if (s.badalMasuk && b <= kini) continue
      if (kini >= a && kini < b) jalan = s
      if (s.badalMasuk && a <= kini) continue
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
  const adaBadal = p.badalMasuk.length > 0 || p.badalKeluar.length > 0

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
      ) : !urut.length && !adaBadal ? (
        <KotakPesan jenis="info">Belum ada sesi yang diampu di tahun ajaran ini.</KotakPesan>
      ) : (
        <>
          {(berlangsung || berikut) && (
            <div className="grid gap-3 sm:grid-cols-2 mb-6">
              {berlangsung && <Sorot s={berlangsung} label="Sedang berlangsung" utama />}
              {berikut && berikut !== berlangsung && <Sorot s={berikut} label="Sesi berikutnya" utama={!berlangsung} />}
            </div>
          )}

          {adaBadal && (
            <section className="qa-card p-5 mb-6" aria-labelledby="judul-badal">
              <h2 id="judul-badal" className="font-display text-lg text-ink-900 mb-3">
                Badal minggu ini & 30 hari ke depan
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                <DaftarBadal judul="Kamu menggantikan" list={p.badalMasuk} keterangan={(b) => `menggantikan ${b.asli}`} />
                <DaftarBadal judul="Sesimu dibadalkan" list={p.badalKeluar} keterangan={(b) => `oleh ${b.pengganti}`} />
              </div>
            </section>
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
                        <div className={`font-medium text-ink-900 mt-0.5 ${s.dibadalkan ? 'qj-dicoret' : ''}`}>{s.judul}</div>
                        <div className="text-xs text-ink-500 mt-0.5">{s.konteks}</div>
                        {s.mapelUmum && <div className="text-[11px] text-copper-600 mt-1">Giliran minggu ini</div>}
                        {s.badalMasuk && (
                          <div className="qj-badal mt-1.5">
                            <b>Badal</b> {labelTanggal(s.badalMasuk.tanggal)} · gantikan {s.badalMasuk.asli}
                          </div>
                        )}
                        {s.dibadalkan && (
                          <div className="qj-badal mt-1.5">
                            <b>Dibadalkan</b> {labelTanggal(s.dibadalkan.tanggal)} · oleh {s.dibadalkan.pengganti}
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-xs text-ink-500 mt-6">
            Mapel umum yang tampil hanya giliran minggu ini; badal hanya berlaku di tanggalnya.{' '}
            <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/mapel`}>
              Lihat semua giliran
            </Link>{' '}
            ·{' '}
            <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/badal`}>
              Riwayat badal
            </Link>
          </p>
        </>
      )}
    </div>
  )
}

function DaftarBadal({ judul, list, keterangan }: { judul: string; list: BadalSaya[]; keterangan: (b: BadalSaya) => string }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-ink-900 mb-2">{judul}</h3>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((b) => (
            <li key={b.id} className="rounded-xl border border-line px-3 py-2 text-sm">
              <div className="text-xs text-ink-500">
                {labelTanggal(b.tanggal)} · {rentangJam(b.mulai, b.selesai)}
              </div>
              <div className="text-ink-900">{b.judul}</div>
              <div className="text-xs text-ink-500">
                {b.konteks} · {keterangan(b)}
                {b.alasan ? ` · ${b.alasan}` : ''}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-500">Tidak ada.</p>
      )}
    </div>
  )
}

function Sorot({ s, label, utama }: { s: Kartu; label: string; utama: boolean }) {
  return (
    <div
      className={`rounded-2xl p-5 qa-rise ${utama ? 'text-cream-50' : 'qa-card'}`}
      style={utama ? { background: 'var(--qa-active-bg)', boxShadow: 'var(--qa-card-hover-shadow)' } : undefined}
    >
      <div className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${utama ? 'text-[#d9b866]' : 'text-copper-600'}`}>
        <Clock size={14} aria-hidden /> {label}
        {s.badalMasuk && <span className="normal-case font-normal">· badal</span>}
      </div>
      <div className="font-display text-2xl mt-2 leading-tight">{s.judul}</div>
      <div className={`text-sm mt-1 ${utama ? 'text-cream-100' : 'text-ink-500'}`}>
        {s.badalMasuk ? labelTanggal(s.badalMasuk.tanggal) : namaHari(s.hari)}, {rentangJam(s.mulai, s.selesai)} · {s.konteks}
        {s.badalMasuk ? ` · gantikan ${s.badalMasuk.asli}` : ''}
      </div>
    </div>
  )
}
