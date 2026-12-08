// ============================================================
// FILE: lib/rapor/hitung.ts
//
// Logika hitung rapor yang murni (tanpa database), supaya mudah
// diuji dan dipakai bersama oleh server action, editor, dan cetak.
//
// PRINSIP: tidak ada angka karangan. Kalau datanya tidak ada,
// hasilnya null dan sel tetap kosong.
// ============================================================

import type { BarisRapor, SumberMapping, TingkatPredikat } from './template'

export type SelNilai = {
  nilai_otomatis: number | null
  nilai_manual: number | null
}

/** Nilai yang dipakai: manual kalau ada, kalau tidak otomatis. */
export function nilaiEfektif(sel: SelNilai | undefined | null): number | null {
  if (!sel) return null
  if (sel.nilai_manual !== null && sel.nilai_manual !== undefined) return Number(sel.nilai_manual)
  if (sel.nilai_otomatis !== null && sel.nilai_otomatis !== undefined) return Number(sel.nilai_otomatis)
  return null
}

export function cariPredikat(nilai: number | null, skala: TingkatPredikat[]): TingkatPredikat | null {
  if (nilai === null || Number.isNaN(nilai)) return null
  const urut = [...skala].sort((a, b) => b.min - a.min)
  return urut.find((t) => nilai >= t.min) ?? null
}

export function teksCapaian(t: TingkatPredikat | null): string {
  if (!t) return ''
  return (t.capaian ?? '{predikat}').replaceAll('{predikat}', t.label)
}

/** Format angka rapor: bilangan bulat tanpa desimal, selain itu maks 2 desimal dengan koma (88,5). */
export function formatNilai(n: number | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  if (Number.isInteger(n)) return String(n)
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
}

// ---------- Tarik nilai kajian ----------
export type ProgresNilai = {
  kategori_id: number
  tanggal: string
  absen: boolean | null
  custom_values: Record<string, string | number | null> | null
}

/**
 * Rata-rata semua nilai angka dari kategori yang di-mapping ke satu baris,
 * dalam rentang tanggal [mulai, selesai]. Setoran yang ditandai absen
 * dilewati. Hasil dibulatkan ke bilangan bulat terdekat.
 */
export function rataRataKajian(
  progres: ProgresNilai[],
  sumber: SumberMapping[],
  mulai: string,
  selesai: string
): { nilai: number | null; jumlahData: number } {
  if (!sumber.length) return { nilai: null, jumlahData: 0 }
  const angka: number[] = []
  for (const p of progres) {
    if (p.absen) continue
    if (p.tanggal < mulai || p.tanggal > selesai) continue
    for (const s of sumber) {
      if (s.kategoriId !== p.kategori_id) continue
      const raw = p.custom_values?.[s.fieldKey]
      if (raw === null || raw === undefined || raw === '') continue
      const n = Number(raw)
      if (!Number.isNaN(n)) angka.push(n)
    }
  }
  if (!angka.length) return { nilai: null, jumlahData: 0 }
  const rata = angka.reduce((a, b) => a + b, 0) / angka.length
  return { nilai: Math.round(rata), jumlahData: angka.length }
}

// ---------- Ketidakhadiran ----------
export type KehadiranRow = { tanggal: string; status: string }

export function hitungAbsensi(rows: KehadiranRow[], mulai: string, selesai: string) {
  const out = { sakit: 0, izin: 0, alpha: 0, jumlahData: 0 }
  for (const r of rows) {
    if (r.tanggal < mulai || r.tanggal > selesai) continue
    out.jumlahData++
    if (r.status === 'sakit') out.sakit++
    else if (r.status === 'izin') out.izin++
    else if (r.status === 'alpha') out.alpha++
  }
  return out
}

// ---------- Kehadiran per mapel ----------
/** Kolom rapor_nilai untuk rekap hadir per mapel (baris_key = mapel). */
export const KOLOM_ABSEN = ['hadir', 'sakit', 'izin', 'alpha'] as const
export type KolomAbsen = (typeof KOLOM_ABSEN)[number]

export type AbsenMapelRow = { baris_key: string; tanggal: string; status: string }

/**
 * Rekap per mapel dalam rentang [mulai, selesai]. Mapel tanpa catatan
 * sama sekali tidak muncul di hasil (→ sel kosong, bukan 0 karangan).
 */
export function hitungAbsenMapel(rows: AbsenMapelRow[], mulai: string, selesai: string) {
  const out: Record<string, Record<KolomAbsen, number>> = {}
  for (const r of rows) {
    if (r.tanggal < mulai || r.tanggal > selesai) continue
    if (!(KOLOM_ABSEN as readonly string[]).includes(r.status)) continue
    const m = (out[r.baris_key] ??= { hadir: 0, sakit: 0, izin: 0, alpha: 0 })
    m[r.status as KolomAbsen]++
  }
  return out
}

// ---------- Hafalan ----------
export type ProgresHafalan = {
  tanggal: string
  jenis_setoran: string | null
  halaman_mulai: number | null
  halaman_selesai: number | null
}

/** Juz untuk halaman mushaf Madinah (604 hlm): juz 1 = hlm 1–21, lalu tiap 20 hlm. */
export function juzDariHalaman(h: number): number | null {
  if (!Number.isFinite(h) || h < 1 || h > 604) return null
  if (h <= 21) return 1
  return Math.min(30, Math.floor((h - 22) / 20) + 2)
}

/**
 * Grade hafalan dari setoran "hafalan baru" sampai tanggal batas:
 *  - total halaman = jumlah (halaman_selesai - halaman_mulai + 1)
 *  - Grade akhir   = floor(total/20) juz + sisa halaman (1 juz = 20 hlm,
 *                    sama dengan aturan di menu Target)
 *  - Lanjut ke     = halaman_selesai setoran terakhir + 1, dan juz-nya
 * Murojaah tidak dihitung. Kalau tidak ada data halaman → null.
 */
export function hitungHafalan(rows: ProgresHafalan[], sampai: string) {
  const baru = rows
    .filter((r) => (r.jenis_setoran ?? 'hafalan_baru') === 'hafalan_baru')
    .filter((r) => r.tanggal <= sampai)
    .filter((r) => r.halaman_mulai != null && r.halaman_selesai != null)
  if (!baru.length) return null
  let total = 0
  for (const r of baru) {
    const d = (r.halaman_selesai as number) - (r.halaman_mulai as number) + 1
    if (d > 0) total += d
  }
  const terakhir = [...baru].sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0)).at(-1)!
  const lanjutHalaman = (terakhir.halaman_selesai as number) + 1
  const lanjutJuz = juzDariHalaman(lanjutHalaman)
  return {
    juz: Math.floor(total / 20),
    halaman: total % 20,
    lanjutHalaman: lanjutJuz === null ? null : lanjutHalaman,
    lanjutJuz,
    jumlahData: baru.length,
  }
}

// ---------- Ringkasan Ma'had ----------
/** JUMLAH & RATA-RATA dinamis dari baris yang terisi saja. */
export function ringkasanNilai(nilai: (number | null)[]) {
  const terisi = nilai.filter((n): n is number => n !== null && !Number.isNaN(n))
  if (!terisi.length) return { jumlah: null, rata: null, terisi: 0 }
  const jumlah = terisi.reduce((a, b) => a + b, 0)
  return { jumlah, rata: Math.round((jumlah / terisi.length) * 100) / 100, terisi: terisi.length }
}

/** Peringkat berdasarkan rata-rata (tertinggi = 1, nilai sama = peringkat sama). */
export function hitungPeringkat(rataPerRapor: Record<string, number | null>): Record<string, number> {
  const ada = Object.entries(rataPerRapor).filter((e): e is [string, number] => e[1] !== null)
  ada.sort((a, b) => b[1] - a[1])
  const out: Record<string, number> = {}
  ada.forEach(([id, r], i) => {
    out[id] = i > 0 && ada[i - 1][1] === r ? out[ada[i - 1][0]] : i + 1
  })
  return out
}

// ---------- Saran mapping berdasarkan nama ----------
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9؀-ۿ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export type KategoriInfo = {
  id: number
  nama: string
  fields: { key: string; label: string; type: string }[]
}

/** Field angka yang paling mungkin berisi nilai (yang namanya mengandung "nilai" didahulukan). */
export function fieldNilai(k: KategoriInfo) {
  const angka = k.fields.filter((f) => f.type === 'number')
  return angka.find((f) => /nilai|skor|score/i.test(f.label + ' ' + f.key)) ?? angka[0] ?? null
}

/**
 * Saran awal: hubungkan baris ke kategori yang namanya cocok dengan
 * label atau kitab baris tsb, dan yang punya field angka.
 */
export function saranMapping(baris: BarisRapor[], kategori: KategoriInfo[]): Record<string, SumberMapping[]> {
  const out: Record<string, SumberMapping[]> = {}
  for (const b of baris) {
    const kunci = [b.label, b.kitab ?? '', b.labelArab ?? ''].map(norm).filter((s) => s.length >= 3)
    if (!kunci.length) continue
    const cocok: SumberMapping[] = []
    for (const k of kategori) {
      const f = fieldNilai(k)
      if (!f) continue
      const nk = norm(k.nama)
      if (nk.length < 3) continue
      if (kunci.some((x) => nk === x || nk.includes(x) || x.includes(nk))) {
        cocok.push({ kategoriId: k.id, fieldKey: f.key })
      }
    }
    if (cocok.length) out[b.key] = cocok
  }
  return out
}
