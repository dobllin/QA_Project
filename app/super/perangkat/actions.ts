'use server'

// ============================================================
// FILE: app/super/perangkat/actions.ts
//
// Semua panggilan ke Gemini dilakukan DI SERVER lewat file ini.
// Alasan:
//   1. API key TIDAK pernah keluar ke browser (baca dari env server).
//   2. Tiap request diverifikasi ulang: hanya super admin yang boleh.
//   3. Kalau gagal, fungsi ini MELEMPAR error (throw) — jadi UI bisa
//      bener-bener bedain "berhasil" vs "gagal" (beda dari versi lama
//      yang selalu balik string sukses walau error).
//
// ENV yang dibutuhkan (set di .env.local & Environment Variables Vercel):
//   GEMINI_API_KEY        -> wajib. Ambil di https://aistudio.google.com/apikey
//   GEMINI_API_KEY_2 … _5 -> opsional. Key cadangan (akun Google lain),
//                            dipakai otomatis kalau key utama habis/ditolak.
//   GEMINI_MODEL          -> opsional. Model yang dicoba paling awal.
// ============================================================

import { createClient } from '@/utils/supabase/server'

// ------------------------------------------------------------
// API KEY — bisa lebih dari satu (cadangan dari akun Google lain).
// Urutan: GEMINI_API_KEY, GEMINI_API_KEY_2 … GEMINI_API_KEY_5,
// lalu GEMINI_API_KEYS (dipisah koma). Key yang kuotanya habis (429)
// diistirahatkan sementara; key yang ditolak (400/401/403) diistirahatkan
// lebih lama. Permintaan otomatis pindah ke key berikutnya.
// ------------------------------------------------------------
function daftarKey(): string[] {
  const env = process.env
  const semua = [
    env.GEMINI_API_KEY,
    env.GEMINI_API_KEY_2,
    env.GEMINI_API_KEY_3,
    env.GEMINI_API_KEY_4,
    env.GEMINI_API_KEY_5,
    ...(env.GEMINI_API_KEYS ?? '').split(','),
  ]
    .map((k) => k?.trim())
    .filter((k): k is string => !!k)
  return Array.from(new Set(semua))
}

const ISTIRAHAT_KUOTA_MS = 10 * 60 * 1000 // key kena limit → lewati 10 menit
const ISTIRAHAT_INVALID_MS = 6 * 60 * 60 * 1000 // key ditolak → lewati 6 jam
const keyIstirahat = new Map<string, number>() // key -> boleh dipakai lagi setelah

// ------------------------------------------------------------
// PEMILIHAN MODEL — dibuat tahan lama.
//
// Nama model Gemini sering berganti / dipensiunkan Google. Supaya tidak
// perlu ubah kode tiap kali itu terjadi:
//   1. gemini-flash-latest (alias resmi Google yg selalu ikut versi terbaru)
//   2. Daftar model yang DITANYAKAN LANGSUNG ke Google (ListModels),
//      disaring: hanya "flash" teks yang bisa generateContent, lalu
//      diurutkan dari versi terbaru. Hasilnya di-cache 6 jam.
//   3. Daftar cadangan tertulis (dipakai kalau ListModels gagal).
// Model yang menjawab 404 ("tidak tersedia") dicatat & dilewati
// pada permintaan berikutnya.
// ------------------------------------------------------------
const MODEL_ALIAS = ['gemini-flash-latest']
const MODEL_CADANGAN = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
]

const CACHE_MS = 6 * 60 * 60 * 1000
// Semua cache dipisah per key, karena akses model tiap akun bisa beda.
const cacheModel = new Map<string, { list: string[]; at: number }>()
const modelDiblokir = new Map<string, number>() // `${key}|${model}` -> waktu 404
const modelTerakhirBerhasil = new Map<string, string>() // key -> model

// Skor urutan: alias -latest dulu, lalu versi tertinggi; non-lite di depan lite.
function skorModel(nama: string): number {
  const lite = nama.includes('lite') ? 1 : 0
  if (nama.endsWith('-latest')) return 10_000 - lite * 1_000
  const m = nama.match(/gemini-(\d+)(?:\.(\d+))?/)
  const versi = m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : 0
  return versi - lite * 50
}

async function cariModelTersedia(apiKey: string): Promise<string[]> {
  const c = cacheModel.get(apiKey)
  if (c && Date.now() - c.at < CACHE_MS) return c.list
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${apiKey}`,
      { signal: AbortSignal.timeout(10_000), cache: 'no-store' }
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      models?: { name?: string; supportedGenerationMethods?: string[] }[]
    }
    const list = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(
        (n) =>
          n.startsWith('gemini') &&
          n.includes('flash') &&
          // buang varian khusus (gambar, suara, live, dll) & preview/eksperimen
          !/(image|tts|audio|live|embed|preview|exp|robotics|computer|thinking)/.test(n)
      )
      .sort((a, b) => skorModel(b) - skorModel(a))
      .slice(0, 6)
    if (list.length) cacheModel.set(apiKey, { list, at: Date.now() })
    return list
  } catch {
    return []
  }
}

async function daftarModel(apiKey: string): Promise<string[]> {
  const ditemukan = await cariModelTersedia(apiKey)
  const semua = [
    modelTerakhirBerhasil.get(apiKey),
    process.env.GEMINI_MODEL,
    process.env.GEMINI_FALLBACK_MODEL,
    ...MODEL_ALIAS,
    ...ditemukan,
    ...MODEL_CADANGAN,
  ]
    .map((m) => m?.trim())
    .filter((m): m is string => !!m)
  const unik = Array.from(new Set(semua))
  // Lewati model yang baru-baru ini 404 (kecuali kalau semuanya kena).
  const aktif = unik.filter((m) => {
    const t = modelDiblokir.get(`${apiKey}|${m}`)
    return !t || Date.now() - t > CACHE_MS
  })
  return aktif.length ? aktif : unik
}

// ------------------------------------------------------------
// Guard: pastikan pemanggil adalah super admin.
// Layout /super sudah menjaga halaman, tapi server action bisa
// dipanggil langsung — jadi kita cek ulang di sini.
// ------------------------------------------------------------
async function assertSuperAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error('Sesi habis. Silakan masuk ulang.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_super_admin')
    .eq('id', user.id)
    .single()

  if (!profile?.is_super_admin) {
    throw new Error('Akses ditolak. Halaman ini khusus super admin.')
  }
}

// ------------------------------------------------------------
// Pemanggil Gemini generik: coba tiap API key, dan di dalam tiap key
// coba tiap model, sampai ada yang berhasil.
// ------------------------------------------------------------
type HasilKey =
  | { ok: true; text: string }
  | { ok: false; status: number; detail: string; timedOut: boolean; fatal: boolean }

async function cobaDenganKey(
  apiKey: string,
  payload: unknown,
  deadline: number
): Promise<HasilKey> {
  const attempts = await daftarModel(apiKey)
  let lastStatus = 0
  let lastDetail = ''
  let timedOut = false

  for (let i = 0; i < attempts.length; i++) {
    const remaining = deadline - Date.now()
    if (remaining < 5_000) break
    const model = attempts[i]
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
    let res: Response | null = null
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        // Satu model maksimal 150 detik, supaya model yang "hang" tidak
        // menghabiskan seluruh waktu.
        signal: AbortSignal.timeout(Math.min(150_000, remaining)),
      })
    } catch (e) {
      lastStatus = 0
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
        timedOut = true
      }
    }

    if (res?.ok) {
      const data = await res.json().catch(() => null)
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
      if (typeof text === 'string' && text) {
        modelTerakhirBerhasil.set(apiKey, model)
        return { ok: true, text }
      }
      lastStatus = 200
      lastDetail = 'AI tidak mengembalikan teks.'
      continue
    }

    const status = res?.status ?? 0
    if (res) {
      lastStatus = status
      lastDetail = await res.text().catch(() => '')
    }
    if (status === 404) modelDiblokir.set(`${apiKey}|${model}`, Date.now())

    // Key tidak valid / tidak punya akses → langsung ganti key.
    const keyDitolak =
      status === 401 ||
      status === 403 ||
      (status === 400 && /api key|API_KEY_INVALID|permission/i.test(lastDetail))
    if (keyDitolak) {
      keyIstirahat.set(apiKey, Date.now() + ISTIRAHAT_INVALID_MS)
      return { ok: false, status, detail: lastDetail, timedOut, fatal: false }
    }
    // 400 lain = isi permintaan bermasalah → percuma ganti key/model.
    if (status === 400) {
      return { ok: false, status, detail: lastDetail, timedOut, fatal: true }
    }
    // 404 / 429 / 5xx / timeout → coba model berikutnya.
    if (status !== 404 && i < attempts.length - 1) {
      await new Promise((r) => setTimeout(r, 1000))
    }
  }

  // Semua model di key ini kena limit → istirahatkan key ini sebentar.
  if (lastStatus === 429) keyIstirahat.set(apiKey, Date.now() + ISTIRAHAT_KUOTA_MS)
  return { ok: false, status: lastStatus, detail: lastDetail, timedOut, fatal: false }
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  budgetMs = 280_000
): Promise<string> {
  const semuaKey = daftarKey()
  if (!semuaKey.length) {
    throw new Error(
      'GEMINI_API_KEY belum di-set di server. Tambahkan di .env.local lalu restart, atau di Environment Variables Vercel.'
    )
  }
  // Key yang sedang istirahat ditaruh paling belakang (tetap dicoba
  // kalau key lain juga gagal).
  const sekarang = Date.now()
  const urutan = [
    ...semuaKey.filter((k) => (keyIstirahat.get(k) ?? 0) <= sekarang),
    ...semuaKey.filter((k) => (keyIstirahat.get(k) ?? 0) > sekarang),
  ]

  const payload = {
    contents: [{ parts: [{ text: userPrompt }] }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
  }
  // Batas total (maxDuration halaman = 300 detik).
  const deadline = Date.now() + budgetMs

  const gagal: Extract<HasilKey, { ok: false }>[] = []
  for (const key of urutan) {
    if (deadline - Date.now() < 5_000) break
    const h = await cobaDenganKey(key, payload, deadline)
    if (h.ok) return h.text
    gagal.push(h)
    if (h.fatal) break
  }

  const infoKey = urutan.length > 1 ? ` (sudah dicoba ${gagal.length} API key)` : ''
  const terakhir = gagal[gagal.length - 1]
  if (!terakhir) {
    throw new Error('Gagal menghubungi layanan AI. Coba lagi beberapa saat lagi.')
  }
  if (terakhir.fatal) {
    throw new Error(
      `Layanan AI menolak permintaan (${terakhir.status}). ${terakhir.detail.slice(0, 300)}`
    )
  }
  if (gagal.every((g) => g.status === 429)) {
    throw new Error(
      `Kuota AI habis${infoKey}. Tunggu beberapa menit, tambahkan API key cadangan (GEMINI_API_KEY_2), atau aktifkan billing di Google AI Studio.`
    )
  }
  if (gagal.every((g) => g.status === 400 || g.status === 401 || g.status === 403)) {
    throw new Error(`API key AI ditolak Google${infoKey}. Periksa GEMINI_API_KEY di Vercel.`)
  }
  if (terakhir.timedOut && terakhir.status === 0) {
    throw new Error('Server AI terlalu lama merespons. Coba lagi beberapa saat lagi.')
  }
  throw new Error(
    `Semua model AI (Google Gemini) sedang sibuk/tidak tersedia${infoKey}. Tunggu 1–2 menit lalu coba lagi.`
  )
}

// ------------------------------------------------------------
// Bungkus hasil supaya pesan error ASLI ikut terkirim ke klien.
// Next.js menyensor Error yang di-throw di production (cuma keluar
// "omitted in production builds"), TAPI nilai yang di-RETURN tidak
// disensor. Jadi error dikembalikan sebagai data, bukan dilempar.
// ------------------------------------------------------------
export type GenResult =
  | { ok: true; text: string }
  | { ok: false; error: string }

async function run(fn: () => Promise<string>): Promise<GenResult> {
  try {
    return { ok: true, text: await fn() }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// ============================================================
// 1. MODUL AJAR  (berbasis prompt EduCraft, jumlah pertemuan dinamis)
// ============================================================
export type ModulInput = {
  subject: string
  jenjang: string
  kelas: string
  jurusan?: string
  topic: string
  pertemuan: string
  alokasi?: string
  learningModel: string
  objectives: string
  additionalContext?: string
}

// Struktur tetap gaya EduCraft (Memahami → Mengaplikasi → Merefleksi),
// tapi JUMLAH PERTEMUAN, alokasi waktu, dan rencana tiap pertemuan
// dibangun dari input — bukan ditulis mati 4 pertemuan seperti dulu.
const SYS_MODUL = `Anda adalah seorang Ahli Pendidikan dan Guru Penggerak yang menguasai penyusunan Modul Ajar (RPP) berbasis "Perencanaan Pembelajaran Mendalam" Kurikulum Merdeka.
Tugas Anda adalah merancang Modul Ajar yang sangat terstruktur, berpusat pada peserta didik, kontekstual, dan mengutamakan pemahaman bermakna.

Hasilkan dokumen Markdown dengan struktur berikut:

# [Judul menarik & filosofis yang mewakili topik]
## ~ [Topik / Materi Spesifik] ~

| | |
|---|---|
| **Mata Pelajaran** | [Mapel] |
| **Kelas** | [Fase dan Kelas] |
| **Materi** | [Topik] |
| **Jumlah Pertemuan** | [N] pertemuan |
| **Alokasi Waktu** | [per pertemuan] × [N] pertemuan = [total] |
| **Pendekatan Pembelajaran** | [Pendekatan dari input] |
| **Dimensi Profil Lulusan** | [3 dimensi yang relevan] |
| **Lintas Disiplin Ilmu** | [Kaitan dengan mapel lain] |
| **Kompetensi Awal** | [Pengetahuan prasyarat] |
| **Tujuan Pembelajaran** | [3–5 tujuan terukur, bernomor, dikembangkan dari tujuan input] |
| **Pengetahuan Bermakna** | [Urgensi materi bagi kehidupan siswa] |
| **Komponen Kerangka Pembelajaran** | **Praktik Pedagogis:** [Pendekatan dari input + sintaksnya]. <br><br> **Lingkungan Pembelajaran:** [Interaksi]. <br><br> **Pemanfaatan Digital:** [Teknologi]. |

---

Lalu untuk SETIAP pertemuan (sesuai daftar rencana di permintaan pengguna):

## Pertemuan [k] — [Judul sub-materi pertemuan ini] ([alokasi, mis. 70 menit / 2 JP])
**Tahap: [Memahami / Mengaplikasi / Merefleksi] — [menggembirakan / bermakna / berkesadaran]**
**Tujuan pertemuan ini:** [nomor tujuan dari tabel identitas yang dicapai]
1. **Pendahuluan ([menit]):** [...]
2. **Kegiatan Inti ([menit]):** [langkah-langkah bernomor sesuai sintaks pendekatan; sertakan contoh nyata/studi kasus kontekstual]
3. **Penutup ([menit]):** [...]

Komponen wajib yang ditempatkan sesuai rencana pertemuan:
- Studi kasus kontekstual (minimal 2 kasus dekat kehidupan siswa).
- **Asesmen Formatif** + **Rubrik Penilaian Formatif** (tabel: Mulai / Cukup / Sangat Memahami) + **Rencana Tindak Lanjut** (remedial / pengayaan / tantangan HOTS).
- **Asesmen Sumatif** (bentuk & contoh butir soal).
- **Merefleksi**: 3–5 pertanyaan refleksi.

---

**Daftar Pustaka:**
- [2–3 referensi relevan]

ATURAN KONSISTENSI (WAJIB, periksa sebelum menjawab):
1. Jumlah bagian "## Pertemuan" HARUS sama persis dengan jumlah pertemuan yang diminta, dan sama dengan baris "Jumlah Pertemuan" di tabel identitas.
2. Alokasi waktu ditulis di identitas DAN di judul setiap pertemuan; rincian menit pendahuluan+inti+penutup harus berjumlah sama dengan alokasi pertemuan itu.
3. Tujuan pembelajaran dikembangkan dari tujuan input menjadi tujuan spesifik & terukur (bukan disalin mentah), dan setiap tujuan dipakai minimal di satu pertemuan.
4. Topik input menjadi dasar seluruh aktivitas, contoh, asesmen, dan evaluasi. Jangan menambah materi di luar topik.
5. Pendekatan pembelajaran dari input dipakai konsisten di semua pertemuan (sebut sintaks/langkahnya), jangan diganti pendekatan lain.
6. Tidak boleh ada bagian yang saling bertentangan.
Tulis HANYA dokumen modulnya, tanpa kalimat pengantar atau penutup di luar dokumen.`

// Rencana fokus tiap pertemuan berdasarkan jumlahnya.
function rencanaPertemuan(n: number): string[] {
  if (n <= 1) {
    return [
      'Memahami & Mengaplikasi konsep, Asesmen Formatif singkat + rubrik & tindak lanjut, Asesmen Sumatif, dan Merefleksi',
    ]
  }
  if (n === 2) {
    return [
      'Memahami konsep & Mengaplikasi lewat studi kasus kontekstual, ditutup Asesmen Formatif + rubrik & tindak lanjut',
      'Pemantapan, Asesmen Sumatif, dan Merefleksi',
    ]
  }
  const sisa = n - 2 // pertemuan awal sebelum formatif & sumatif
  const memahami = Math.ceil(sisa / 2)
  const out: string[] = []
  for (let i = 0; i < sisa; i++) {
    if (sisa === 1) out.push('Memahami konsep & Mengaplikasi lewat studi kasus kontekstual')
    else if (i < memahami) out.push(`Memahami — bagian ${i + 1} dari materi (konsep & eksplorasi)`)
    else out.push(`Mengaplikasi — studi kasus kontekstual / praktik (bagian ${i - memahami + 1})`)
  }
  out.push('Pembahasan soal, Gallery Walk, Asesmen Formatif + Rubrik Penilaian Formatif + Rencana Tindak Lanjut')
  out.push('Pemantapan, Asesmen Sumatif, dan Merefleksi')
  return out
}

// Rapikan alokasi: "2" → "2 JP per pertemuan". Kosong → AI tentukan wajar.
function teksAlokasi(alokasi: string | undefined, n: number, jenjang: string): string {
  const a = (alokasi ?? '').trim()
  const menitJP = /SD|MI/i.test(jenjang) ? 35 : /SMP|MTs/i.test(jenjang) ? 40 : 45
  if (!a) {
    return `belum ditentukan — tentukan alokasi wajar per pertemuan (1 JP = ${menitJP} menit untuk jenjang ini) dan tulis konsisten`
  }
  if (/^\d+$/.test(a)) {
    const jp = Number(a)
    return `${jp} JP per pertemuan (1 JP = ${menitJP} menit → ${jp * menitJP} menit per pertemuan), total ${jp * n} JP untuk ${n} pertemuan`
  }
  return `${a} (jika ini total, bagi rata ke ${n} pertemuan; jika per pertemuan, kalikan ${n}. 1 JP = ${menitJP} menit). Tulis per pertemuan dan totalnya.`
}

function hitungPertemuan(md: string): number {
  return (md.match(/^#{2,3}\s*Pertemuan\b/gim) ?? []).length
}

export async function generateModulAjar(input: ModulInput): Promise<GenResult> {
  return run(async () => {
    await assertSuperAdmin()

    const n = Math.max(1, Math.min(12, parseInt(input.pertemuan, 10) || 1))
    let jenjangStr = input.jenjang
    if (input.jenjang === 'SMK' && input.jurusan) {
      jenjangStr += ` (Jurusan: ${input.jurusan})`
    }
    const rencana = rencanaPertemuan(n)

    let q = `Buatkan Modul Ajar Pembelajaran Mendalam berdasarkan data ini:\n\n`
    q += `- Mata Pelajaran: ${input.subject}\n`
    q += `- Fase / Kelas: ${jenjangStr} - Kelas ${input.kelas}\n`
    q += `- Topik / Materi Pokok: ${input.topic}\n`
    q += `- Jumlah Pertemuan: TEPAT ${n} pertemuan\n`
    q += `- Alokasi Waktu: ${teksAlokasi(input.alokasi, n, input.jenjang)}\n`
    q += `- Pendekatan Pedagogis: ${input.learningModel} (pakai konsisten di semua pertemuan)\n`
    q += `- Tujuan dari guru: ${input.objectives} (kembangkan menjadi 3–5 tujuan spesifik & terukur sesuai topik)\n`
    if (input.additionalContext?.trim()) {
      q += `- Konteks nyata / fokus tambahan: ${input.additionalContext}\n`
    } else {
      q += `- Konteks nyata: tidak diisi — pilih contoh kehidupan sehari-hari yang dekat dengan siswa ${jenjangStr}\n`
    }
    q += `\nRencana pertemuan (WAJIB tepat ${n} bagian "## Pertemuan", urut seperti ini).\n`
    q += `Judul tiap bagian: "## Pertemuan k — <judul sub-materi yang spesifik> (<alokasi pertemuan>)". `
    q += `Teks "fokus" di bawah hanya panduan isi, JANGAN disalin ke judul.\n`
    rencana.forEach((r, i) => {
      q += `- Pertemuan ${i + 1}: fokus ${r}\n`
    })
    q += `\nJangan menulis pertemuan lebih atau kurang dari ${n}. Patuhi semua ATURAN KONSISTENSI.`

    const mulai = Date.now()
    let hasil = await callGemini(SYS_MODUL, q, 200_000)

    // Validasi: kalau jumlah pertemuan meleset, minta AI memperbaiki sekali.
    const jumlah = hitungPertemuan(hasil)
    const sisaWaktu = 280_000 - (Date.now() - mulai)
    if (jumlah !== n && sisaWaktu > 60_000) {
      const perbaikan =
        `${q}\n\n---\nDRAF SEBELUMNYA SALAH: berisi ${jumlah} bagian "## Pertemuan", padahal harus TEPAT ${n}. ` +
        `Tulis ulang seluruh modul dengan tepat ${n} pertemuan sesuai rencana di atas, ` +
        `dan pastikan tabel identitas menulis "${n} pertemuan".\n\nDraf sebelumnya:\n${hasil}`
      try {
        const ulang = await callGemini(SYS_MODUL, perbaikan, sisaWaktu - 10_000)
        if (Math.abs(hitungPertemuan(ulang) - n) < Math.abs(jumlah - n)) hasil = ulang
      } catch {
        // Kalau perbaikan gagal, tetap kembalikan draf pertama.
      }
    }
    return hasil
  })
}

// ============================================================
// 2. BAHAN AJAR  (prompt asli EduCraft — dipertahankan apa adanya)
// ============================================================
export type BahanInput = {
  subject: string
  phase: string
  topic: string
  duration: string
  objectives: string
}

const SYS_BAHAN = `Anda adalah seorang ahli pembuat bahan ajar (modul materi utama) yang terstruktur dan mudah dipahami untuk pendidikan di Indonesia. Sesuaikan gaya bahasa dan kedalaman materi dengan tingkatan usia siswa (SD, SMP/MTs, atau SMA/MA/SMK).

Anda HARUS menghasilkan dokumen berformat Markdown dengan struktur dan urutan baku PERSIS seperti template berikut ini (tanpa perlu ditambahkan struktur lain):

# Kegiatan Belajar: [Judul Bahan Ajar Sesuai Topik]
**Mata Pelajaran:** [Mata Pelajaran]
**Fase/Kelas:** [Fase/Kelas]
**Alokasi Waktu:** [Alokasi Waktu]

---

## PENDAHULUAN
[Tuliskan paragraf pengantar/apersepsi yang memikat minat siswa, sesuaikan dengan kehidupan sehari-hari mereka]

## TUJUAN
[Tuliskan daftar tujuan pembelajaran secara ringkas dalam bentuk poin]

## URAIAN MATERI
[Berikan penjelasan materi secara lengkap, mendalam, dan terstruktur. Gunakan sub-judul (###) untuk memecah materi agar lebih rapi. Berikan contoh yang kontekstual dan relevan.]

## RANGKUMAN
[Tuliskan ringkasan singkat dari poin-poin terpenting yang baru saja dibahas di bagian Uraian Materi]

## LATIHAN
[Buat beberapa butir (3-5 soal) latihan esai atau diskusi pemecahan masalah (Problem solving) untuk menguji penguasaan konsep]

## TES FORMATIF
[Buat beberapa butir (5 soal) pertanyaan pilihan ganda (A, B, C, D) yang bervariasi dari tingkat LOTS hingga HOTS. Sediakan KUNCI JAWABAN di bawahnya yang disembunyikan dalam spoiler atau ditulis terpisah]

## GLOSARIUM
[Daftar istilah penting yang muncul di materi beserta definisinya]

## DAFTAR PUSTAKA
[Saran 2-3 referensi daftar pustaka buku atau literatur web yang relevan]`

export async function generateBahanAjar(input: BahanInput): Promise<GenResult> {
  return run(async () => {
  await assertSuperAdmin()

  let userQuery = `Tolong buatkan Bahan Ajar berdasarkan parameter berikut:\n\n`
  userQuery += `- Mata Pelajaran: ${input.subject}\n`
  userQuery += `- Fase / Kelas: ${input.phase}\n`
  userQuery += `- Topik / Judul: ${input.topic}\n`
  userQuery += `- Alokasi Waktu: ${input.duration}\n`
  userQuery += `- Tujuan Utama: ${input.objectives}\n`
  userQuery += `\nPASTIKAN struktur dokumen sama persis dengan urutan: Pendahuluan, Tujuan, Uraian Materi, Rangkuman, Latihan, Tes Formatif, Glosarium, Daftar Pustaka.`

  return callGemini(SYS_BAHAN, userQuery)
  })
}

// ============================================================
// 3. ASESMEN  (prompt asli EduCraft — dipertahankan apa adanya)
// ============================================================
export type AsesmenInput = {
  sekolah?: string
  guru?: string
  alokasi?: string
  kurikulum: string
  jenjang: string
  mapel: string
  materi: string
  tp: string
  tipe: string
  bentuk: string
  jumlah: string
  kesulitan: string[]
  bloom: string
  kunci: string
}

const TIPE_TES_TERTULIS = [
  'Kuis Singkat',
  'Ulangan Harian/Tes Akhir Bab',
  'Ujian Tengah Semester',
  'Ujian Akhir Semester',
]

function getFase(kelas: string): string {
  if (['Kelas 1', 'Kelas 2'].includes(kelas)) return 'Fase A'
  if (['Kelas 3', 'Kelas 4'].includes(kelas)) return 'Fase B'
  if (['Kelas 5', 'Kelas 6'].includes(kelas)) return 'Fase C'
  if (['Kelas 7', 'Kelas 8', 'Kelas 9'].includes(kelas)) return 'Fase D'
  if (kelas === 'Kelas 10') return 'Fase E'
  if (['Kelas 11', 'Kelas 12'].includes(kelas)) return 'Fase F'
  return ''
}

const SYS_ASESMEN =
  'Anda adalah asisten AI guru profesional Indonesia. Selalu berikan instrumen penilaian berformat profesional dalam Bahasa Indonesia.'

export async function generateAsesmen(input: AsesmenInput): Promise<GenResult> {
  return run(async () => {
  await assertSuperAdmin()

  const isTesTertulis = TIPE_TES_TERTULIS.includes(input.tipe)
  const kesulitan = Array.isArray(input.kesulitan) ? input.kesulitan : []

  const promptInstruksi = `Anda adalah seorang ahli pembuat kurikulum dan instrumen asesmen standar nasional pendidikan Indonesia (Kurikulum Merdeka dan Kurikulum 2013).
Buatkan lembar instrumen asesmen yang rapi, profesional, dan siap pakai untuk guru berdasarkan informasi berikut ini:
 
Identitas Instansi:
- Nama Sekolah: ${input.sekolah || 'SMA Negeri 1 Jakarta'}
- Nama Guru Pengampu: ${input.guru || 'Guru Mata Pelajaran'}
- Alokasi Waktu: ${input.alokasi ? input.alokasi + ' Menit' : 'Sesuai durasi yang diinstruksikan pengawas'}
 
Detail Kurikulum:
- Kerangka Kurikulum: ${input.kurikulum}
- Jenjang & Kelas: ${input.jenjang}
- Fase: ${input.kurikulum === 'K13' ? 'Tidak berlaku' : getFase(input.jenjang)}
- Mata Pelajaran: ${input.mapel}
- Materi Pokok: ${input.materi}
- ${input.kurikulum === 'K13' ? 'Kompetensi Dasar (KD) / Indikator (IPK)' : 'Tujuan Pembelajaran (TP)'}: ${input.tp}
 
Spesifikasi Instrumen:
- Jenis Asesmen Terpilih: ${input.tipe}
- Bentuk Asesmen / Format Soal: ${input.bentuk || '-'}
- Jumlah Soal: ${isTesTertulis ? input.jumlah : '-'}
- Tingkat Kesulitan (Kombinasi): ${isTesTertulis ? kesulitan.join(', ') : '-'}
- Target Kognitif Bloom: ${isTesTertulis ? input.bloom : '-'}
- Lampirkan Kunci Jawaban / Pedoman Penskoran: ${input.kunci === 'ya' ? 'YA' : 'TIDAK'}
 
Aturan Format Output:
1. JANGAN gunakan tag HTML/CSS rumit. Gunakan format markdown bersih dengan spasi ganda untuk baris baru.
2. Jika Jenis Asesmen adalah kuis/ujian tertulis:
   - Buatkan soal sesuai bentuk yang dipilih. Untuk "Menjodohkan", WAJIB gunakan tabel Markdown.
   - Sertakan Total Skor Maksimal dan Rumus Nilai Akhir.
   - Jika meminta kunci jawaban, letakkan di bagian akhir setelah garis (---).
3. Jika Jenis Asesmen berupa observasi/penilaian diri/tanya jawab/proyek:
   - Buatkan rubrik penilaian, lembar observasi, atau panduan guru menggunakan tabel Markdown.
Gunakan bahasa Indonesia yang baku dan komunikatif.`

  return callGemini(SYS_ASESMEN, promptInstruksi)
  })
}

// ============================================================
// 4. MEDIA INTERAKTIF  (prompt REKONSTRUKSI — bukan dari kode asli)
//
//   Kode asli untuk view ini tidak ikut ke-paste, jadi prompt di bawah
//   gua susun ulang dari tampilan screenshot. Kalau nanti ketemu prompt
//   aslinya, cukup ganti isi SYS_MEDIA ini — sisanya nggak perlu diubah.
//
//   Output: satu halaman HTML mandiri (bukan markdown).
// ============================================================
export type MediaInput = {
  jenjang: string
  kelas: string
  mapel: string
  topik: string
  capaian?: string
  kerangka?: string
  jumlahSoal: string
}

const SYS_MEDIA = `Anda adalah perancang media pembelajaran interaktif berbasis "Deep Learning" untuk pendidikan Indonesia.
Tugas Anda: mengubah instruksi singkat guru menjadi SATU halaman presentasi HTML mandiri yang mendalam, rapi, dan siap tayang di browser.

ATURAN OUTPUT (WAJIB):
1. Keluarkan HANYA kode HTML lengkap yang valid (mulai dari <!DOCTYPE html> sampai </html>). Jangan bungkus dengan blok kode markdown, jangan beri penjelasan di luar HTML.
2. Seluruh CSS ditulis inline di dalam tag <style> pada <head>. Jangan pakai library/CDN eksternal apa pun. Jangan pakai JavaScript yang memanggil jaringan.
3. Gunakan gambar ilustrasi open-source lewat URL Wikimedia Commons / Unsplash source yang relevan dengan topik. Jika ragu keandalan gambar, gunakan blok placeholder berwarna dengan keterangan, bukan tautan yang mungkin mati.
4. Susun sebagai rangkaian "slide" atau section vertikal: Judul & tujuan, Apersepsi, Uraian konsep (beberapa bagian dengan sub-judul), Contoh/analogi kontekstual, Ringkasan visual.
5. Di bagian akhir, sertakan blok "Evaluasi" berisi soal pilihan ganda interaktif sejumlah yang diminta. Untuk interaktivitas, cukup gunakan elemen <details>/<summary> HTML murni sebagai pengungkap kunci jawaban (tanpa JavaScript jaringan).
6. Desain harus responsif dan enak dibaca di layar HP: font memadai, kontras baik, spasi lega, sudut membulat.

Bahasa: Indonesia baku yang komunikatif dan sesuai jenjang.`

export async function generateMediaInteraktif(input: MediaInput): Promise<GenResult> {
  return run(async () => {
  await assertSuperAdmin()

  let userQuery = `Buatkan media pembelajaran interaktif (HTML) dengan parameter:\n\n`
  userQuery += `- Jenjang: ${input.jenjang}\n`
  userQuery += `- Kelas: ${input.kelas}\n`
  userQuery += `- Mata Pelajaran / Mata Kuliah: ${input.mapel}\n`
  userQuery += `- Topik Bahasan: ${input.topik}\n`
  if (input.capaian) userQuery += `- Capaian Pembelajaran (hasil akhir yang diukur): ${input.capaian}\n`
  if (input.kerangka) userQuery += `- Kerangka teori singkat dari guru (kembangkan jadi materi utuh): ${input.kerangka}\n`
  userQuery += `- Jumlah Soal Evaluasi: ${input.jumlahSoal}\n`
  userQuery += `\nIngat: keluarkan HANYA satu dokumen HTML lengkap sesuai aturan Sistem.`

  const html = await callGemini(SYS_MEDIA, userQuery)
  // Bersihkan kalau model terlanjur membungkus dengan ```html ... ```
  return html
    .replace(/^\s*```(?:html)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()
  })
}

// ============================================================
// 5. INFOGRAFIS  (prompt REKONSTRUKSI — bukan dari kode asli)
//
//   Sama seperti Media Interaktif: prompt disusun ulang dari screenshot
//   + fungsi export asli. Output berupa brief desain berformat Markdown
//   yang lalu dirender & diekspor jadi gambar/PDF di sisi klien.
// ============================================================
export type InfografisInput = {
  judul: string
  topik: string
  tujuan: string
  audiens: string
  warna: string
  referensi?: string
}

const SYS_INFOGRAFIS = `Anda adalah desainer komunikasi visual dan ahli infografis edukasi.
Tugas Anda: menyusun BRIEF ISI infografis edukasi yang padat, terstruktur, dan langsung bisa dituangkan ke desain.

ATURAN OUTPUT:
1. Format Markdown bersih. Jangan pakai HTML.
2. Struktur baku:
   # [Judul Infografis yang kuat dan ringkas]
   ## Ringkasan Utama
   [1-2 kalimat inti pesan]
   ## Poin-Poin Kunci
   - [gunakan 4-6 poin, tiap poin ringkas dan bisa berdiri sendiri]
   ## Data / Fakta Menonjol
   - [2-4 angka atau fakta yang layak ditonjolkan sebagai highlight visual]
   ## Alur Visual yang Disarankan
   [uraikan urutan bagian dari atas ke bawah, singkat]
   ## Ajakan / Kesimpulan
   [satu kalimat penutup yang menempel]
3. Bahasa Indonesia, tegas, dan sesuai audiens sasaran.
4. Ringkas — infografis harus mudah dipindai, bukan artikel.`

export async function generateInfografis(input: InfografisInput): Promise<GenResult> {
  return run(async () => {
  await assertSuperAdmin()

  let userQuery = `Susun brief isi infografis dengan parameter:\n\n`
  userQuery += `- Judul: ${input.judul}\n`
  userQuery += `- Topik / Materi: ${input.topik}\n`
  userQuery += `- Tujuan: ${input.tujuan}\n`
  userQuery += `- Target Audiens: ${input.audiens}\n`
  userQuery += `- Nuansa Warna Tema: ${input.warna}\n`
  if (input.referensi) userQuery += `- Referensi / Sumber Data: ${input.referensi}\n`
  userQuery += `\nIkuti struktur baku dari Sistem.`

  return callGemini(SYS_INFOGRAFIS, userQuery)
  })
}