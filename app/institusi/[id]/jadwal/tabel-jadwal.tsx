// ============================================================
// FILE: app/institusi/[id]/jadwal/tabel-jadwal.tsx
//
// Tabel jadwal mingguan: Jenjang | Kelas | Jam | Durasi | Senin…Sabtu.
// Tanpa hook → dipakai layar (dengan onSel/onSlot = bisa diedit) dan
// halaman cetak PDF (tanpa handler = baca saja).
// Aksesibilitas: th scope=col/row, sel bisa difokus keyboard; warna
// pengajar selalu disertai nama.
// ============================================================

import type { ReactNode } from 'react'
import { HARI, labelDurasi, rentangJam, warnaDari, type BarisTabel, type Pengajar, type SelTabel, type Slot } from '@/lib/jadwal/inti'

export function NamaPengajar({ p, kecil = false }: { p: Pengajar | undefined; kecil?: boolean }) {
  if (!p) return null
  const w = warnaDari(p.warna)
  return (
    <span className="qj-pengajar" style={kecil ? { fontSize: 11 } : undefined}>
      <i className="qj-titik" style={{ background: w.titik }} aria-hidden />
      {p.nama}
    </span>
  )
}

/** Penanda badal: pengajar asli dicoret + nama pengganti. */
export function TandaBadal({ pengganti }: { pengganti: Pengajar | undefined }) {
  return (
    <span className="qj-badal">
      <b>Badal</b> {pengganti?.nama ?? 'pengganti'}
    </span>
  )
}

function IsiSelTabel({
  s,
  pengajar,
  pengganti,
  bisaEdit,
}: {
  s: SelTabel
  pengajar?: Pengajar
  pengganti?: Pengajar
  bisaEdit: boolean
}): ReactNode {
  if (s.jenis === 'libur') return <span aria-label="Tidak ada kegiatan">—</span>
  if (s.jenis === 'kosong')
    return bisaEdit ? (
      <span className="qj-sel__plus">+ Isi</span>
    ) : (
      <span className="sr-only">Belum diisi</span>
    )
  return (
    <>
      {s.teks && <span>{s.teks}</span>}
      {pengajar && (s.badal ? <s className="qj-dicoret"><NamaPengajar p={pengajar} /></s> : <NamaPengajar p={pengajar} />)}
      {s.badal && <TandaBadal pengganti={pengganti} />}
    </>
  )
}

export default function TabelJadwal({
  baris,
  hariList,
  pengajar,
  caption,
  onSel,
  onSlot,
}: {
  baris: BarisTabel[]
  hariList: number[]
  pengajar: Map<number, Pengajar>
  caption: string
  onSel?: (s: SelTabel) => void
  onSlot?: (slot: Slot) => void
}) {
  const namaHari = (n: number) => HARI.find((h) => h.n === n)?.nama ?? String(n)
  return (
    <table className="qj-tabel">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className="qj-kiri qj-c-jenjang">
            Jenjang
          </th>
          <th scope="col" className="qj-kiri qj-c-kelas">
            Kelas
          </th>
          <th scope="col" className="qj-kiri qj-c-jam">
            Jam
          </th>
          <th scope="col" className="qj-kiri qj-c-durasi">
            Durasi
          </th>
          {hariList.map((h) => (
            <th key={h} scope="col">
              {namaHari(h)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {baris.length === 0 && (
          <tr>
            <td colSpan={4 + hariList.length} className="qj-isi-kiri" style={{ textAlign: 'center', padding: 24 }}>
              Belum ada baris jam. {onSlot ? 'Tambahkan lewat tombol “Tambah jam”.' : ''}
            </td>
          </tr>
        )}
        {baris.map((b) => {
          const jam = rentangJam(b.slot.mulai, b.slot.selesai)
          return (
            <tr key={`${b.slot.id}-${b.jenjang?.id ?? 'x'}`}>
              {b.jenjang ? (
                <>
                  <th scope="row" className="qj-kiri qj-c-jenjang">
                    {b.jenjang.nama}
                  </th>
                  <td className="qj-kiri qj-c-kelas qj-isi-kiri">{b.jenjang.kelas}</td>
                </>
              ) : (
                <th scope="row" colSpan={2} className="qj-kiri qj-c-semua qj-semua">
                  Semua jenjang
                </th>
              )}
              {b.pertama && (
                <>
                  <td rowSpan={b.jumlahBaris} className="qj-kiri qj-c-jam">
                    {onSlot ? (
                      <button
                        type="button"
                        className="qj-jam-btn"
                        onClick={() => onSlot(b.slot)}
                        aria-label={`Ubah jam ${jam}`}
                      >
                        {jam}
                      </button>
                    ) : (
                      <span className="qj-jam-btn" style={{ cursor: 'default' }}>
                        {jam}
                      </span>
                    )}
                  </td>
                  <td rowSpan={b.jumlahBaris} className="qj-kiri qj-c-durasi qj-isi-kiri" style={{ fontWeight: 400, color: 'var(--color-ink-500)' }}>
                    {labelDurasi(b.slot.mulai, b.slot.selesai)}
                  </td>
                </>
              )}
              {b.sel.map((s) => {
                const p = s.pengajarId ? pengajar.get(s.pengajarId) : undefined
                const pg = s.badal ? pengajar.get(s.badal.penggantiId) : undefined
                const w = p ? warnaDari(p.warna) : null
                const kelas = `qj-sel ${
                  s.jenis === 'bersama'
                    ? 'qj-sel--bersama'
                    : s.jenis === 'istirahat'
                      ? 'qj-sel--istirahat'
                      : s.jenis === 'libur'
                        ? 'qj-sel--libur'
                        : s.jenis === 'kosong'
                          ? 'qj-sel--kosong'
                          : s.jenis === 'mapel_umum'
                            ? 'qj-sel--mapel'
                            : ''
                }`
                const gaya = w ? { background: w.bg, boxShadow: `inset 4px 0 0 ${w.garis}` } : undefined
                const hariTeks =
                  s.colspan > 1 ? `${namaHari(s.hari)}–${namaHari(s.hari + s.colspan - 1)}` : namaHari(s.hari)
                const ket = `${hariTeks} ${jam}${b.jenjang && s.rowspan === 1 ? `, ${b.jenjang.nama}` : ''}: ${
                  s.teks || (s.jenis === 'libur' ? 'tidak ada kegiatan' : 'belum diisi')
                }${p ? `, pengajar ${p.nama}` : ''}${s.badal ? `, minggu ini dibadal ${pg?.nama ?? ''}` : ''}`
                const bisaEdit = !!onSel && s.jenis !== 'libur'
                return (
                  <td key={`${s.hari}-${s.jenjangId ?? 'x'}`} colSpan={s.colspan} rowSpan={s.rowspan} className="qj-hari">
                    {bisaEdit ? (
                      <button type="button" className={kelas} style={gaya} onClick={() => onSel!(s)} aria-label={`Ubah ${ket}`}>
                        <IsiSelTabel s={s} pengajar={p} pengganti={pg} bisaEdit />
                      </button>
                    ) : (
                      <div className={kelas} style={gaya} tabIndex={onSel || s.jenis !== 'libur' ? 0 : -1} aria-label={ket}>
                        <IsiSelTabel s={s} pengajar={p} pengganti={pg} bisaEdit={false} />
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Keterangan pengajar: warna + nama + mapel diampu. */
export function KeteranganPengajar({ daftar }: { daftar: Pengajar[] }) {
  if (!daftar.length) return <p className="text-sm text-ink-500">Belum ada pengajar di jadwal ini.</p>
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {daftar.map((p) => {
        const w = warnaDari(p.warna)
        return (
          <li
            key={p.id}
            className="flex items-start gap-2.5 rounded-xl px-3 py-2"
            style={{ background: w.bg, boxShadow: `inset 4px 0 0 ${w.garis}` }}
          >
            <i className="qj-titik mt-1.5" style={{ background: w.titik }} aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink-900">{p.nama}</span>
              {p.mapel && <span className="block text-xs text-ink-700">{p.mapel}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
