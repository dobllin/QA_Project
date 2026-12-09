// ============================================================
// FILE: lib/jadwal/inti.ts
//
// Tipe + fungsi MURNI jadwal madrasah (tanpa akses DB), dipakai
// server & client, dan dites di tests/jadwal.test.mjs.
//
// Isi CONTOH_* hanyalah isian awal saat admin menekan "Buat jadwal".
// Semuanya tersimpan di database dan bisa diedit/dihapus; tidak ada
// nama pengajar, jam, atau jenjang yang dibaca dari kode setelah itu.
// ============================================================

export type Kelompok = 'AKHWAT' | 'IKHWAN'
export const KELOMPOK: { value: Kelompok; label: string }[] = [
  { value: 'AKHWAT', label: 'Akhwat' },
  { value: 'IKHWAN', label: 'Ikhwan' },
]

export type TipeSlot = 'kegiatan_bersama' | 'per_jenjang' | 'istirahat'
export const TIPE_SLOT: { value: TipeSlot; label: string }[] = [
  { value: 'kegiatan_bersama', label: 'Kegiatan bersama' },
  { value: 'per_jenjang', label: 'Per jenjang' },
  { value: 'istirahat', label: 'Istirahat' },
]

/** 1 = Senin … 7 = Ahad. */
export const HARI = [
  { n: 1, nama: 'Senin', pendek: 'Sen' },
  { n: 2, nama: 'Selasa', pendek: 'Sel' },
  { n: 3, nama: 'Rabu', pendek: 'Rab' },
  { n: 4, nama: 'Kamis', pendek: 'Kam' },
  { n: 5, nama: "Jum'at", pendek: 'Jum' },
  { n: 6, nama: 'Sabtu', pendek: 'Sab' },
  { n: 7, nama: 'Ahad', pendek: 'Ahd' },
] as const
export const namaHari = (n: number) => HARI.find((h) => h.n === n)?.nama ?? `Hari ${n}`

/** Hari JS (0=Minggu) → 1..7 (Senin=1, Ahad=7). */
export const hariDariTanggal = (d: Date) => ((d.getDay() + 6) % 7) + 1

// ---------- Warna pengajar ----------
// Latar terang + garis + titik gelap. Teks sel selalu ink-900 di atas
// latar terang (kontras ≥ 7:1) dan nama pengajar selalu ditulis, jadi
// warna tidak pernah jadi satu-satunya penanda.
export const WARNA = [
  { key: 'hijau', nama: 'Hijau', bg: '#dff1e6', garis: '#5fb489', titik: '#11704a' },
  { key: 'biru', nama: 'Biru', bg: '#dde9f7', garis: '#6f9bd1', titik: '#1f5aa0' },
  { key: 'emas', nama: 'Emas', bg: '#f6ead0', garis: '#cfa64e', titik: '#8a6418' },
  { key: 'merah', nama: 'Merah', bg: '#f7e0dc', garis: '#d98a7e', titik: '#a44339' },
  { key: 'ungu', nama: 'Ungu', bg: '#ebe2f5', garis: '#a68bd0', titik: '#5b3c94' },
  { key: 'toska', nama: 'Toska', bg: '#d9f0ef', garis: '#5db3ae', titik: '#11706b' },
  { key: 'jingga', nama: 'Jingga', bg: '#fbe5d4', garis: '#e39a5f', titik: '#9a4a10' },
  { key: 'merahmuda', nama: 'Merah muda', bg: '#f8e0ec', garis: '#d886ae', titik: '#9b2c62' },
  { key: 'zaitun', nama: 'Zaitun', bg: '#ebeed6', garis: '#a7b05a', titik: '#5c6416' },
  { key: 'abu', nama: 'Abu', bg: '#e8e8e4', garis: '#a3a39a', titik: '#4a4a43' },
] as const
export type KunciWarna = (typeof WARNA)[number]['key']
export const warnaDari = (k: string | null | undefined) => WARNA.find((w) => w.key === k) ?? WARNA[0]
/** Warna berikutnya yang belum dipakai (untuk pengajar baru). */
export function warnaBerikut(dipakai: string[]) {
  const sisa = WARNA.find((w) => !dipakai.includes(w.key))
  return (sisa ?? WARNA[dipakai.length % WARNA.length]).key
}

// ---------- Waktu ----------
/** "07:30" / "07:30:00" / "07.30" → menit sejak 00:00. NaN bila tidak valid. */
export function keMenit(t: string): number {
  const m = /^(\d{1,2})[:.](\d{2})/.exec((t ?? '').trim())
  if (!m) return NaN
  const j = Number(m[1])
  const n = Number(m[2])
  if (j > 23 || n > 59) return NaN
  return j * 60 + n
}
const dua = (n: number) => String(n).padStart(2, '0')
/** Menit → "07.30" (gaya penulisan jadwal). */
export const labelJam = (menit: number) => `${dua(Math.floor(menit / 60))}.${dua(menit % 60)}`
/** Menit → "07:30" (nilai input type=time / kolom time). */
export const nilaiJam = (menit: number) => `${dua(Math.floor(menit / 60))}:${dua(menit % 60)}`
export const rentangJam = (mulai: string, selesai: string) => `${labelJam(keMenit(mulai))}–${labelJam(keMenit(selesai))}`
/** Durasi ringkas: "30 mnt", "1 jam", "1 j 15 mnt". */
export function labelDurasi(mulai: string, selesai: string) {
  const d = keMenit(selesai) - keMenit(mulai)
  if (!(d > 0)) return '–'
  const j = Math.floor(d / 60)
  const m = d % 60
  if (!j) return `${m} mnt`
  if (!m) return `${j} jam`
  return `${j} j ${m} mnt`
}
export const tumpang = (a1: number, a2: number, b1: number, b2: number) => a1 < b2 && b1 < a2

/** Tahun ajaran berjalan (mulai Juli): Des 2026 → "2026/2027". */
export function tahunAjaranSekarang(d = new Date()) {
  const y = d.getFullYear()
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}
/** "2026/2027" → "2025/2026". */
export function tahunAjaranSebelum(ta: string) {
  const m = /^(\d{4})\s*[/-]\s*(\d{4})$/.exec(ta.trim())
  return m ? `${Number(m[1]) - 1}/${Number(m[2]) - 1}` : null
}
export const taValid = (ta: string) => /^\d{4}\/\d{4}$/.test(ta) && Number(ta.slice(5)) === Number(ta.slice(0, 4)) + 1

// ---------- Aturan pertemuan mapel umum ----------
export type CekPertemuan = { ok: boolean; pesan: string | null }
export function cekPertemuan(jumlah: number, target: number): CekPertemuan {
  if (jumlah === target) return { ok: true, pesan: null }
  return {
    ok: false,
    pesan:
      jumlah < target
        ? `Baru ${jumlah} pertemuan per minggu, kurang dari aturan ${target}×.`
        : `${jumlah} pertemuan per minggu, lebih dari aturan ${target}×.`,
  }
}

// ---------- Bentrok pengajar ----------
export type Sesi = {
  kunci: string
  pengajarId: number
  hari: number
  mulai: string
  selesai: string
  label: string
  /** null = berlaku tiap minggu; "s-m" = hanya semester s minggu m. */
  minggu?: string | null
}
export type Bentrok = { a: Sesi; b: Sesi }

/**
 * Pasangan sesi dengan pengajar sama, hari sama, dan jam tumpang tindih.
 * Sesi mingguan tetap (minggu null) dibandingkan dengan semua; sesi milik
 * minggu tertentu hanya dibandingkan dengan minggu yang sama.
 */
export function cariBentrok(sesi: Sesi[]): Bentrok[] {
  const out: Bentrok[] = []
  const per = new Map<string, Sesi[]>()
  for (const s of sesi) {
    if (!s.pengajarId) continue
    const k = `${s.pengajarId}|${s.hari}`
    const arr = per.get(k) ?? []
    arr.push(s)
    per.set(k, arr)
  }
  for (const arr of per.values()) {
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = arr[i]
        const b = arr[j]
        if (a.kunci === b.kunci) continue
        if (a.minggu && b.minggu && a.minggu !== b.minggu) continue
        if (tumpang(keMenit(a.mulai), keMenit(a.selesai), keMenit(b.mulai), keMenit(b.selesai))) out.push({ a, b })
      }
    }
  }
  return out
}

// ---------- Rotasi mapel ----------
export type MapelRotasi = { id: number; pengajarId: number | null }
export type IsiPertemuan = { minggu: number; polaId: number; mapelId: number; pengajarId: number | null }

/**
 * Saran giliran mapel satu semester: pertemuan diisi berurutan
 * (round-robin) sehingga jumlah tampil tiap mapel selisih maksimal 1,
 * dan dalam satu minggu tidak ada mapel ganda selama jumlah mapel ≥
 * pertemuan per minggu. Pengajar = pengajar bawaan mapel.
 */
export function saranRotasi(mapel: MapelRotasi[], polaIds: number[], jumlahMinggu: number, mulaiDari = 0): IsiPertemuan[] {
  if (!mapel.length || !polaIds.length || jumlahMinggu < 1) return []
  const out: IsiPertemuan[] = []
  let i = mulaiDari
  for (let w = 1; w <= jumlahMinggu; w++) {
    for (const polaId of polaIds) {
      const m = mapel[i % mapel.length]
      out.push({ minggu: w, polaId, mapelId: m.id, pengajarId: m.pengajarId })
      i++
    }
  }
  return out
}

/** Berapa kali tiap mapel tampil. */
export function hitungTampil(isi: { mapelId: number | null }[], mapelIds: number[]) {
  const c = new Map<number, number>(mapelIds.map((id) => [id, 0]))
  for (const x of isi) if (x.mapelId !== null && c.has(x.mapelId)) c.set(x.mapelId, (c.get(x.mapelId) ?? 0) + 1)
  return c
}

/** Minggu ke- (1-based) sejak tanggal mulai semester; null bila belum mulai / tanpa tanggal. */
export function mingguKe(mulai: string | null, hariIni = new Date()): number | null {
  if (!mulai) return null
  const [y, m, d] = mulai.split('-').map(Number)
  if (!y || !m || !d) return null
  const awal = new Date(y, m - 1, d)
  // mundur ke Senin di minggu tanggal mulai
  awal.setDate(awal.getDate() - (hariDariTanggal(awal) - 1))
  const kini = new Date(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate())
  const selisih = Math.round((kini.getTime() - awal.getTime()) / 86400000)
  if (selisih < 0) return null
  return Math.floor(selisih / 7) + 1
}

/** Semester & minggu yang sedang berjalan untuk sebuah jadwal. */
export function posisiMinggu(
  j: { mulai_sem1: string | null; mulai_sem2: string | null },
  mingguPerSemester: number,
  hariIni = new Date()
): { semester: 1 | 2; minggu: number } | null {
  const m2 = mingguKe(j.mulai_sem2, hariIni)
  if (m2 !== null) return m2 <= mingguPerSemester ? { semester: 2, minggu: m2 } : null
  const m1 = mingguKe(j.mulai_sem1, hariIni)
  if (m1 !== null && m1 <= mingguPerSemester) return { semester: 1, minggu: m1 }
  return null
}

// ---------- Tanggal ISO (YYYY-MM-DD), dihitung tanpa zona waktu ----------
const isoKeUtc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const utcKeIso = (t: number) => new Date(t).toISOString().slice(0, 10)
export const isoValid = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && utcKeIso(isoKeUtc(iso)) === iso
export const tambahHari = (iso: string, n: number) => utcKeIso(isoKeUtc(iso) + n * 86400000)
/** 1..7 (Senin=1, Ahad=7). */
export const hariIso = (iso: string) => ((new Date(isoKeUtc(iso)).getUTCDay() + 6) % 7) + 1
export const seninIso = (iso: string) => tambahHari(iso, -(hariIso(iso) - 1))
/** Tanggal lokal perangkat → ISO. */
export const isoDari = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** "Senin, 14 Des 2026" (atau tanpa nama hari). */
export function labelTanggal(iso: string, denganHari = true) {
  const t = new Date(isoKeUtc(iso)).toLocaleDateString('id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return denganHari ? `${namaHari(hariIso(iso))}, ${t}` : t
}
/** Minggu ke- semester untuk tanggal ISO. */
export const mingguKeIso = (mulai: string | null, iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return mingguKe(mulai, new Date(y, m - 1, d))
}
/** Tanggal sebuah hari (1..7) di minggu yang memuat `iso`. */
export const tanggalHariDiMinggu = (iso: string, hari: number) => tambahHari(seninIso(iso), hari - 1)

// ---------- Isian awal (bisa diedit semua) ----------
export type ContohSlot = {
  tipe: TipeSlot
  mulai: string
  selesai: string
  judul: string
  hari: number[]
  /** Isi bersama khusus Sabtu (menimpa slot ini pada hari Sabtu). */
  sabtu?: string
}
const SEN_JUM = [1, 2, 3, 4, 5]
const SEN_SAB = [1, 2, 3, 4, 5, 6]
export const CONTOH_SLOT: ContohSlot[] = [
  { tipe: 'kegiatan_bersama', mulai: '07:00', selesai: '07:30', judul: 'Upacara / Doa & Dzikir', hari: SEN_SAB, sabtu: "Halaqoh Qur'an" },
  { tipe: 'per_jenjang', mulai: '07:30', selesai: '08:30', judul: '', hari: SEN_SAB, sabtu: "Halaqoh Qur'an" },
  { tipe: 'per_jenjang', mulai: '08:30', selesai: '09:30', judul: '', hari: SEN_SAB, sabtu: "Halaqoh Qur'an" },
  { tipe: 'istirahat', mulai: '09:30', selesai: '10:00', judul: 'Istirahat', hari: SEN_SAB },
  { tipe: 'kegiatan_bersama', mulai: '10:00', selesai: '10:30', judul: 'Kegiatan bersama', hari: SEN_SAB, sabtu: "Halaqoh Qur'an" },
  { tipe: 'kegiatan_bersama', mulai: '10:30', selesai: '11:30', judul: 'Tahfizh Murojaah / Ekskul / Public Speaking', hari: SEN_SAB, sabtu: "Halaqoh Qur'an" },
  { tipe: 'istirahat', mulai: '11:30', selesai: '12:45', judul: 'Istirahat, sholat dan makan', hari: SEN_SAB },
  { tipe: 'per_jenjang', mulai: '13:00', selesai: '14:00', judul: '', hari: SEN_JUM.concat(6), sabtu: 'Giat asrama' },
  { tipe: 'kegiatan_bersama', mulai: '14:00', selesai: '17:00', judul: 'Giat asrama', hari: SEN_SAB },
  { tipe: 'kegiatan_bersama', mulai: '17:00', selesai: '18:00', judul: 'Halaqoh Tahfizh', hari: SEN_SAB },
  { tipe: 'kegiatan_bersama', mulai: '18:00', selesai: '20:00', judul: 'Giat asrama', hari: SEN_SAB },
  { tipe: 'kegiatan_bersama', mulai: '20:00', selesai: '21:00', judul: 'Kitab malam', hari: SEN_SAB },
]
export const CONTOH_JENJANG = ['Wustha 1', 'Wustha 2', 'Ulya']
export const CONTOH_MAPEL_WUSTHA: { nama: string; grup: string }[] = [
  { nama: 'B. Indonesia', grup: '' },
  { nama: 'Matematika', grup: '' },
  { nama: 'PPKn', grup: '' },
  { nama: 'B. Inggris', grup: '' },
  { nama: 'IPA', grup: '' },
  { nama: 'IPS', grup: '' },
]
export const CONTOH_MAPEL_ULYA: { nama: string; grup: string }[] = [
  { nama: 'B. Indonesia', grup: '' },
  { nama: 'Matematika', grup: '' },
  { nama: 'PPKn', grup: '' },
  { nama: 'B. Inggris', grup: '' },
  { nama: 'Sejarah Indonesia', grup: '' },
  { nama: 'Kimia', grup: 'IPA' },
  { nama: 'Fisika', grup: 'IPA' },
  { nama: 'Biologi', grup: 'IPA' },
  { nama: 'Ekonomi', grup: 'IPS' },
  { nama: 'Sosiologi', grup: 'IPS' },
  { nama: 'Geografi', grup: 'IPS' },
]
export const contohMapelUntuk = (namaJenjang: string) =>
  /ulya|aliyah|sma/i.test(namaJenjang) ? CONTOH_MAPEL_ULYA : CONTOH_MAPEL_WUSTHA
/** Pola mapel umum awal. Akhwat: Senin & Kamis 13.00–14.00. Ikhwan: dipilih admin. */
export const CONTOH_POLA: Record<Kelompok, { hari: number; mulai: string; selesai: string }[]> = {
  AKHWAT: [
    { hari: 1, mulai: '13:00', selesai: '14:00' },
    { hari: 4, mulai: '13:00', selesai: '14:00' },
  ],
  IKHWAN: [],
}
export const CONTOH_PIC = ['Kurikulum', 'Ikhwan', 'Akhwat', 'Bahasa', 'Public Speaking'].map((peran) => ({ peran, nama: '' }))
export const CONTOH_CATATAN = [
  'Jadwal tidak boleh bentrok antar pengampu.',
  'Perubahan jadwal dikoordinasikan dengan penanggung jawab (PIC) madrasah.',
  'Santri hadir 5 menit sebelum jam belajar dimulai.',
  'Pengajar yang berhalangan wajib mencari badal dan mengabari PIC.',
]

export type Pic = { peran: string; nama: string }
export type Ekskul = { nama: string; hari: string; jam: string; pengajar: string }

/** Bersihkan blok pendukung dari JSON database (tahan data rusak). */
export function bacaPic(v: unknown): Pic[] {
  return Array.isArray(v)
    ? v
        .filter((x) => x && typeof x === 'object')
        .map((x) => ({ peran: String((x as Pic).peran ?? ''), nama: String((x as Pic).nama ?? '') }))
    : []
}
export function bacaEkskul(v: unknown): Ekskul[] {
  return Array.isArray(v)
    ? v
        .filter((x) => x && typeof x === 'object')
        .map((x) => {
          const e = x as Ekskul
          return { nama: String(e.nama ?? ''), hari: String(e.hari ?? ''), jam: String(e.jam ?? ''), pengajar: String(e.pengajar ?? '') }
        })
    : []
}
export function bacaCatatan(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x ?? '')).filter((x) => x.trim()) : []
}

// ============================================================
// TABEL & AGENDA
// Menyusun data jadwal menjadi baris tabel (dengan rowspan/colspan)
// dan agenda harian. Fungsi MURNI: dipakai tampilan layar, cetak PDF,
// "Jadwal saya", dan dites di tests/jadwal.test.mjs.
//
// Aturan isi satu sel (slot × hari × jenjang):
//  1. Hari tidak termasuk slot.hari → "libur" (kosong abu).
//  2. Ada isi bersama hari itu (jadwal_sel jenjang_id null) → bersama,
//     menyatu ke semua jenjang (rowspan).
//  3. Slot kegiatan_bersama / istirahat → judul slot, menyatu.
//  4. Slot per_jenjang → isi sel jenjang; bila kosong tetapi ada pola
//     Mapel umum jenjang itu di jam ini → "Mapel umum" (+ mapel minggu ini).
//  5. Selain itu kosong (diisi admin).
// Sel bersama yang isinya sama di hari berurutan digabung (colspan).

export type Jenjang = { id: number; nama: string; kelas: string; urutan: number }
export type Pengajar = { id: number; userId: string | null; nama: string; warna: string; mapel: string }
export type Slot = { id: number; tipe: TipeSlot; mulai: string; selesai: string; judul: string; hari: number[]; urutan: number }
export type Sel = { id: number; slotId: number; hari: number; jenjangId: number | null; kegiatan: string; pengajarId: number | null }
export type Pola = { id: number; jenjangId: number; hari: number; mulai: string; selesai: string; urutan: number }
export type Mapel = { id: number; jenjangId: number; nama: string; grup: string; pengajarId: number | null; urutan: number }
export type Pertemuan = {
  id: number
  polaId: number
  jenjangId: number
  semester: number
  minggu: number
  mapelId: number | null
  pengajarId: number | null
}

/** Guru pengganti sementara untuk satu sesi pada satu tanggal. */
export type Badal = {
  id: number
  tanggal: string
  selId: number | null
  pertemuanId: number | null
  pengajarAsliId: number | null
  penggantiId: number
  alasan: string
}

export type JenisSel = 'bersama' | 'istirahat' | 'jenjang' | 'mapel_umum' | 'libur' | 'kosong'

export type IsiSel = {
  jenis: JenisSel
  teks: string
  pengajarId: number | null
  /** Pola mapel umum yang mengisi sel ini. */
  polaId?: number
  /** Ada baris jadwal_sel sendiri (bukan turunan judul/pola). */
  manual: boolean
  /** Sumber sesi (untuk badal). */
  selId?: number
  pertemuanId?: number
  /** Badal di minggu yang ditampilkan. */
  badal?: Badal
}

export type SelTabel = IsiSel & {
  hari: number
  /** null = sel bersama untuk semua jenjang di slot ini. */
  jenjangId: number | null
  colspan: number
  rowspan: number
  slotId: number
}

export type BarisTabel = {
  slot: Slot
  jenjang: Jenjang | null
  /** Baris pertama slot ini (kolom Jam & Durasi dirender dengan rowspan). */
  pertama: boolean
  jumlahBaris: number
  sel: SelTabel[]
}

export type DataJadwal = {
  slot: Slot[]
  jenjang: Jenjang[]
  sel: Sel[]
  pola: Pola[]
  /** Pertemuan minggu ini (untuk menampilkan mapel bergiliran). Opsional. */
  pertemuanMingguIni?: Pertemuan[]
  mapel?: Mapel[]
  /** Badal minggu yang ditampilkan. Opsional. */
  badal?: Badal[]
}

export const urutSlot = (a: Slot, b: Slot) => keMenit(a.mulai) - keMenit(b.mulai) || a.urutan - b.urutan || a.id - b.id

function indeksSel(sel: Sel[]) {
  const m = new Map<string, Sel>()
  for (const s of sel) m.set(`${s.slotId}|${s.hari}|${s.jenjangId ?? 'x'}`, s)
  return m
}

/** Isi satu sel (lihat aturan di kepala file). jenjangId null = baris bersama. */
export function isiSel(
  d: DataJadwal,
  slot: Slot,
  hari: number,
  jenjangId: number | null,
  idx = indeksSel(d.sel)
): IsiSel & { bersama: boolean } {
  if (!slot.hari.includes(hari)) return { jenis: 'libur', teks: '', pengajarId: null, manual: false, bersama: true }
  const b = idx.get(`${slot.id}|${hari}|x`)
  if (b) {
    return {
      jenis: slot.tipe === 'istirahat' ? 'istirahat' : 'bersama',
      teks: b.kegiatan || slot.judul,
      pengajarId: b.pengajarId,
      manual: true,
      bersama: true,
      selId: b.id,
      badal: d.badal?.find((x) => x.selId === b.id),
    }
  }
  if (slot.tipe !== 'per_jenjang') {
    return {
      jenis: slot.tipe === 'istirahat' ? 'istirahat' : 'bersama',
      teks: slot.judul,
      pengajarId: null,
      manual: false,
      bersama: true,
    }
  }
  if (jenjangId === null) return { jenis: 'kosong', teks: '', pengajarId: null, manual: false, bersama: false }
  const s = idx.get(`${slot.id}|${hari}|${jenjangId}`)
  if (s && (s.kegiatan || s.pengajarId)) {
    return {
      jenis: 'jenjang',
      teks: s.kegiatan,
      pengajarId: s.pengajarId,
      manual: true,
      bersama: false,
      selId: s.id,
      badal: d.badal?.find((x) => x.selId === s.id),
    }
  }
  const m1 = keMenit(slot.mulai)
  const m2 = keMenit(slot.selesai)
  const pola = d.pola.find(
    (p) => p.jenjangId === jenjangId && p.hari === hari && tumpang(m1, m2, keMenit(p.mulai), keMenit(p.selesai))
  )
  if (pola) {
    const pt = d.pertemuanMingguIni?.find((x) => x.polaId === pola.id)
    const mp = pt?.mapelId ? d.mapel?.find((m) => m.id === pt.mapelId) : undefined
    return {
      jenis: 'mapel_umum',
      teks: mp ? `Mapel umum: ${mp.nama}` : 'Mapel umum',
      pengajarId: pt?.pengajarId ?? mp?.pengajarId ?? null,
      polaId: pola.id,
      manual: false,
      bersama: false,
      pertemuanId: pt?.id,
      badal: pt ? d.badal?.find((x) => x.pertemuanId === pt.id) : undefined,
    }
  }
  return { jenis: 'kosong', teks: '', pengajarId: null, manual: false, bersama: false }
}

const samaIsi = (a: IsiSel, b: IsiSel) =>
  !a.badal &&
  !b.badal &&
  a.jenis === b.jenis && a.teks === b.teks && a.pengajarId === b.pengajarId && (a.jenis === 'bersama' || a.jenis === 'istirahat')

/** Susun baris tabel untuk hari & jenjang terpilih. */
export function susunTabel(d: DataJadwal, hariList: number[], jenjangList: Jenjang[]): BarisTabel[] {
  const idx = indeksSel(d.sel)
  const out: BarisTabel[] = []
  for (const slot of [...d.slot].sort(urutSlot)) {
    if (slot.tipe !== 'per_jenjang' || !jenjangList.length) {
      // satu baris, sel bersama digabung ke samping bila sama
      const sel: SelTabel[] = []
      for (const hari of hariList) {
        const isi = isiSel(d, slot, hari, null, idx)
        const prev = sel[sel.length - 1]
        if (prev && isi.jenis !== 'libur' && samaIsi(prev, isi)) {
          prev.colspan++
          continue
        }
        sel.push({ ...isi, hari, jenjangId: null, colspan: 1, rowspan: 1, slotId: slot.id })
      }
      out.push({ slot, jenjang: null, pertama: true, jumlahBaris: 1, sel })
      continue
    }
    const n = jenjangList.length
    // Hari yang terisi bersama → satu sel rowspan n di baris jenjang pertama.
    const isiBersama = new Map<number, ReturnType<typeof isiSel>>()
    for (const hari of hariList) {
      const isi = isiSel(d, slot, hari, null, idx)
      if (isi.jenis === 'libur' || isi.jenis === 'bersama' || isi.jenis === 'istirahat') isiBersama.set(hari, isi)
    }
    jenjangList.forEach((jj, r) => {
      const sel: SelTabel[] = []
      for (const hari of hariList) {
        const b = isiBersama.get(hari)
        if (b) {
          if (r > 0) continue
          const prev = sel[sel.length - 1]
          if (prev && prev.rowspan === n && b.jenis !== 'libur' && samaIsi(prev, b) && prev.hari + prev.colspan === hari) {
            prev.colspan++
            continue
          }
          sel.push({ ...b, hari, jenjangId: null, colspan: 1, rowspan: n, slotId: slot.id })
          continue
        }
        sel.push({ ...isiSel(d, slot, hari, jj.id, idx), hari, jenjangId: jj.id, colspan: 1, rowspan: 1, slotId: slot.id })
      }
      out.push({ slot, jenjang: jj, pertama: r === 0, jumlahBaris: n, sel })
    })
  }
  return out
}

export type ItemAgenda = {
  slot: Slot
  isi: IsiSel
  mulai: number
  selesai: number
}

/** Agenda satu hari untuk satu jenjang (tampilan HP). Slot libur tidak ikut. */
export function agendaHari(d: DataJadwal, hari: number, jenjangId: number | null): ItemAgenda[] {
  const idx = indeksSel(d.sel)
  const out: ItemAgenda[] = []
  for (const slot of [...d.slot].sort(urutSlot)) {
    const isi = isiSel(d, slot, hari, jenjangId, idx)
    if (isi.jenis === 'libur') continue
    out.push({ slot, isi, mulai: keMenit(slot.mulai), selesai: keMenit(slot.selesai) })
  }
  return out
}
