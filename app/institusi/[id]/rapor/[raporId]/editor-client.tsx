'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/[raporId]/editor-client.tsx
//
// Editor rapor. Perubahan ditampung lokal lalu dikirim saat
// "Simpan draf". Sel nilai:
//   - kosong + placeholder abu-abu = memakai nilai otomatis
//   - berisi angka (bingkai tembaga) = override manual guru,
//     nilai asli dari data tetap ditampilkan di bawahnya
//   - tombol ↺ = hapus override, kembali ke otomatis
// Nilai otomatis = proyeksi dari data guru sampai hari ini (disinkron
// tiap rapor draf dibuka, lihat page.tsx).
// ============================================================

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { NilaiRow, RaporLengkap } from '@/lib/rapor/server'
import {
  JENIS_DOKUMEN,
  KETERANGAN_HURUF,
  PILIHAN_PERKEMBANGAN,
  judulDokumen,
  type BarisRapor,
  type RaporConfig,
} from '@/lib/rapor/template'
import { KOLOM_ABSEN, cariPredikat, formatNilai, nilaiEfektif, teksCapaian } from '@/lib/rapor/hitung'
import { konteksBaris, teksTemplate } from '@/lib/rapor/deskripsi'
import DokumenRapor, { GAYA_RAPOR } from '../dokumen-rapor'
import PageHeader from '@/app/components/shell/page-header'
import { fontArab } from '../font-arab'
import {
  bukaKembaliRapor,
  finalisasiRapor,
  kembalikanOtomatis,
  simpanDataRapor,
  simpanIdentitasSantri,
  simpanSel,
  tarikNilai,
  type DataRapor,
  type PerubahanSel,
} from '../actions'

type Props = {
  institusiId: number
  isAdmin: boolean
  item: RaporLengkap
  config: RaporConfig
  periodeLabel: string
  peringkat: { peringkat: number; dari: number } | null
  kategoriNama: Record<string, string>
  /** Rentang data rapor + tanggal hari ini, untuk label proyeksi. */
  proyeksi: { mulai: string; selesai: string; hariIni: string; galat: string | null }
  /** false = tabel kehadiran_mapel belum dibuat (SQL belum dijalankan). */
  absenMapelSiap: boolean
}

const tglPendek = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const LABEL_ABSEN: Record<string, string> = { hadir: 'Hadir', sakit: 'Sakit', izin: 'Izin', alpha: 'Alpha' }

type Ekskul = { nama: string; prestasi: string; keterangan: string }

const k = (baris: string, kolom = 'nilai') => `${baris}|${kolom}`
const kosongSel = (baris_key: string, kolom: string): NilaiRow => ({
  baris_key,
  kolom,
  nilai_otomatis: null,
  nilai_manual: null,
  predikat_manual: null,
  keterangan_manual: null,
  pilihan: null,
  catatan: null,
  sumber: null,
})

const inputCls =
  'w-full px-2 py-1.5 bg-white border border-line rounded-md text-sm focus:outline-none focus:border-forest-700 disabled:bg-cream-100 disabled:text-ink-500'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-forest-800 border border-line rounded-lg hover:bg-cream-200/60 disabled:opacity-60 transition'

export default function EditorClient(props: Props) {
  const { institusiId, item, config } = props
  const { rapor, santri } = item
  const router = useRouter()
  const [pending, start] = useTransition()
  const final = rapor.status === 'final'
  const jenis = rapor.jenis_dokumen

  const awalSel = useMemo(() => Object.fromEntries(item.nilai.map((n) => [k(n.baris_key, n.kolom), n])), [item.nilai])
  const [sel, setSel] = useState<Record<string, NilaiRow>>(awalSel)
  const [ubah, setUbah] = useState<Record<string, PerubahanSel>>({})
  const awalData = rapor.data as DataRapor
  const [data, setData] = useState<DataRapor>(awalData)
  const [dataUbah, setDataUbah] = useState(false)
  const [identitas, setIdentitas] = useState({
    nisn: santri.nisn ?? '',
    no_induk: santri.no_induk ?? '',
    no_absen: santri.no_absen ?? '',
  })
  const [identitasUbah, setIdentitasUbah] = useState(false)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [pratinjau, setPratinjau] = useState(false)
  const [yakinFinal, setYakinFinal] = useState(false)

  // Data server berubah (setelah simpan / tarik / router.refresh) →
  // sinkronkan state lokal. Pola "sesuaikan state saat render" dari
  // dokumentasi React, bukan useEffect, supaya tidak render berantai.
  const [awalSebelum, setAwalSebelum] = useState(awalSel)
  if (awalSebelum !== awalSel) {
    setAwalSebelum(awalSel)
    setSel(awalSel)
    setUbah({})
  }
  const [dataSebelum, setDataSebelum] = useState(rapor.data)
  if (dataSebelum !== rapor.data) {
    setDataSebelum(rapor.data)
    setData(rapor.data as DataRapor)
    setDataUbah(false)
  }

  const adaPerubahan = Object.keys(ubah).length > 0 || dataUbah || identitasUbah

  const ambil = (baris: string, kolom = 'nilai') => sel[k(baris, kolom)] ?? kosongSel(baris, kolom)

  const setField = (baris: string, kolom: string, patch: Partial<PerubahanSel>) => {
    const kunci = k(baris, kolom)
    setSel((s) => ({ ...s, [kunci]: { ...(s[kunci] ?? kosongSel(baris, kolom)), ...patch } as NilaiRow }))
    setUbah((u) => ({ ...u, [kunci]: { ...(u[kunci] ?? { baris_key: baris, kolom }), ...patch } }))
  }

  const setAngka = (baris: string, kolom: string, raw: string) => {
    const t = raw.trim().replace(',', '.')
    setField(baris, kolom, { nilai_manual: t === '' ? null : Number(t) })
  }

  const ubahData = (patch: DataRapor) => {
    setData((d) => ({ ...d, ...patch }))
    setDataUbah(true)
  }

  // ---------- aksi ----------
  const simpanSemua = async (): Promise<boolean> => {
    const list = Object.values(ubah)
    if (list.some((p) => 'nilai_manual' in p && p.nilai_manual !== null && Number.isNaN(Number(p.nilai_manual)))) {
      setPesan({ ok: false, teks: 'Ada nilai yang bukan angka. Periksa sel berbingkai merah.' })
      return false
    }
    if (list.length) {
      const r = await simpanSel(institusiId, rapor.id, list)
      if (!r.ok) return setPesan({ ok: false, teks: r.error }), false
    }
    if (dataUbah) {
      const r = await simpanDataRapor(institusiId, rapor.id, {
        tanggal: data.tanggal ?? null,
        penandatangan: data.penandatangan ?? '',
        ekskul: data.ekskul ?? [],
        peringkat_manual: data.peringkat_manual ?? null,
        sembunyikan_peringkat: !!data.sembunyikan_peringkat,
      })
      if (!r.ok) return setPesan({ ok: false, teks: r.error }), false
    }
    if (identitasUbah) {
      const r = await simpanIdentitasSantri(institusiId, santri.id, identitas)
      if (!r.ok) return setPesan({ ok: false, teks: r.error }), false
      setIdentitasUbah(false)
    }
    return true
  }

  const simpan = () =>
    start(async () => {
      setPesan(null)
      if (await simpanSemua()) {
        setPesan({ ok: true, teks: 'Draf tersimpan.' })
        router.refresh()
      }
    })

  const tarik = () =>
    start(async () => {
      setPesan(null)
      if (!(await simpanSemua())) return
      const r = await tarikNilai(institusiId, rapor.id)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({
        ok: true,
        teks:
          r.catatan ||
          `Nilai otomatis diperbarui: ${r.diisi} sel terisi, ${r.kosong} tanpa data. Nilai yang Anda ubah manual tidak tertimpa.`,
      })
      router.refresh()
    })

  const reset = (baris: string, kolom: string) =>
    start(async () => {
      const kunci = k(baris, kolom)
      const r = await kembalikanOtomatis(institusiId, rapor.id, baris, kolom)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setUbah((u) => {
        const n = { ...u }
        delete n[kunci]
        return n
      })
      setSel((s) => ({
        ...s,
        [kunci]: { ...(s[kunci] ?? kosongSel(baris, kolom)), nilai_manual: null, predikat_manual: null, keterangan_manual: null },
      }))
      router.refresh()
    })

  const finalisasi = () =>
    start(async () => {
      setPesan(null)
      if (!(await simpanSemua())) return
      const r = await finalisasiRapor(institusiId, rapor.id)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setYakinFinal(false)
      setPesan({ ok: true, teks: 'Rapor difinalisasi. Siap dicetak.' })
      router.refresh()
    })

  const bukaKembali = () =>
    start(async () => {
      const r = await bukaKembaliRapor(institusiId, rapor.id)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({ ok: true, teks: 'Rapor dibuka kembali sebagai draf.' })
      router.refresh()
    })

  // ---------- komponen sel ----------
  const selAngka = ({ baris, kolom = 'nilai', otomatis = true }: { baris: string; kolom?: string; otomatis?: boolean }) => {
    const s = ambil(baris, kolom)
    const manual = s.nilai_manual !== null && s.nilai_manual !== undefined
    const salah = manual && Number.isNaN(Number(s.nilai_manual))
    const asli = formatNilai(s.nilai_otomatis)
    return (
      <div>
      <div className="flex items-center gap-1">
        <input
          inputMode="decimal"
          disabled={final}
          aria-label={`Nilai ${baris}`}
          defaultValue={manual ? String(s.nilai_manual) : ''}
          key={`${baris}-${kolom}-${manual ? s.nilai_manual : 'auto'}-${s.nilai_otomatis}`}
          placeholder={otomatis ? formatNilai(s.nilai_otomatis) || '—' : '—'}
          onBlur={(e) => {
            const lama = manual ? String(s.nilai_manual) : ''
            if (e.target.value.trim() !== lama) setAngka(baris, kolom, e.target.value)
          }}
          className={`${inputCls} w-20 text-center ${
            salah ? 'border-error-500' : manual ? 'border-copper-500 bg-copper-500/10 font-medium' : ''
          }`}
        />
        {manual && otomatis && !final && (
          <button
            type="button"
            title="Kembalikan ke nilai otomatis"
            className="text-xs text-copper-600 hover:text-forest-800 px-1"
            onClick={() => reset(baris, kolom)}
          >
            ↺
          </button>
        )}
      </div>
      {manual && otomatis && (
        <div className="text-[11px] text-ink-400 leading-tight mt-0.5" title="Nilai dari data guru sebelum diubah">
          asli: {asli || '—'}
        </div>
      )}
      </div>
    )
  }

  const infoSumber = (s: NilaiRow) => {
    const src = s.sumber as { jumlahData?: number; kategori?: { kategoriId: number }[] } | null
    if (!src) return 'Belum di-mapping'
    const nama = (src.kategori ?? []).map((x) => props.kategoriNama[String(x.kategoriId)] ?? `#${x.kategoriId}`)
    return `${src.jumlahData ?? 0} data${nama.length ? ` · ${nama.join(', ')}` : ''}`
  }

  // Item untuk pratinjau = data server + perubahan lokal.
  const itemPratinjau: RaporLengkap = useMemo(
    () => ({
      ...item,
      rapor: { ...rapor, data: data as Record<string, unknown> },
      santri: { ...santri, ...identitas },
      nilai: Object.values(sel),
    }),
    [item, rapor, santri, identitas, sel, data]
  )

  const labelJenis = JENIS_DOKUMEN.find((j) => j.value === jenis)?.label ?? jenis

  // ---------- render ----------
  const tabelNilai = (baris: BarisRapor[]) => {
    const skala = jenis === 'mahad' ? config.predikatMahad : config.predikatFormal
    const grup = Array.from(new Set(baris.map((b) => b.grup)))
    return grup.map((g) => (
      <div key={g} className="mb-6">
        <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-2">{g}</div>
        <div className="bg-cream-50 border border-line rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-500 border-b border-line">
                <th className="px-3 py-2 font-medium w-8">No</th>
                <th className="px-3 py-2 font-medium">{jenis === 'mahad' ? 'Aspek / Kitab' : 'Muatan pelajaran'}</th>
                <th className="px-3 py-2 font-medium">Otomatis</th>
                <th className="px-3 py-2 font-medium">{jenis === 'mahad' ? 'Nilai Raport' : 'Nilai Akhir'}</th>
                {jenis === 'mahad' && (
                  <th className="px-3 py-2 font-medium">Nilai {rapor.jenis_penilaian === 'uts' ? 'UTS' : 'UAS'}</th>
                )}
                {jenis === 'mahad' && <th className="px-3 py-2 font-medium">Prestasi</th>}
                <th className="px-3 py-2 font-medium min-w-[200px]">{jenis === 'mahad' ? 'Keterangan' : 'Capaian kompetensi'}</th>
              </tr>
            </thead>
            <tbody>
              {baris
                .filter((b) => b.grup === g)
                .map((b) => {
                  const s = ambil(b.key)
                  const nilai = nilaiEfektif(s) ?? (jenis === 'mahad' ? nilaiEfektif(ambil(b.key, 'uts')) : null)
                  const t = cariPredikat(nilai, skala)
                  const ketAuto = jenis === 'mahad' ? t?.label ?? '' : teksCapaian(t)
                  const ketTpl = teksTemplate(
                    s,
                    konteksBaris({ nama: santri.nama, periode: item.periode, label: b.label, kitab: b.kitab, nilai, predikat: t?.label })
                  )
                  return (
                    <tr key={b.key} className="border-b border-line/60 last:border-0 align-top">
                      <td className="px-3 py-2 text-ink-500">{b.no}</td>
                      <td className="px-3 py-2">
                        <div className="text-ink-900">
                          {b.label || <span className="text-ink-400">↳</span>}{' '}
                          {b.labelArab && (
                            <span dir="rtl" lang="ar" className={`${fontArab.className} text-base`}>
                              ({b.labelArab})
                            </span>
                          )}
                        </div>
                        {b.kitab && (
                          <div dir="rtl" lang="ar" className={`${fontArab.className} text-base text-ink-700 text-left`}>
                            <span style={{ unicodeBidi: 'isolate' }}>{b.kitab}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-ink-700">{formatNilai(s.nilai_otomatis) || '—'}</div>
                        <div className="text-[11px] text-ink-400 leading-tight">{infoSumber(s)}</div>
                      </td>
                      <td className="px-3 py-2">
                        {selAngka({ baris: b.key })}
                      </td>
                      {jenis === 'mahad' && (
                        <td className="px-3 py-2">
                          {selAngka({ baris: b.key, kolom: 'uts', otomatis: false })}
                        </td>
                      )}
                      {jenis === 'mahad' && (
                        <td className="px-3 py-2">
                          <input
                            disabled={final}
                            className={`${inputCls} w-14 text-center ${s.predikat_manual ? 'border-copper-500 bg-copper-500/10' : ''}`}
                            value={s.predikat_manual ?? ''}
                            placeholder={t?.huruf ?? '—'}
                            onChange={(e) => setField(b.key, 'nilai', { predikat_manual: e.target.value })}
                          />
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <textarea
                          disabled={final}
                          rows={jenis === 'formal' ? 2 : 1}
                          className={`${inputCls} resize-y ${s.keterangan_manual ? 'border-copper-500 bg-copper-500/10' : ''}`}
                          value={s.keterangan_manual ?? ''}
                          placeholder={ketTpl || ketAuto || 'Otomatis dari nilai'}
                          onChange={(e) => setField(b.key, 'nilai', { keterangan_manual: e.target.value })}
                        />
                        <ChipTemplate s={s} />
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      </div>
    ))
  }

  const tabelPerkembangan = () => {
    const baris = config.baris.perkembangan
    const grup = Array.from(new Set(baris.map((b) => b.grup)))
    return grup.map((g, gi) => (
      <div key={g} className="mb-6">
        <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-2">
          {gi + 1}. {g}
        </div>
        <div className="bg-cream-50 border border-line rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-500 border-b border-line">
                <th className="px-3 py-2 font-medium">Uraian</th>
                {PILIHAN_PERKEMBANGAN.map((p) => (
                  <th key={p.value} className="px-2 py-2 font-medium text-center w-20">
                    {p.label}
                  </th>
                ))}
                <th className="px-3 py-2 font-medium min-w-[180px]">Catatan khusus</th>
              </tr>
            </thead>
            <tbody>
              {baris
                .filter((b) => b.grup === g)
                .map((b) => {
                  const s = ambil(b.key)
                  return (
                    <tr key={b.key} className="border-b border-line/60 last:border-0">
                      <td className="px-3 py-2 text-ink-900">{b.label}</td>
                      {PILIHAN_PERKEMBANGAN.map((p) => (
                        <td key={p.value} className="px-2 py-2 text-center">
                          <input
                            type="radio"
                            disabled={final}
                            name={`pk-${b.key}`}
                            aria-label={`${b.label}: ${p.label}`}
                            checked={s.pilihan === p.value}
                            onChange={() => setField(b.key, 'nilai', { pilihan: p.value })}
                            className="w-4 h-4 accent-forest-700"
                          />
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        <input
                          disabled={final}
                          className={inputCls}
                          value={s.catatan ?? ''}
                          placeholder={teksTemplate(
                            s,
                            konteksBaris({
                              nama: santri.nama,
                              periode: item.periode,
                              label: b.label,
                              predikat: PILIHAN_PERKEMBANGAN.find((p) => p.value === s.pilihan)?.label,
                            })
                          )}
                          onChange={(e) => setField(b.key, 'nilai', { catatan: e.target.value })}
                        />
                        <ChipTemplate s={s} manual={!!s.catatan} />
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      </div>
    ))
  }

  const tabelAbsenMapel = () => {
    const mapel = config.baris[jenis].filter((b) => b.label)
    return (
      <div className="mb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600">
            Kehadiran per mata pelajaran (pertemuan)
          </div>
          <a href={`/institusi/${institusiId}/rapor/absen?jenis=${jenis}`} className="text-xs text-forest-700 hover:underline">
            Isi absen mapel →
          </a>
        </div>
        {!props.absenMapelSiap ? (
          <div className="bg-cream-50 border border-line rounded-xl p-4 text-sm text-ink-700">
            Absen per mapel belum aktif. Jalankan <code>supabase/absen-mapel.sql</code> di Supabase → SQL Editor.
          </div>
        ) : (
          <div className="bg-cream-50 border border-line rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-500 border-b border-line">
                  <th className="px-3 py-2 font-medium">Mata pelajaran</th>
                  {KOLOM_ABSEN.map((kol) => (
                    <th key={kol} className="px-3 py-2 font-medium">
                      {LABEL_ABSEN[kol]}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">% hadir</th>
                </tr>
              </thead>
              <tbody>
                {mapel.map((b) => {
                  const v = Object.fromEntries(KOLOM_ABSEN.map((kol) => [kol, nilaiEfektif(ambil(b.key, kol))]))
                  const total = KOLOM_ABSEN.reduce((a, kol) => a + (v[kol] ?? 0), 0)
                  const adaData = KOLOM_ABSEN.some((kol) => v[kol] !== null)
                  return (
                    <tr key={b.key} className="border-b border-line/60 last:border-0 align-top">
                      <td className="px-3 py-2 text-ink-900">{b.label}</td>
                      {KOLOM_ABSEN.map((kol) => (
                        <td key={kol} className="px-3 py-2">
                          {selAngka({ baris: b.key, kolom: kol })}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-ink-700">
                        {adaData && total > 0 ? `${Math.round(((v.hadir ?? 0) / total) * 100)}%` : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-ink-400 mt-2">
          Dari menu Absen mapel dalam rentang periode. Terpisah dari kehadiran harian/halaqoh.
        </p>
      </div>
    )
  }

  const ekskul = (data.ekskul ?? []) as Ekskul[]
  const setEkskul = (list: Ekskul[]) => ubahData({ ekskul: list })

  const kartu = 'bg-cream-50 border border-line rounded-xl p-4'
  const labelKecil = 'block text-xs text-ink-500 mb-1'

  return (
    <div className={fontArab.variable}>
      <PageHeader
        back={{ href: `/institusi/${institusiId}/rapor`, label: 'Kembali ke daftar rapor' }}
        eyebrow={
          <>
            {labelJenis} · {judulDokumen(jenis, rapor.jenis_penilaian)}
          </>
        }
        title={santri.nama}
        subtitle={
          <>
            Kelas {santri.kelas || '—'} · {props.periodeLabel} ·{' '}
            {final ? (
              <span className="text-success-500 font-medium">Final</span>
            ) : (
              <span className="text-copper-600 font-medium">Draf</span>
            )}
            {rapor.ditarik_pada && (
              <> · ditarik {new Date(rapor.ditarik_pada).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</>
            )}
          </>
        }
        actions={<>
            {!final && jenis !== 'perkembangan' && (
              <button className={btnGaris} disabled={pending} onClick={tarik}>
                Perbarui dari data guru
              </button>
            )}
            {!final && (
              <button className={btnUtama} disabled={pending || !adaPerubahan} onClick={simpan}>
                {pending ? 'Menyimpan…' : 'Simpan draf'}
              </button>
            )}
            <button className={btnGaris} onClick={() => setPratinjau((v) => !v)}>
              {pratinjau ? 'Tutup pratinjau' : 'Pratinjau A4'}
            </button>
            <a
              className={btnGaris}
              href={`/cetak/rapor?i=${institusiId}&ids=${rapor.id}`}
              target="_blank"
              rel="noreferrer"
              title={adaPerubahan ? 'Simpan dulu supaya perubahan ikut tercetak' : undefined}
            >
              Cetak / PDF
            </a>
</>}
      />

      {pesan && (
        <div
          role="status"
          className={`mb-4 rounded-lg px-4 py-3 text-sm ${pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'}`}
        >
          {pesan.teks}
        </div>
      )}
      {jenis !== 'perkembangan' && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm bg-cream-50 border border-line text-ink-700">
          {final ? (
            <>Rapor final — angka tidak lagi mengikuti data guru.</>
          ) : props.proyeksi.hariIni < props.proyeksi.selesai ? (
            <>
              <span className="font-medium text-forest-800">Proyeksi sementara</span> — kolom &ldquo;Otomatis&rdquo;
              dihitung dari data guru {tglPendek(props.proyeksi.mulai)} s/d hari ini ({tglPendek(props.proyeksi.hariIni)}),
              periode berakhir {tglPendek(props.proyeksi.selesai)}. Angka ikut berubah tiap guru mengisi data; nilai yang
              Anda ubah manual tetap dipakai.
            </>
          ) : (
            <>
              Data periode {tglPendek(props.proyeksi.mulai)} – {tglPendek(props.proyeksi.selesai)} sudah lengkap. Periksa
              dan ubah bila perlu, lalu finalisasi.
            </>
          )}
          {props.proyeksi.galat && (
            <span className="block mt-1 text-error-500">Gagal memperbarui otomatis: {props.proyeksi.galat}</span>
          )}
        </div>
      )}
      {adaPerubahan && !final && (
        <div className="mb-4 rounded-lg px-4 py-2 text-sm bg-copper-500/10 text-copper-600">
          Ada perubahan yang belum disimpan.
        </div>
      )}
      {final && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm bg-success-500/10 text-ink-700 flex flex-wrap items-center justify-between gap-2">
          <span>Rapor sudah final dan tidak bisa diubah.</span>
          {props.isAdmin && (
            <button className={btnGaris} disabled={pending} onClick={bukaKembali}>
              Buka kembali sebagai draf
            </button>
          )}
        </div>
      )}

      {pratinjau && (
        <div className="mb-8 overflow-x-auto bg-cream-200/60 rounded-xl p-4">
          <style>{GAYA_RAPOR}</style>
          <div className={`rp-root ${fontArab.variable}`}>
            <DokumenRapor
              item={itemPratinjau}
              config={config}
              peringkat={props.peringkat?.peringkat ?? null}
              jumlahPeringkat={props.peringkat?.dari}
            />
          </div>
        </div>
      )}

      {/* Identitas */}
      <div className={`${kartu} mb-6 grid sm:grid-cols-3 gap-3`}>
        {jenis === 'formal' && (
          <label className={labelKecil}>
            NISN
            <input
              disabled={final}
              className={inputCls}
              value={identitas.nisn}
              onChange={(e) => (setIdentitas({ ...identitas, nisn: e.target.value }), setIdentitasUbah(true))}
            />
          </label>
        )}
        {jenis !== 'perkembangan' && (
          <label className={labelKecil}>
            No. Induk
            <input
              disabled={final}
              className={inputCls}
              value={identitas.no_induk}
              onChange={(e) => (setIdentitas({ ...identitas, no_induk: e.target.value }), setIdentitasUbah(true))}
            />
          </label>
        )}
        {jenis === 'mahad' && (
          <label className={labelKecil}>
            No. Absen
            <input
              disabled={final}
              className={inputCls}
              value={identitas.no_absen}
              onChange={(e) => (setIdentitas({ ...identitas, no_absen: e.target.value }), setIdentitasUbah(true))}
            />
          </label>
        )}
        <label className={labelKecil}>
          Tanggal tanda tangan
          <input
            type="date"
            disabled={final}
            className={inputCls}
            value={data.tanggal ?? ''}
            onChange={(e) => ubahData({ tanggal: e.target.value || null })}
          />
        </label>
        <label className={`${labelKecil} sm:col-span-2`}>
          {jenis === 'formal' ? 'Wali kelas (nama + gelar)' : 'Pembimbing (nama)'}
          <input
            disabled={final}
            className={inputCls}
            value={data.penandatangan ?? ''}
            onChange={(e) => ubahData({ penandatangan: e.target.value })}
          />
        </label>
      </div>

      {/* Tabel utama */}
      {jenis === 'perkembangan' ? tabelPerkembangan() : tabelNilai(config.baris[jenis])}

      {/* Kehadiran per mapel */}
      {jenis !== 'perkembangan' && tabelAbsenMapel()}

      {/* Tambahan formal */}
      {jenis === 'formal' && (
        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          <div className={kartu}>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-3">Ekstrakurikuler</div>
            {ekskul.map((e, i) => (
              <div key={i} className="grid grid-cols-[1fr_70px_1fr_auto] gap-2 mb-2">
                <input
                  disabled={final}
                  className={inputCls}
                  placeholder="Nama ekskul"
                  value={e.nama}
                  onChange={(ev) => setEkskul(ekskul.map((x, j) => (j === i ? { ...x, nama: ev.target.value } : x)))}
                />
                <select
                  disabled={final}
                  className={inputCls}
                  value={e.prestasi}
                  onChange={(ev) => setEkskul(ekskul.map((x, j) => (j === i ? { ...x, prestasi: ev.target.value } : x)))}
                >
                  <option value="">—</option>
                  {['A', 'B', 'C', 'D'].map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
                <input
                  disabled={final}
                  className={inputCls}
                  placeholder={KETERANGAN_HURUF[e.prestasi] ?? 'Keterangan'}
                  value={e.keterangan}
                  onChange={(ev) => setEkskul(ekskul.map((x, j) => (j === i ? { ...x, keterangan: ev.target.value } : x)))}
                />
                {!final && (
                  <button
                    type="button"
                    className="text-xs text-error-500 px-1"
                    onClick={() => setEkskul(ekskul.filter((_, j) => j !== i))}
                    aria-label="Hapus ekskul"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {!final && (
              <button
                type="button"
                className="text-sm text-forest-700 hover:underline"
                onClick={() => setEkskul([...ekskul, { nama: '', prestasi: '', keterangan: '' }])}
              >
                + Tambah ekskul
              </button>
            )}
          </div>
          <div className={kartu}>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-3">
              Ketidakhadiran (hari)
            </div>
            {[
              ['sakit', 'Sakit'],
              ['izin', 'Izin'],
              ['alpha', 'Tanpa keterangan'],
            ].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 mb-2">
                <span className="text-sm text-ink-700">{label}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ink-400">otomatis: {formatNilai(ambil(`absen_${key}`).nilai_otomatis) || '—'}</span>
                  {selAngka({ baris: `absen_${key}` })}
                </div>
              </div>
            ))}
            <p className="text-[11px] text-ink-400 mt-2">Ditarik dari menu Kehadiran dalam rentang periode.</p>
          </div>
        </div>
      )}

      {/* Tambahan ma'had */}
      {jenis === 'mahad' && (
        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          <div className={kartu}>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-3">Hafalan</div>
            {[
              ['hafalan_juz', 'Grade akhir — juz'],
              ['hafalan_halaman', 'Grade akhir — halaman'],
              ['lanjut_halaman', 'Lanjut ke — halaman'],
              ['lanjut_juz', 'Lanjut ke — juz'],
            ].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 mb-2">
                <span className="text-sm text-ink-700">{label}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ink-400">otomatis: {formatNilai(ambil(key).nilai_otomatis) || '—'}</span>
                  {selAngka({ baris: key })}
                </div>
              </div>
            ))}
            <p className="text-[11px] text-ink-400 mt-2">
              Dari setoran &ldquo;hafalan baru&rdquo; (1 juz = 20 halaman), sampai akhir periode.
            </p>
          </div>
          <div className={kartu}>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-3">Peringkat</div>
            <p className="text-sm text-ink-700 mb-3">
              Otomatis:{' '}
              <span className="font-medium">
                {props.peringkat ? `${props.peringkat.peringkat} dari ${props.peringkat.dari}` : '— (belum ada nilai)'}
              </span>
              <span className="block text-[11px] text-ink-400">Dihitung dari rata-rata nilai raport di kelas yang sama.</span>
            </p>
            <label className={labelKecil}>
              Ganti manual (opsional)
              <input
                disabled={final}
                className={inputCls}
                value={data.peringkat_manual ?? ''}
                onChange={(e) => ubahData({ peringkat_manual: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-700 mt-2">
              <input
                type="checkbox"
                disabled={final}
                checked={!!data.sembunyikan_peringkat}
                onChange={(e) => ubahData({ sembunyikan_peringkat: e.target.checked })}
                className="accent-forest-700"
              />
              Kosongkan peringkat di rapor
            </label>
          </div>
        </div>
      )}

      {/* Finalisasi */}
      {!final && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {yakinFinal ? (
            <>
              <span className="text-sm text-ink-700">Finalisasi? Rapor tidak bisa diubah setelah ini.</span>
              <button className={btnGaris} onClick={() => setYakinFinal(false)}>
                Batal
              </button>
              <button className={btnUtama} disabled={pending} onClick={finalisasi}>
                Ya, finalisasi
              </button>
            </>
          ) : (
            <button className={btnUtama} disabled={pending} onClick={() => setYakinFinal(true)}>
              Finalisasi rapor
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Penanda template deskripsi di bawah isian (dari halaman Deskripsi kelas). */
function ChipTemplate({ s, manual }: { s: NilaiRow; manual?: boolean }) {
  if (!s.template_id || !s.template_nama) return null
  const diedit = manual ?? !!s.keterangan_manual
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
      <span className="px-2 py-0.5 rounded-full bg-forest-700/10 text-forest-800">Template: {s.template_nama}</span>
      {diedit && <span className="px-2 py-0.5 rounded-full bg-copper-500/15 text-copper-600">diedit manual</span>}
    </div>
  )
}
