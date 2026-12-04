'use client'

import { useState, useTransition } from 'react'
import { useIstilah } from '@/app/components/istilah-context'
import {
  createProgres,
  deleteProgres,
  updateProgres,
  addPoinLog,
  deletePoinLog,
} from './actions'
import PageHeader from '@/app/components/shell/page-header'

type Santri = {
  id: string
  nama: string
  kelas: string | null
  halaqoh: string | null
  tahun_masuk: number | null
  poin: number | null
}

type CustomField = {
  key: string
  label: string
  type: 'text' | 'number' | 'select'
  options?: string[]
}

type Kategori = {
  id: number
  nama: string
  ustadzNames: string[]
  customFields: CustomField[]
}

type Progres = {
  id: string
  tanggal: string
  kategori_id: number
  ustadz_id: string
  jenis_setoran: string | null
  lancar: boolean | null
  surah_mulai: string | null
  ayat_mulai: number | null
  surah_selesai: string | null
  ayat_selesai: number | null
  kitab_nama: string | null
  bab: string | null
  halaman_mulai: number | null
  halaman_selesai: number | null
  absen: boolean | null
  kendala: string | null
  tersampaikan: boolean | null
  iqro_jilid: number | null
  iqro_halaman: number | null
  kualitas: string | null
  catatan: string | null
  custom_values: Record<string, string | number | null> | null
  profiles: { nama: string } | null
}

type PoinLogEntry = {
  id: string
  jenis: 'kesalahan_ringan' | 'kesalahan_sedang' | 'kesalahan_parah' | 'kebaikan'
  nilai_perubahan: number
  keterangan: string | null
  tanggal: string
  ustadz_id: string
  profiles: { nama: string } | null
}

type ProgresType = 'tahfiz' | 'kitab' | 'iqro' | 'other'

// Di institusi Pondok, field Nilai & Kelancaran DIHAPUS dari form untuk
// semua kategori KECUALI kategori setoran hafalan mingguan: Tahfiz, Murojaah,
// Ziyadah. Fungsi ini menandai kategori yang dikecualikan (tetap pakai
// Nilai+Kelancaran). Dicocokkan longgar supaya ejaan bebas tetap kebaca.
function kategoriPakaiNilaiKelancaran(kategoriNama: string): boolean {
  const l = kategoriNama.toLowerCase()
  return (
    l.includes('tahfiz') ||
    l.includes('tahfidz') ||
    l.includes('muroja') ||   // murojaah / muraja'ah
    l.includes('ziyadah') ||
    l.includes('ziadah')      // jaga-jaga ejaan alternatif
  )
}

function getProgresType(kategoriNama: string): ProgresType {
  const lower = kategoriNama.toLowerCase()
  if (lower.includes('kitab')) return 'kitab'
  if (lower.includes('iqro') || lower.includes('iqra')) return 'iqro'
  // Kategori berbasis Al-Quran -> form Surah + Ayat.
  // Dicocokkan longgar supaya ejaan "tahfidz" (pakai D), "tahsin",
  // "murojaah/muroja", "tilawah", dsb semuanya kebaca.
  if (
    lower.includes('tahfiz') ||
    lower.includes('tahfidz') ||
    lower.includes('tahsin') ||
    lower.includes('hafalan') ||
    lower.includes('quran') ||
    lower.includes("qur'an") ||
    lower.includes('surat') ||
    lower.includes('surah') ||
    lower.includes('tilawah') ||
    lower.includes('muroja') ||
    lower.includes('murojaah')
  )
    return 'tahfiz'
  return 'other'
}

const today = () => new Date().toISOString().split('T')[0]

const formatTanggal = (iso: string) => {
  const d = new Date(iso)
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const jenisSetoranOptions = [
  { value: 'hafalan_baru', label: 'Hafalan baru' },
  { value: 'setoran', label: 'Setoran' },
  { value: 'murojaah', label: 'Murojaah' },
]

// Label kualitas yang TIDAK berubah antar jenis institusi.
// Tiga nilai setoran (kurang/sedang/sangat_bagus) ditimpa dari
// istilah.nilaiLabel supaya RA dapat istilah PAUD.
const kualitasBase: Record<string, string> = {
  lancar: 'Lancar',
  cukup: 'Cukup',
  ulang: 'Perlu diulang',
}

const jenisSetoranLabel: Record<string, string> = {
  hafalan_baru: 'Hafalan baru',
  setoran: 'Setoran',
  murojaah: 'Murojaah',
}

const poinJenisLabel: Record<string, string> = {
  kebaikan: 'Kebaikan',
  kesalahan_ringan: 'Kesalahan ringan',
  kesalahan_sedang: 'Kesalahan sedang',
  kesalahan_parah: 'Kesalahan parah',
}

function getNilaiVariant(
  kualitas: string | null
): 'success' | 'copper' | 'error' | 'muted' {
  if (!kualitas) return 'muted'
  if (kualitas === 'lancar' || kualitas === 'sangat_bagus') return 'success'
  if (kualitas === 'cukup' || kualitas === 'sedang') return 'copper'
  if (kualitas === 'ulang' || kualitas === 'kurang') return 'error'
  return 'muted'
}

export default function SantriDetailClient({
  santri,
  kategoriList,
  progressHistory,
  poinLog,
  institusiId,
  isAdmin,
  isPondok,
  initialKategoriId,
}: {
  santri: Santri
  kategoriList: Kategori[]
  progressHistory: Progres[]
  poinLog: PoinLogEntry[]
  institusiId: number
  isAdmin: boolean
  isPondok: boolean
  // dikirim dari page.tsx lewat ?kategori=<id> di URL (link checklist Ringkasan)
  initialKategoriId?: number | null
}) {
  const istilah = useIstilah()

  // Kalau ?kategori=<id> valid dan memang kategori yang diampu, buka tab itu.
  // Kalau tidak, jatuh ke kategori pertama seperti sebelumnya.
  const initialValid =
    initialKategoriId != null &&
    kategoriList.some((k) => k.id === initialKategoriId)

  const [activeKategoriId, setActiveKategoriId] = useState<number>(
    (initialValid ? initialKategoriId : kategoriList[0]?.id) ?? 0
  )
  // Kalau hari ini sudah diisi, form disembunyikan; guru bisa membukanya
  // lewat tombol "Isi untuk tanggal lain". Ganti kategori → reset.
  const [formTanggalLain, setFormTanggalLain] = useState<number | null>(null)

  // Sudah ada setoran hari ini di kategori ini? (untuk status & tanda di tombol)
  const tanggalHariIni = today()
  const sudahHariIni = (kategoriId: number) =>
    progressHistory.some((p) => p.kategori_id === kategoriId && p.tanggal.split('T')[0] === tanggalHariIni)

  const activeKategori = kategoriList.find((k) => k.id === activeKategoriId)
  const filteredHistory = progressHistory.filter(
    (p) => p.kategori_id === activeKategoriId
  )

  // ====== CAPAIAN HAFALAN (khusus kategori tahfiz) ======
  // Dihitung dari setoran "hafalan baru" saja (murojaah tidak dihitung).
  // Total ayat per setoran = ayat_selesai - ayat_mulai + 1 (kalau valid).
  // Rentang: pekan ini, semester ini (6 bulan terakhir), dan akumulasi semua.
  const isTahfizKategori =
    activeKategori != null &&
    getProgresType(activeKategori.nama) === 'tahfiz'

  function hitungCapaian(sejak: Date | null) {
    let setoran = 0
    let ayat = 0
    for (const p of filteredHistory) {
      // hanya hafalan baru
      if (p.jenis_setoran !== 'hafalan_baru') continue
      if (sejak) {
        const t = p.tanggal ? new Date(p.tanggal) : null
        if (!t || t < sejak) continue
      }
      setoran += 1
      const a1 = Number(p.ayat_mulai)
      const a2 = Number(p.ayat_selesai)
      if (Number.isFinite(a1) && Number.isFinite(a2) && a2 >= a1) {
        ayat += a2 - a1 + 1
      }
    }
    return { setoran, ayat }
  }

  const now = new Date()
  const awalPekan = new Date(now)
  awalPekan.setDate(now.getDate() - 7)
  const awalSemester = new Date(now)
  awalSemester.setMonth(now.getMonth() - 6)

  const capaianPekan = hitungCapaian(awalPekan)
  const capaianSemester = hitungCapaian(awalSemester)
  const capaianTotal = hitungCapaian(null)

  const details = [
    santri.kelas && { label: 'Kelas', value: santri.kelas },
    santri.halaqoh && { label: 'Halaqoh', value: santri.halaqoh },
    santri.tahun_masuk && { label: 'Masuk', value: String(santri.tahun_masuk) },
  ].filter(Boolean) as { label: string; value: string }[]

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${institusiId}/santri`, label: `Kembali ke daftar ${istilah.murid}` }}
        eyebrow={istilah.MURID}
        title={santri.nama}
      >
        {details.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-sm text-ink-500">
            {details.map((d, i) => (
              <div key={i}>
                <span className="text-ink-400">{d.label}: </span>
                <span className="text-ink-700">{d.value}</span>
              </div>
            ))}
          </div>
        )}
      </PageHeader>

      {(isPondok || isAdmin) && (
        <>
          <PoinSection
            santriId={santri.id}
            poin={santri.poin ?? 100}
            poinLog={poinLog}
            institusiId={institusiId}
          />
          <div className="divider-double mb-8 mt-8" />
        </>
      )}

      {kategoriList.length === 0 ? (
        <div className="bg-cream-50 border border-line rounded-xl p-8 text-center">
          <p className="text-sm text-ink-500">
            Kamu belum mengampu {istilah.murid} ini di kategori manapun.
          </p>
        </div>
      ) : (
        <>
          {kategoriList.length > 1 && (
            <div className="mb-6">
              <div className="text-sm font-medium text-ink-700 mb-2">Pilih pelajaran:</div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Kategori">
                {kategoriList.map((k) => {
                  const aktif = activeKategoriId === k.id
                  const selesai = sudahHariIni(k.id)
                  return (
                    <button
                      key={k.id}
                      type="button"
                      role="tab"
                      aria-selected={aktif}
                      onClick={() => setActiveKategoriId(k.id)}
                      className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border-2 text-[15px] font-medium transition ${
                        aktif
                          ? 'bg-forest-700 border-forest-700 text-cream-50'
                          : 'bg-white border-line text-ink-700 hover:border-forest-700'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`w-2.5 h-2.5 rounded-full ${selesai ? 'bg-success-500' : aktif ? 'bg-cream-50/60' : 'bg-copper-500'}`}
                      />
                      {k.nama}
                      <span className="sr-only">{selesai ? '(sudah diisi hari ini)' : '(belum diisi hari ini)'}</span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-xs text-ink-500">
                <span className="inline-block w-2 h-2 rounded-full bg-success-500 mr-1" /> sudah diisi hari ini ·{' '}
                <span className="inline-block w-2 h-2 rounded-full bg-copper-500 mr-1" /> belum
              </p>
            </div>
          )}

          {activeKategori && (
            <>
              {activeKategori.ustadzNames.length > 0 && isAdmin && (
                <div className="mb-4 text-xs text-ink-500">
                  Pengampu:{' '}
                  <span className="text-forest-800">
                    {activeKategori.ustadzNames.join(', ')}
                  </span>
                </div>
              )}

              <div className="mb-8">
                {/* Status hari ini: jawaban pertama yang dicari guru */}
                <div
                  role="status"
                  className={`mb-4 rounded-2xl border-2 p-4 flex items-start gap-3 ${
                    sudahHariIni(activeKategori.id)
                      ? 'border-success-500/40 bg-success-500/10'
                      : 'border-copper-500/40 bg-copper-500/10'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`shrink-0 w-9 h-9 rounded-full grid place-items-center text-lg font-bold text-white ${
                      sudahHariIni(activeKategori.id) ? 'bg-success-500' : 'bg-copper-500'
                    }`}
                  >
                    {sudahHariIni(activeKategori.id) ? '✓' : '!'}
                  </span>
                  <div>
                    <div className="text-base font-semibold text-ink-900">
                      {sudahHariIni(activeKategori.id)
                        ? `Setoran ${activeKategori.nama} hari ini sudah diisi`
                        : `Setoran ${activeKategori.nama} hari ini belum diisi`}
                    </div>
                    <div className="text-sm text-ink-700 mt-0.5">
                      {sudahHariIni(activeKategori.id)
                        ? 'Kalau ada yang salah, tekan Edit di Riwayat setoran di bawah.'
                        : 'Isi form di bawah dari langkah 1 sampai selesai, lalu tekan Simpan.'}
                    </div>
                  </div>
                </div>
                {sudahHariIni(activeKategori.id) && formTanggalLain !== activeKategori.id ? (
                  <button
                    type="button"
                    onClick={() => setFormTanggalLain(activeKategori.id)}
                    className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border-2 border-forest-700 text-forest-800 text-base font-medium hover:bg-forest-700 hover:text-cream-50 transition"
                  >
                    + Isi untuk tanggal lain
                  </button>
                ) : (
                  <h2 className="font-display text-2xl text-forest-800 mb-4">Isi setoran</h2>
                )}
                {(!sudahHariIni(activeKategori.id) || formTanggalLain === activeKategori.id) && (
                  <ProgresForm
                    santriId={santri.id}
                    kategoriId={activeKategori.id}
                    kategoriNama={activeKategori.nama}
                    customFields={activeKategori.customFields ?? []}
                    institusiId={institusiId}
                    isAdmin={isAdmin}
                    isPondok={isPondok}
                    tanggalTerisi={filteredHistory.map(
                      (p) => p.tanggal.split('T')[0]
                    )}
                    bukaOpsi={formTanggalLain === activeKategori.id}
                  />
                )}
              </div>

              {/* Panel capaian hafalan — hanya untuk kategori tahfiz */}
              {isTahfizKategori && (
                <div className="mb-8">
                  <h2 className="font-display text-2xl text-forest-800 mb-1">
                    Capaian hafalan
                  </h2>
                  <p className="text-xs text-ink-500 mb-4">
                    Dihitung dari setoran hafalan baru (murojaah tidak dihitung).
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-cream-50 border border-line rounded-xl p-4">
                      <div className="text-[10px] font-medium uppercase tracking-widest text-copper-600 mb-2">
                        Pekan ini
                      </div>
                      <div className="font-display text-3xl text-forest-800">
                        {capaianPekan.ayat}
                        <span className="text-base text-ink-400"> ayat</span>
                      </div>
                      <div className="text-xs text-ink-500 mt-1">
                        {capaianPekan.setoran}x setoran
                      </div>
                    </div>
                    <div className="bg-cream-50 border border-line rounded-xl p-4">
                      <div className="text-[10px] font-medium uppercase tracking-widest text-copper-600 mb-2">
                        Semester ini (6 bln)
                      </div>
                      <div className="font-display text-3xl text-forest-800">
                        {capaianSemester.ayat}
                        <span className="text-base text-ink-400"> ayat</span>
                      </div>
                      <div className="text-xs text-ink-500 mt-1">
                        {capaianSemester.setoran}x setoran
                      </div>
                    </div>
                    <div className="bg-forest-700/10 border border-forest-700/30 rounded-xl p-4">
                      <div className="text-[10px] font-medium uppercase tracking-widest text-forest-700 mb-2">
                        Akumulasi total
                      </div>
                      <div className="font-display text-3xl text-forest-800">
                        {capaianTotal.ayat}
                        <span className="text-base text-ink-400"> ayat</span>
                      </div>
                      <div className="text-xs text-ink-500 mt-1">
                        {capaianTotal.setoran}x setoran
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h2 className="font-display text-2xl text-forest-800 mb-4">
                  Riwayat setoran ({filteredHistory.length})
                </h2>
                {filteredHistory.length === 0 ? (
                  <div className="bg-cream-50 border border-line rounded-xl p-8 text-center">
                    <p className="text-sm text-ink-500">
                      Belum ada setoran tercatat untuk kategori ini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredHistory.map((p) => (
                      <ProgresCard
                        key={p.id}
                        progres={p}
                        progresType={
                          getProgresType(activeKategori.nama)
                        }
                        customFields={activeKategori.customFields ?? []}
                        institusiId={institusiId}
                        isAdmin={isAdmin}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function PoinSection({
  santriId,
  poin,
  poinLog,
  institusiId,
}: {
  santriId: string
  poin: number
  poinLog: PoinLogEntry[]
  institusiId: number
}) {
  const istilah = useIstilah()
  const [isPending, startTransition] = useTransition()
  const [keterangan, setKeterangan] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const handleAddPoin = (
    jenis: 'kesalahan_ringan' | 'kesalahan_sedang' | 'kesalahan_parah' | 'kebaikan'
  ) => {
    startTransition(async () => {
      setError(null)
      const result = await addPoinLog(
        institusiId,
        santriId,
        jenis,
        keterangan.trim() || null
      )
      if (result?.error) setError(result.error)
      else setKeterangan('')
    })
  }

  const poinColor =
    poin >= 100
      ? 'text-success-500'
      : poin >= 80
      ? 'text-forest-800'
      : poin >= 50
      ? 'text-copper-600'
      : 'text-error-500'

  const displayed = showAll ? poinLog : poinLog.slice(0, 3)

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2 className="font-display text-2xl text-forest-800">
          Poin {istilah.murid}
        </h2>
        <div className="flex items-baseline gap-2">
          <div className="text-xs text-ink-500">Poin saat ini</div>
          <div className={`font-display text-4xl ${poinColor}`}>{poin}</div>
        </div>
      </div>

      <div className="bg-cream-50 border border-line rounded-xl p-5 space-y-4">
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-1.5">
            Keterangan (opsional)
          </label>
          <input
            type="text"
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Misal: terlambat ke halaqoh, membantu teman..."
            className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-ink-700 mb-2">
            Catat aksi
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => handleAddPoin('kebaikan')}
              disabled={isPending}
              className="bg-success-500/10 hover:bg-success-500/20 disabled:opacity-50 text-success-500 border border-success-500/30 rounded-lg px-3 py-2 text-sm font-medium transition"
            >
              Kebaikan
              <div className="text-[10px] font-normal opacity-70">+5</div>
            </button>
            <button
              type="button"
              onClick={() => handleAddPoin('kesalahan_ringan')}
              disabled={isPending}
              className="bg-copper-500/10 hover:bg-copper-500/20 disabled:opacity-50 text-copper-600 border border-copper-500/30 rounded-lg px-3 py-2 text-sm font-medium transition"
            >
              Ringan
              <div className="text-[10px] font-normal opacity-70">−1</div>
            </button>
            <button
              type="button"
              onClick={() => handleAddPoin('kesalahan_sedang')}
              disabled={isPending}
              className="bg-copper-500/20 hover:bg-copper-500/30 disabled:opacity-50 text-copper-600 border border-copper-500/40 rounded-lg px-3 py-2 text-sm font-medium transition"
            >
              Sedang
              <div className="text-[10px] font-normal opacity-70">−5</div>
            </button>
            <button
              type="button"
              onClick={() => handleAddPoin('kesalahan_parah')}
              disabled={isPending}
              className="bg-error-500/10 hover:bg-error-500/20 disabled:opacity-50 text-error-500 border border-error-500/30 rounded-lg px-3 py-2 text-sm font-medium transition"
            >
              Parah
              <div className="text-[10px] font-normal opacity-70">−10</div>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-error-50 border border-error-500/30 rounded-lg text-sm text-error-500">
            {error}
          </div>
        )}

        {poinLog.length > 0 && (
          <div className="pt-4 border-t border-line/60">
            <div className="text-[10px] font-medium uppercase tracking-widest text-ink-500 mb-3">
              Riwayat perubahan poin
            </div>
            <div className="space-y-2">
              {displayed.map((log) => (
                <PoinLogRow
                  key={log.id}
                  log={log}
                  institusiId={institusiId}
                />
              ))}
            </div>
            {poinLog.length > 3 && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="mt-3 text-xs text-forest-700 hover:text-forest-800 underline underline-offset-4"
              >
                {showAll
                  ? 'Tampilkan sedikit'
                  : `Tampilkan semua (${poinLog.length})`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function PoinLogRow({
  log,
  institusiId,
}: {
  log: PoinLogEntry
  institusiId: number
}) {
  const [isPending, startTransition] = useTransition()
  const isPositif = log.nilai_perubahan > 0

  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`font-display text-base ${
              isPositif ? 'text-success-500' : 'text-error-500'
            }`}
          >
            {isPositif ? '+' : ''}
            {log.nilai_perubahan}
          </span>
          <span className="text-xs text-ink-700">
            {poinJenisLabel[log.jenis]}
          </span>
        </div>
        {log.keterangan && (
          <div className="text-xs text-ink-500 italic mt-0.5">
            {log.keterangan}
          </div>
        )}
        <div className="text-[10px] text-ink-400 mt-0.5">
          {formatTanggal(log.tanggal)}
          {log.profiles?.nama && ` · ${log.profiles.nama}`}
        </div>
      </div>
      <button
        onClick={() => {
          if (confirm('Batalkan aksi ini?')) {
            startTransition(async () => {
              await deletePoinLog(institusiId, log.id)
            })
          }
        }}
        disabled={isPending}
        className="text-[10px] text-error-500 hover:underline disabled:opacity-50"
      >
        Batal
      </button>
    </div>
  )
}

function ProgresForm({
  santriId,
  kategoriId,
  kategoriNama,
  isPondok,
  customFields,
  institusiId,
  isAdmin,
  tanggalTerisi,
  bukaOpsi = false,
}: {
  santriId: string
  kategoriId: number
  kategoriNama: string
  isPondok: boolean
  customFields: CustomField[]
  institusiId: number
  isAdmin: boolean
  // tanggal yang sudah punya setoran di kategori ini (format YYYY-MM-DD)
  tanggalTerisi: string[]
  /** true = bagian "Opsi lain" (tanggal) langsung terbuka. */
  bukaOpsi?: boolean
}) {
  const istilah = useIstilah()
  const { nilaiOptions } = istilah
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [tanggal, setTanggal] = useState(today())

  // Satu setoran per santri per kategori per hari (dijaga unique index di DB).
  // Dicegah dari sini biar user tidak menekan tombol lalu baru ditolak.
  const sudahAda = tanggalTerisi.includes(tanggal)

  const progresType: ProgresType = getProgresType(kategoriNama)
  // Di Pondok, sembunyikan Nilai & Kelancaran KECUALI untuk kategori
  // Tahfiz/Murojaah/Ziyadah. Di RA & TPQ tidak berubah (tetap tampil).
  const sembunyikanNilaiKelancaran =
    isPondok && !kategoriPakaiNilaiKelancaran(kategoriNama)

  const hariIniTeks = tanggal === today() ? 'hari ini' : tanggal

  return (
    <form
      key={formKey}
      action={(fd) => {
        if (sudahAda) return
        startTransition(async () => {
          setError(null)
          setSuccess(false)
          fd.append('kategori_id', String(kategoriId))
          const result = await createProgres(institusiId, santriId, fd)
          if (result?.error) setError(result.error)
          else {
            setSuccess(true)
            setFormKey((k) => k + 1)
            setTimeout(() => setSuccess(false), 3000)
          }
        })
      }}
      className="bg-cream-50 border border-forest-700/30 rounded-2xl p-4 sm:p-6 space-y-5"
    >
      {/* Langkah 1: kehadiran */}
      <Langkah no={1} judul="Kehadiran" petunjuk="Pilih Hadir atau Tidak hadir.">
      {progresType !== 'kitab' && (
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-2">
            Hadir hari ini?
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'false', label: 'Hadir' },
              { value: 'true', label: 'Tidak hadir' },
            ].map((k) => (
              <label key={k.value} className="cursor-pointer inline-flex">
                <input
                  type="radio"
                  name="absen"
                  value={k.value}
                  className="peer sr-only"
                  defaultChecked={k.value === 'false'}
                />
                <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                  {k.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      {progresType === 'kitab' && (
        <>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              Hadir di kajian ini?
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'true', label: 'Hadir' },
                { value: 'false', label: 'Tidak hadir' },
              ].map((k) => (
                <label key={k.value} className="cursor-pointer inline-flex">
                  <input
                    type="radio"
                    name="absen"
                    value={k.value === 'true' ? 'false' : 'true'}
                    className="peer sr-only"
                    defaultChecked={k.value === 'true'}
                  />
                  <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                    {k.label}
                  </span>
                </label>
              ))}
            </div>
          </div>

        </>
      )}
      </Langkah>

      {/* Langkah 2: apa yang disetor */}
      {(progresType === 'tahfiz' || progresType === 'kitab' || progresType === 'iqro') && (
        <Langkah
          no={2}
          judul={progresType === 'tahfiz' ? 'Hafalan yang disetor' : progresType === 'kitab' ? 'Materi kitab' : 'Bacaan Iqro'}
          petunjuk={
            progresType === 'tahfiz'
              ? 'Tulis surah dan nomor ayat dari awal sampai akhir setoran.'
              : progresType === 'kitab'
              ? 'Tulis nama kitab, bab, dan halaman yang dibaca.'
              : 'Tulis jilid dan halaman terakhir yang dibaca.'
          }
        >
          <div className="space-y-4">
        {progresType === 'tahfiz' && (
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Jenis kegiatan
            </label>
            <select
              name="jenis_setoran"
              defaultValue="hafalan_baru"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            >
              {jenisSetoranOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
      {progresType === 'tahfiz' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Surah mulai
            </label>
            <input
              name="surah_mulai"
              placeholder="Al-Baqarah"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Ayat mulai
            </label>
            <input
              name="ayat_mulai"
              type="number"
              min="1"
              placeholder="255"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Surah selesai
            </label>
            <input
              name="surah_selesai"
              placeholder="Al-Baqarah"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Ayat selesai
            </label>
            <input
              name="ayat_selesai"
              type="number"
              min="1"
              placeholder="286"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
        </div>
      )}
      {progresType === 'kitab' && (
        <>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Nama kitab
              </label>
              <input
                name="kitab_nama"
                placeholder="Fathul Qorib"
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Bab
              </label>
              <input
                name="bab"
                placeholder="Bab shalat jamaah"
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Halaman mulai
              </label>
              <input
                name="halaman_mulai"
                type="number"
                min="1"
                placeholder="24"
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Halaman selesai
              </label>
              <input
                name="halaman_selesai"
                type="number"
                min="1"
                placeholder="31"
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
          </div>

        </>
      )}
      {progresType === 'iqro' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Jilid
            </label>
            <input
              name="iqro_jilid"
              type="number"
              min="1"
              max="6"
              placeholder="3"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Halaman
            </label>
            <input
              name="iqro_halaman"
              type="number"
              min="1"
              placeholder="12"
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
        </div>
      )}
          </div>
        </Langkah>
      )}

      {/* Langkah 3: hasil */}
      {(progresType === 'kitab' || !sembunyikanNilaiKelancaran) && (
        <Langkah
          no={progresType === 'tahfiz' || progresType === 'kitab' || progresType === 'iqro' ? 3 : 2}
          judul="Hasil"
          petunjuk="Pilih yang paling sesuai. Pilihan tengah sudah terpilih otomatis."
        >
          <div className="space-y-4">
      {progresType !== 'kitab' && !sembunyikanNilaiKelancaran && (
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-2">
            Kelancaran
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'true', label: 'Lancar' },
              { value: 'false', label: 'Tidak lancar' },
            ].map((k) => (
              <label key={k.value} className="cursor-pointer inline-flex">
                <input
                  type="radio"
                  name="lancar"
                  value={k.value}
                  className="peer sr-only"
                  defaultChecked={k.value === 'true'}
                />
                <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                  {k.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      {!sembunyikanNilaiKelancaran && (
      <div>
        <label className="block text-sm font-medium text-ink-700 mb-2">
          Nilai
        </label>
        <div className="flex flex-wrap gap-2">
          {nilaiOptions.map((k) => (
            <label key={k.value} className="cursor-pointer inline-flex">
              <input
                type="radio"
                name="kualitas"
                value={k.value}
                className="peer sr-only"
                defaultChecked={k.value === 'sedang'}
              />
              <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                {k.label}
              </span>
            </label>
          ))}
        </div>
      </div>
      )}
      {progresType === 'kitab' && (
        <>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Kendala
            </label>
            <textarea
              name="kendala"
              rows={2}
              placeholder="Kendala yang dihadapi santri..."
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              Materi tersampaikan?
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'true', label: 'Ya, tersampaikan' },
                { value: 'false', label: 'Tidak' },
              ].map((k) => (
                <label key={k.value} className="cursor-pointer inline-flex">
                  <input
                    type="radio"
                    name="tersampaikan"
                    value={k.value}
                    className="peer sr-only"
                    defaultChecked={k.value === 'true'}
                  />
                  <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                    {k.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}
          </div>
        </Langkah>
      )}

      {/* CUSTOM FIELDS dari admin */}
      {customFields.length > 0 && (
        <div className="pt-4 border-t border-line/60 space-y-4">
          <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-copper-600">
            Field khusus (diatur admin)
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {customFields.map((f) => (
              <CustomFieldInput key={f.key} field={f} />
            ))}
          </div>
        </div>
      )}

      {/* Opsi lain: jarang dipakai, jadi disembunyikan dulu */}
      <details open={bukaOpsi || undefined} className="group rounded-xl border border-line bg-white/60">
        <summary className="cursor-pointer select-none list-none min-h-[44px] px-4 flex items-center justify-between gap-3 text-sm font-medium text-ink-700">
          <span>
            Opsi lain <span className="font-normal text-ink-500">(tanggal: {hariIniTeks}, catatan)</span>
          </span>
          <span className="text-ink-500 transition group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <div className="px-4 pb-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Tanggal setoran
            </label>
            <input
              name="tanggal"
              type="date"
              required
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
            <p className="mt-1 text-xs text-ink-500">Biarkan saja kalau setorannya hari ini.</p>
          </div>
      <div>
        <label className="block text-sm font-medium text-ink-700 mb-1.5">
          Catatan (boleh dikosongkan)
        </label>
        <textarea
          name="catatan"
          rows={2}
          placeholder="Misal: perlu diulang besok"
          className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15 resize-none"
        />
      </div>

        </div>
      </details>

      {error && (
        <div className="p-3 bg-error-50 border border-error-500/30 rounded-lg text-sm text-error-500">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-success-500/10 border border-success-500/30 rounded-lg text-sm text-success-500">
          ✓ Setoran tersimpan
        </div>
      )}

      {sudahAda && (
        <div className="p-3 bg-copper-500/10 border border-copper-500/30 rounded-lg text-sm text-copper-600">
          Tanggal ini sudah punya setoran di kategori{' '}
          <span className="font-medium">{kategoriNama}</span>. Satu{' '}
          {istilah.murid} cuma bisa satu setoran per hari per kategori — ubah
          lewat tombol{' '}
          <span className="font-medium">Edit</span> di Riwayat setoran di bawah,
          atau pilih tanggal lain.
        </div>
      )}

      {/* Tombol simpan: menempel di bawah layar HP supaya selalu terlihat */}
      <div
        className={`${sudahAda ? '' : 'sticky bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+8px)] md:static'} z-10 -mx-1 px-1 pt-2 bg-gradient-to-t from-cream-50 via-cream-50 to-transparent`}
      >
        <button
          type="submit"
          disabled={isPending || sudahAda}
          className="w-full min-h-[52px] bg-forest-700 hover:bg-forest-800 disabled:opacity-50 disabled:cursor-not-allowed text-cream-50 text-base font-semibold px-5 rounded-xl shadow-md transition"
        >
          {isPending
            ? 'Menyimpan...'
            : sudahAda
            ? 'Sudah ada setoran di tanggal ini'
            : '✓ Simpan setoran'}
        </button>
      </div>
    </form>
  )
}

/** Satu langkah bernomor di form setoran (hanya tampilan). */
function Langkah({
  no,
  judul,
  petunjuk,
  children,
}: {
  no: number
  judul: string
  petunjuk?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="shrink-0 w-8 h-8 rounded-full bg-forest-700 text-cream-50 text-sm font-semibold grid place-items-center">
          {no}
        </span>
        <div>
          <h3 className="text-base font-semibold text-forest-800 leading-tight">{judul}</h3>
          {petunjuk && <p className="text-sm text-ink-500 mt-0.5">{petunjuk}</p>}
        </div>
      </div>
      <div className="sm:pl-11">{children}</div>
    </section>
  )
}

function ProgresCard({
  progres,
  progresType,
  customFields,
  institusiId,
  isAdmin,
}: {
  progres: Progres
  progresType: ProgresType
  customFields: CustomField[]
  institusiId: number
  isAdmin: boolean
}) {
  const { nilaiLabel } = useIstilah()
  const kualitasLabel = { ...kualitasBase, ...nilaiLabel }
  const [isPending, startTransition] = useTransition()
  const [isEditing, setIsEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isEditing) {
    return (
      <ProgresEditForm
        progres={progres}
        progresType={progresType}
        customFields={customFields}
        institusiId={institusiId}
        onCancel={() => {
          setIsEditing(false)
          setError(null)
        }}
        onSuccess={() => {
          setIsEditing(false)
          setError(null)
        }}
        onError={(msg) => setError(msg)}
      />
    )
  }

  const summary: string[] = []
  if (progresType === 'tahfiz') {
    if (progres.jenis_setoran) {
      summary.push(
        jenisSetoranLabel[progres.jenis_setoran] ?? progres.jenis_setoran
      )
    }
    if (progres.surah_mulai || progres.surah_selesai) {
      const mulai = [progres.surah_mulai, progres.ayat_mulai]
        .filter(Boolean)
        .join(' : ')
      const selesai = [progres.surah_selesai, progres.ayat_selesai]
        .filter(Boolean)
        .join(' : ')
      summary.push(`${mulai || '?'} → ${selesai || '?'}`)
    }
  } else if (progresType === 'kitab') {
    if (progres.kitab_nama) summary.push(progres.kitab_nama)
    if (progres.bab) summary.push(progres.bab)
    if (progres.halaman_mulai || progres.halaman_selesai) {
      summary.push(
        `Hal ${progres.halaman_mulai ?? '?'}–${progres.halaman_selesai ?? '?'}`
      )
    }
  } else if (progresType === 'iqro') {
    if (progres.iqro_jilid) summary.push(`Jilid ${progres.iqro_jilid}`)
    if (progres.iqro_halaman) summary.push(`Hal ${progres.iqro_halaman}`)
  }

  const nilaiVariant = getNilaiVariant(progres.kualitas)
  const nilaiClass =
    nilaiVariant === 'success'
      ? 'bg-success-500/10 text-success-500 border-success-500/30'
      : nilaiVariant === 'error'
      ? 'bg-error-500/10 text-error-500 border-error-500/30'
      : nilaiVariant === 'copper'
      ? 'bg-copper-500/10 text-copper-600 border-copper-500/30'
      : 'bg-cream-100 text-ink-500 border-line'

  return (
    <div className="bg-cream-50 border border-line rounded-xl p-5">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <div className="text-sm font-medium text-forest-800">
              {formatTanggal(progres.tanggal)}
            </div>
            {progres.kualitas && (
              <span
                className={`text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border ${nilaiClass}`}
              >
                {kualitasLabel[progres.kualitas] ?? progres.kualitas}
              </span>
            )}
            {progresType !== 'kitab' && progres.lancar !== null && (
              <span
                className={`text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border ${
                  progres.lancar
                    ? 'bg-success-500/10 text-success-500 border-success-500/30'
                    : 'bg-error-500/10 text-error-500 border-error-500/30'
                }`}
              >
                {progres.lancar ? 'Lancar' : 'Tidak lancar'}
              </span>
            )}
            {progres.absen !== null && (
              <span
                className={`text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border ${
                  progres.absen === false
                    ? 'bg-success-500/10 text-success-500 border-success-500/30'
                    : 'bg-error-500/10 text-error-500 border-error-500/30'
                }`}
              >
                {progres.absen === false ? 'Hadir' : 'Tidak hadir'}
              </span>
            )}
            {progresType === 'kitab' && progres.tersampaikan !== null && (
              <span
                className={`text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded border ${
                  progres.tersampaikan
                    ? 'bg-success-500/10 text-success-500 border-success-500/30'
                    : 'bg-copper-500/10 text-copper-600 border-copper-500/30'
                }`}
              >
                {progres.tersampaikan ? 'Tersampaikan' : 'Belum sampai'}
              </span>
            )}
          </div>
          {summary.length > 0 && (
            <div className="text-sm text-ink-700 mb-1">
              {summary.join(' · ')}
            </div>
          )}
          {progres.kendala && (
            <div className="text-sm text-ink-500 mt-2">
              <span className="text-ink-400 text-xs">Kendala: </span>
              {progres.kendala}
            </div>
          )}
          {customFields.length > 0 && progres.custom_values && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5">
              {customFields.map((f) => {
                const val = progres.custom_values?.[f.key]
                if (val === null || val === undefined || val === '') return null
                return (
                  <div key={f.key} className="text-xs">
                    <span className="text-ink-400">{f.label}: </span>
                    <span className="text-ink-700">{String(val)}</span>
                  </div>
                )
              })}
            </div>
          )}
          {progres.catatan && (
            <div className="text-sm text-ink-500 italic mt-2">
              {progres.catatan}
            </div>
          )}
          {isAdmin && progres.profiles?.nama && (
            <div className="text-xs text-ink-400 mt-2">
              Diinput oleh {progres.profiles.nama}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <button
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-lg border border-forest-700/40 text-sm font-medium text-forest-700 hover:bg-forest-700 hover:text-cream-50 transition"
          >
            Edit
          </button>
          <button
            onClick={() => {
              if (confirm('Hapus setoran ini?')) {
                startTransition(async () => {
                  await deleteProgres(institusiId, progres.id)
                })
              }
            }}
            disabled={isPending}
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-lg border border-error-500/40 text-sm font-medium text-error-500 hover:bg-error-50 disabled:opacity-50 transition"
          >
            Hapus
          </button>
        </div>
      </div>
      {error && (
        <div className="mt-2 p-2 bg-error-50 border border-error-500/30 rounded-lg text-xs text-error-500">
          {error}
        </div>
      )}
    </div>
  )
}

function ProgresEditForm({
  progres,
  progresType,
  customFields,
  institusiId,
  onCancel,
  onSuccess,
  onError,
}: {
  progres: Progres
  progresType: ProgresType
  customFields: CustomField[]
  institusiId: number
  onCancel: () => void
  onSuccess: () => void
  onError: (msg: string) => void
}) {
  const { nilaiOptions } = useIstilah()
  const [isPending, startTransition] = useTransition()

  return (
    <form
      action={(fd) => {
        startTransition(async () => {
          const result = await updateProgres(institusiId, progres.id, fd)
          if (result?.error) onError(result.error)
          else onSuccess()
        })
      }}
      className="bg-cream-50 border border-forest-700/50 rounded-xl p-5 space-y-4"
    >
      <div className="flex items-center justify-between mb-1">
        <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-copper-600">
          Edit setoran
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-ink-500 hover:text-ink-900"
        >
          Batal
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-1.5">
            Tanggal
          </label>
          <input
            name="tanggal"
            type="date"
            required
            defaultValue={progres.tanggal.split('T')[0]}
            className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
          />
        </div>
        {progresType === 'tahfiz' && (
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Jenis kegiatan
            </label>
            <select
              name="jenis_setoran"
              defaultValue={progres.jenis_setoran ?? 'hafalan_baru'}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            >
              {jenisSetoranOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {progresType === 'tahfiz' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Surah mulai
            </label>
            <input
              name="surah_mulai"
              defaultValue={progres.surah_mulai ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Ayat mulai
            </label>
            <input
              name="ayat_mulai"
              type="number"
              min="1"
              defaultValue={progres.ayat_mulai ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Surah selesai
            </label>
            <input
              name="surah_selesai"
              defaultValue={progres.surah_selesai ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Ayat selesai
            </label>
            <input
              name="ayat_selesai"
              type="number"
              min="1"
              defaultValue={progres.ayat_selesai ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
        </div>
      )}

      {progresType === 'kitab' && (
        <>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              Absen
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'false', label: 'Hadir' },
                { value: 'true', label: 'Tidak hadir' },
              ].map((k) => (
                <label key={k.value} className="cursor-pointer inline-flex">
                  <input
                    type="radio"
                    name="absen"
                    value={k.value}
                    className="peer sr-only"
                    defaultChecked={
                      progres.absen === null
                        ? k.value === 'false'
                        : String(progres.absen) === k.value
                    }
                  />
                  <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                    {k.label}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Nama kitab
              </label>
              <input
                name="kitab_nama"
                defaultValue={progres.kitab_nama ?? ''}
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Bab
              </label>
              <input
                name="bab"
                defaultValue={progres.bab ?? ''}
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Halaman mulai
              </label>
              <input
                name="halaman_mulai"
                type="number"
                min="1"
                defaultValue={progres.halaman_mulai ?? ''}
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1.5">
                Halaman selesai
              </label>
              <input
                name="halaman_selesai"
                type="number"
                min="1"
                defaultValue={progres.halaman_selesai ?? ''}
                className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Kendala
            </label>
            <textarea
              name="kendala"
              rows={2}
              defaultValue={progres.kendala ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-700 mb-2">
              Materi tersampaikan?
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'true', label: 'Ya, tersampaikan' },
                { value: 'false', label: 'Tidak' },
              ].map((k) => (
                <label key={k.value} className="cursor-pointer inline-flex">
                  <input
                    type="radio"
                    name="tersampaikan"
                    value={k.value}
                    className="peer sr-only"
                    defaultChecked={
                      progres.tersampaikan === null
                        ? k.value === 'true'
                        : String(progres.tersampaikan) === k.value
                    }
                  />
                  <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                    {k.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      {progresType === 'iqro' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Jilid
            </label>
            <input
              name="iqro_jilid"
              type="number"
              min="1"
              max="6"
              defaultValue={progres.iqro_jilid ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1.5">
              Halaman
            </label>
            <input
              name="iqro_halaman"
              type="number"
              min="1"
              defaultValue={progres.iqro_halaman ?? ''}
              className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
            />
          </div>
        </div>
      )}

      {progresType !== 'kitab' && (
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-2">
            Kehadiran
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'false', label: 'Hadir' },
              { value: 'true', label: 'Tidak hadir' },
            ].map((k) => (
              <label key={k.value} className="cursor-pointer inline-flex">
                <input
                  type="radio"
                  name="absen"
                  value={k.value}
                  className="peer sr-only"
                  defaultChecked={
                    progres.absen === null
                      ? k.value === 'false'
                      : String(progres.absen) === k.value
                  }
                />
                <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                  {k.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {progresType !== 'kitab' && (
        <div>
          <label className="block text-sm font-medium text-ink-700 mb-2">
            Kelancaran
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'true', label: 'Lancar' },
              { value: 'false', label: 'Tidak lancar' },
            ].map((k) => (
              <label key={k.value} className="cursor-pointer inline-flex">
                <input
                  type="radio"
                  name="lancar"
                  value={k.value}
                  className="peer sr-only"
                  defaultChecked={
                    progres.lancar === null
                      ? k.value === 'true'
                      : String(progres.lancar) === k.value
                  }
                />
                <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                  {k.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-ink-700 mb-2">
          Nilai
        </label>
        <div className="flex flex-wrap gap-2">
          {nilaiOptions.map((k) => (
            <label key={k.value} className="cursor-pointer inline-flex">
              <input
                type="radio"
                name="kualitas"
                value={k.value}
                className="peer sr-only"
                defaultChecked={(progres.kualitas ?? 'sedang') === k.value}
              />
              <span className="inline-flex items-center justify-center min-h-[44px] px-5 border-2 border-line bg-white rounded-xl text-[15px] font-medium text-ink-700 peer-checked:bg-forest-700 peer-checked:text-cream-50 peer-checked:border-forest-700 peer-focus-visible:ring-2 peer-focus-visible:ring-copper-500 transition">
                {k.label}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* CUSTOM FIELDS dari admin (edit mode) */}
      {customFields.length > 0 && (
        <div className="pt-4 border-t border-line/60 space-y-4">
          <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-copper-600">
            Field khusus (diatur admin)
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {customFields.map((f) => (
              <CustomFieldInput
                key={f.key}
                field={f}
                defaultValue={progres.custom_values?.[f.key] ?? ''}
              />
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-ink-700 mb-1.5">
          Catatan / Keterangan (opsional)
        </label>
        <textarea
          name="catatan"
          rows={2}
          defaultValue={progres.catatan ?? ''}
          className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15 resize-none"
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className="bg-forest-700 hover:bg-forest-800 disabled:opacity-50 text-cream-50 text-sm font-medium px-5 py-2 rounded-lg transition"
        >
          {isPending ? 'Menyimpan...' : 'Simpan perubahan'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-ink-500 hover:text-ink-900"
        >
          Batal
        </button>
      </div>
    </form>
  )
}

// ============================================================
// CustomFieldInput — render input berdasarkan type field
// ============================================================

function CustomFieldInput({
  field,
  defaultValue,
}: {
  field: CustomField
  defaultValue?: string | number | null
}) {
  const dv = defaultValue ?? ''
  const name = `custom_${field.key}`

  if (field.type === 'select') {
    return (
      <div>
        <label className="block text-sm font-medium text-ink-700 mb-1.5">
          {field.label}
        </label>
        <select
          name={name}
          defaultValue={String(dv)}
          className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
        >
          <option value="">— Pilih —</option>
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    )
  }

  return (
    <div>
      <label className="block text-sm font-medium text-ink-700 mb-1.5">
        {field.label}
      </label>
      <input
        name={name}
        type={field.type === 'number' ? 'number' : 'text'}
        defaultValue={String(dv)}
        className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-line rounded-xl text-base focus:outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-700/15"
      />
    </div>
  )
}