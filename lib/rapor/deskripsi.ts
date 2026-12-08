// ============================================================
// FILE: lib/rapor/deskripsi.ts
//
// Template deskripsi rapor (fungsi murni, aman di server & client).
//
// Kolom deskripsi per jenis rapor:
//   formal       → Capaian kompetensi  (rapor_nilai.keterangan_manual)
//   mahad        → Keterangan          (rapor_nilai.keterangan_manual)
//   perkembangan → Catatan khusus      (rapor_nilai.catatan)
//
// Teks yang tampil/dicetak, berurutan:
//   1. teks manual guru (kolom di atas), kalau ada
//   2. teks template (rapor_nilai.template_id) dengan placeholder diganti
//   3. teks otomatis lama dari predikat (formal/mahad), perilaku sebelumnya
//   4. kosong — tidak pernah dikarang
// ============================================================

// Tanpa import: file ini juga dijalankan langsung oleh `node --test`.
// (Sama dengan JenisDokumen di ./template.)
type JenisDokumen = 'perkembangan' | 'formal' | 'mahad'

export type TargetTemplate = 'capaian' | 'keterangan' | 'catatan' | 'semua'

export const TARGET_TEMPLATE: { value: TargetTemplate; label: string }[] = [
  { value: 'semua', label: 'Semua kolom deskripsi' },
  { value: 'capaian', label: 'Capaian kompetensi (rapor formal)' },
  { value: 'keterangan', label: "Keterangan (rapor Ma'had)" },
  { value: 'catatan', label: 'Catatan khusus (laporan perkembangan)' },
]

/** Kategori awal (saran di isian kategori; guru boleh menambah sendiri). */
export const KATEGORI_AWAL = ['Lancar', 'Cukup lancar', 'Kurang lancar', 'Perlu mengulang', 'Perlu pendampingan']

/** Template contoh (sama dengan isi awal di supabase/rapor-template.sql). */
export const TEMPLATE_CONTOH: { nama: string; kategori: string; teks: string }[] = [
  {
    nama: 'Lancar',
    kategori: 'Lancar',
    teks: 'Alhamdulillah, {nama} sudah lancar dalam {mapel}. Semoga terus istiqamah dan mempertahankan semangat belajarnya.',
  },
  {
    nama: 'Cukup lancar',
    kategori: 'Cukup lancar',
    teks: '{nama} cukup lancar dalam {mapel}. Dengan latihan yang rutin, insyaAllah hasilnya akan semakin baik.',
  },
  {
    nama: 'Kurang lancar',
    kategori: 'Kurang lancar',
    teks: '{nama} masih perlu meningkatkan kelancaran dalam {mapel}. Latihan rutin dengan bimbingan pengajar sangat dianjurkan.',
  },
  {
    nama: 'Perlu mengulang',
    kategori: 'Perlu mengulang',
    teks: '{nama} perlu mengulang beberapa materi {mapel} agar pemahamannya lebih kuat.',
  },
  {
    nama: 'Perlu pendampingan',
    kategori: 'Perlu pendampingan',
    teks: '{nama} memerlukan pendampingan lebih dalam {mapel}. Dukungan dan semangat dari orang tua di rumah sangat membantu.',
  },
]

export const PLACEHOLDER = ['nama', 'mapel', 'kitab', 'nilai', 'predikat', 'semester'] as const
export type Placeholder = (typeof PLACEHOLDER)[number]
export type KonteksDeskripsi = Partial<Record<Placeholder, string>>

/** Target template untuk jenis rapor tertentu. */
export function targetUntuk(jenis: JenisDokumen): Exclude<TargetTemplate, 'semua'> {
  return jenis === 'formal' ? 'capaian' : jenis === 'mahad' ? 'keterangan' : 'catatan'
}

/** Template boleh dipakai di jenis rapor ini? */
export function cocokTarget(target: string, jenis: JenisDokumen) {
  return target === 'semua' || target === targetUntuk(jenis)
}

/** Kolom rapor_nilai yang menyimpan teks manual untuk jenis rapor ini. */
export function kolomManual(jenis: JenisDokumen): 'keterangan_manual' | 'catatan' {
  return jenis === 'perkembangan' ? 'catatan' : 'keterangan_manual'
}

const POLA = /\{\s*([a-zA-Z_]+)\s*\}/g

/** Placeholder yang tidak dikenal di dalam teks (untuk validasi saat simpan). */
export function placeholderAsing(teks: string): string[] {
  const out = new Set<string>()
  for (const m of teks.matchAll(POLA)) {
    if (!(PLACEHOLDER as readonly string[]).includes(m[1].toLowerCase())) out.add(m[0])
  }
  return Array.from(out)
}

/**
 * Ganti placeholder dengan data santri. Nilai yang kosong menjadi teks
 * kosong; placeholder asing ikut dibuang, jadi hasil akhir dijamin tidak
 * memuat "{...}". Spasi ganda & spasi sebelum tanda baca dirapikan.
 */
export function isiPlaceholder(teks: string, ctx: KonteksDeskripsi): string {
  const ganti = teks.replace(POLA, (_, nama: string) => {
    const k = nama.toLowerCase() as Placeholder
    if (k === 'mapel') return ctx.mapel || ctx.kitab || ''
    if (k === 'kitab') return ctx.kitab || ctx.mapel || ''
    return (PLACEHOLDER as readonly string[]).includes(k) ? ctx[k] ?? '' : ''
  })
  return ganti
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .trim()
}

export type SelDeskripsi = {
  keterangan_manual?: string | null
  catatan?: string | null
  template_id?: number | null
  template_teks?: string | null
}

/** Teks manual guru di sel ini (string kosong = tidak ada). */
export function teksManual(s: SelDeskripsi | null | undefined, jenis: JenisDokumen): string {
  if (!s) return ''
  return (jenis === 'perkembangan' ? s.catatan : s.keterangan_manual)?.trim() ?? ''
}

/** Hasil template untuk sel ini (tanpa melihat teks manual). */
export function teksTemplate(s: SelDeskripsi | null | undefined, ctx: KonteksDeskripsi): string {
  return s?.template_teks ? isiPlaceholder(s.template_teks, ctx) : ''
}

/** Teks deskripsi final (yang tampil & dicetak). `otomatis` = teks lama dari predikat. */
export function teksDeskripsi(
  s: SelDeskripsi | null | undefined,
  jenis: JenisDokumen,
  ctx: KonteksDeskripsi,
  otomatis = ''
): string {
  return teksManual(s, jenis) || teksTemplate(s, ctx) || otomatis
}

/** Sumber teks yang sedang dipakai (untuk penanda di UI). */
export function sumberDeskripsi(s: SelDeskripsi | null | undefined, jenis: JenisDokumen) {
  const manual = !!teksManual(s, jenis)
  const template = !!s?.template_id
  return { manual, template, override: manual && template }
}

/** Teks semester untuk placeholder {semester}, mis. "Semester 1 (Ganjil) 2025/2026". */
export function teksSemester(p: { semester: number; tahun_ajaran: string }) {
  return `Semester ${p.semester} (${p.semester === 1 ? 'Ganjil' : 'Genap'}) ${p.tahun_ajaran}`
}

/** Angka rapor: bulat tanpa desimal, selain itu maks 2 desimal dengan koma (sama dengan formatNilai). */
function angka(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  if (Number.isInteger(n)) return String(n)
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
}

/** Susun konteks placeholder untuk satu baris rapor seorang santri. */
export function konteksBaris(a: {
  nama: string
  periode?: { semester: number; tahun_ajaran: string } | null
  label?: string | null
  kitab?: string | null
  nilai?: number | null
  predikat?: string | null
}): KonteksDeskripsi {
  return {
    nama: a.nama?.trim() ?? '',
    mapel: a.label?.trim() ?? '',
    kitab: a.kitab?.trim() ?? '',
    nilai: angka(a.nilai),
    predikat: a.predikat?.trim() ?? '',
    semester: a.periode ? teksSemester(a.periode) : '',
  }
}

// ---------- Saran template dari nilai ----------
export type BatasSaran = { min: number; kategori: string }

export const SARAN_DEFAULT: BatasSaran[] = [
  { min: 85, kategori: 'Lancar' },
  { min: 75, kategori: 'Cukup lancar' },
  { min: 65, kategori: 'Kurang lancar' },
  { min: 0, kategori: 'Perlu mengulang' },
]

/** Kategori saran untuk nilai (batas tertinggi yang terpenuhi). null bila tidak ada nilai. */
export function kategoriSaran(nilai: number | null | undefined, batas: BatasSaran[]): string | null {
  if (nilai === null || nilai === undefined || Number.isNaN(nilai)) return null
  const urut = [...batas].sort((a, b) => b.min - a.min)
  return urut.find((b) => nilai >= b.min)?.kategori ?? null
}

/** Kategori yang dianggap "nilai rendah" → kandidat ditandai di daftar kelas. */
export function kategoriRendah(kategori: string | null, batas: BatasSaran[]): boolean {
  if (!kategori) return false
  const urut = [...batas].sort((a, b) => b.min - a.min)
  const i = urut.findIndex((b) => b.kategori === kategori)
  // dua tingkat teratas = tidak rendah
  return i >= 2
}

/** Ringkasan "24 santri: 20 Lancar, 3 Kurang lancar, 1 tanpa template". */
export function ringkasKategori(kategoriPerSantri: (string | null)[], sebutan = 'santri'): string {
  const hitung = new Map<string, number>()
  let kosong = 0
  for (const k of kategoriPerSantri) {
    if (!k) kosong++
    else hitung.set(k, (hitung.get(k) ?? 0) + 1)
  }
  const bagian = Array.from(hitung.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${n} ${k}`)
  if (kosong) bagian.push(`${kosong} tanpa template`)
  return `${kategoriPerSantri.length} ${sebutan}${bagian.length ? ': ' + bagian.join(', ') : ''}`
}
