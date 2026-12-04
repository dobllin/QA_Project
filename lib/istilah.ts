// ============================================================
// FILE: lib/istilah.ts
//
// Satu sumber kebenaran untuk istilah yang beda-beda per jenis
// institusi (RA / TPQ / PONPES).
//
// KENAPA ADA FILE INI
// Di RA (Raudhatul Athfal) anak didik disebut "murid", bukan "santri".
// Penilaiannya juga pakai skala PAUD: Belum berkembang / Berkembang /
// Sangat berkembang. Tanpa file ini, teksnya harus di-hardcode di
// puluhan tempat dan gampang ketinggalan satu-dua.
//
// PENTING — YANG TIDAK BOLEH IKUT DIGANTI
// Kata "santri" juga dipakai sebagai:
//   - nama tabel Supabase          -> .from('santri')
//   - nama kolom                   -> santri_id
//   - segmen URL                   -> /institusi/[id]/santri
//   - nama variabel & tipe         -> santriList, type Santri
// Semua itu HARUS tetap "santri". File ini cuma untuk teks yang
// dilihat user di layar. Jangan sekali-kali find-replace global.
//
// CARA PAKAI
//   Server component : const istilah = getIstilah(institusi.jenis)
//   Client component : const istilah = useIstilah()   (dari istilah-context)
// ============================================================

export type NilaiOption = { value: string; label: string }

export type Istilah = {
  /** Kode jenis institusi apa adanya dari DB: 'RA' | 'TPQ' | 'PONPES' */
  jenis: string
  isRA: boolean
  isPondok: boolean

  /** Nama panjang jenis institusi, buat header sidebar. */
  jenisLabel: string

  // --- Sebutan anak didik, 3 bentuk kapitalisasi ---
  /** huruf kecil, dipakai di tengah kalimat: "Belum ada murid ..." */
  murid: string
  /** kapital di depan, dipakai di awal kalimat / judul kolom */
  Murid: string
  /** kapital semua, dipakai di eyebrow label kayak "MURID" */
  MURID: string

  // --- Label nilai setoran ---
  /** Opsi tombol Nilai di form setoran. `value` TIDAK berubah. */
  nilaiOptions: NilaiOption[]
  /** Map value -> label, buat nampilin nilai yang sudah tersimpan. */
  nilaiLabel: Record<string, string>

  // --- Aset ---
  /** Path logo di /public */
  logo: string
  logoAlt: string
}

export const JENIS_LABEL: Record<string, string> = {
  RA: 'Raudhatul Athfal',
  TPQ: 'Taman Pendidikan Quran',
  PONPES: 'Pondok Pesantren',
}

// Nilai standar (TPQ / Pondok).
const NILAI_UMUM: NilaiOption[] = [
  { value: 'kurang', label: 'Kurang' },
  { value: 'sedang', label: 'Sedang' },
  { value: 'sangat_bagus', label: 'Sangat bagus' },
]

// Nilai untuk RA, pakai istilah capaian perkembangan PAUD.
//
// CATATAN PENTING: `value` sengaja TETAP 'kurang' / 'sedang' /
// 'sangat_bagus'. Itu nilai yang sudah tersimpan di kolom `lancar`
// tabel progres. Yang berubah cuma label yang tampil di layar, jadi
// TIDAK perlu migrasi database dan data lama tetap kebaca.
const NILAI_RA: NilaiOption[] = [
  { value: 'kurang', label: 'Belum berkembang' },
  { value: 'sedang', label: 'Berkembang' },
  { value: 'sangat_bagus', label: 'Sangat berkembang' },
]

const toLabelMap = (opts: NilaiOption[]): Record<string, string> =>
  Object.fromEntries(opts.map((o) => [o.value, o.label]))

/**
 * Ambil istilah untuk satu institusi.
 *
 * @param jenis kolom `institusi.jenis` — 'RA' | 'TPQ' | 'PONPES'.
 *              Aman dipanggil dengan string kosong / null; jatuh ke
 *              istilah umum.
 */
export function getIstilah(jenis: string | null | undefined): Istilah {
  const kode = (jenis ?? '').toUpperCase()
  const isRA = kode === 'RA'
  const isPondok = kode === 'PONPES'
  const nilaiOptions = isRA ? NILAI_RA : NILAI_UMUM

  return {
    jenis: kode,
    isRA,
    isPondok,
    jenisLabel: JENIS_LABEL[kode] ?? (jenis || 'Institusi'),

    murid: isRA ? 'murid' : 'santri',
    Murid: isRA ? 'Murid' : 'Santri',
    MURID: isRA ? 'MURID' : 'SANTRI',

    nilaiOptions,
    nilaiLabel: toLabelMap(nilaiOptions),

    logo: isRA ? '/logo-ra.png' : '/logo-qa.jpg',
    logoAlt: isRA
      ? 'Logo Raudhatul Athfal Qurrota A\u2019yun'
      : 'Logo Pondok Pesantren Tahfiz Qurrota A\u2019yun',
  }
}

/** Istilah default, buat halaman yang tidak terikat satu institusi (super admin). */
export const ISTILAH_UMUM = getIstilah('')
