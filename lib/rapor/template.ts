// ============================================================
// FILE: lib/rapor/template.ts
//
// Struktur default ketiga dokumen rapor + konfigurasi institusi.
// Semua ini bisa diubah admin lewat halaman Rapor → Pengaturan;
// yang tersimpan di DB (rapor_pengaturan.config) digabung di atas
// default ini lewat gabungConfig(). Jangan hardcode kop / kitab /
// skala predikat di tempat lain — ambil dari config.
// ============================================================

import { SARAN_DEFAULT, type BatasSaran } from './deskripsi'

export type JenisDokumen = 'perkembangan' | 'formal' | 'mahad'
export type JenisPenilaian = 'uts' | 'uas'

export const JENIS_DOKUMEN: { value: JenisDokumen; label: string }[] = [
  { value: 'mahad', label: "Rapor Ma'had Tahfidz" },
  { value: 'formal', label: 'Rapor PKPPS (Formal)' },
  { value: 'perkembangan', label: 'Laporan Perkembangan Santri' },
]

export const JENIS_PENILAIAN: { value: JenisPenilaian; label: string }[] = [
  { value: 'uts', label: 'Tengah Semester (UTS)' },
  { value: 'uas', label: 'Akhir Semester' },
]

export function judulDokumen(jenis: JenisDokumen, penilaian: JenisPenilaian): string {
  if (jenis === 'perkembangan') return 'LAPORAN PERKEMBANGAN SANTRI'
  return penilaian === 'uts' ? 'LAPORAN HASIL BELAJAR SEMENTARA' : 'LAPORAN HASIL BELAJAR'
}

// ---------- Baris template ----------
export type BarisRapor = {
  /** Kunci stabil untuk menyimpan nilai & mapping. Jangan diubah setelah dipakai. */
  key: string
  /** Nama bagian/grup, mis. "PEMBELAJARAN FORMAL", "MUATAN LOKAL", "Aspek Spiritual". */
  grup: string
  /** Nomor yang tampil di kolom No. Kosong = baris lanjutan (mis. sub-baris Hadits). */
  no: string
  /** Teks utama: muatan pelajaran / aspek / uraian. Kosong = lanjutan baris di atas. */
  label: string
  /** Teks Arab kitab (dokumen Ma'had). */
  kitab?: string
  /** Label Arab tambahan di samping label (mis. العقائد الإسلامية). */
  labelArab?: string
}

const B = (key: string, grup: string, no: string, label: string, kitab?: string, labelArab?: string): BarisRapor =>
  ({ key, grup, no, label, kitab, labelArab })

export const BARIS_MAHAD: BarisRapor[] = [
  B('murojaah', 'UTAMA', '1', "Muroja'ah", 'القرآن'),
  B('tajwid', 'UTAMA', '2', 'Tajwid', 'تحفة الأطفال'),
  B('mahrojul_huruf', 'UTAMA', '3', 'Mahrojul Huruf', 'تحفة الأطفال'),
  B('target_hafalan', 'UTAMA', '4', 'Target Hafalan', 'القرآن'),
  B('adab_belajar', 'UTAMA', '5', 'Adab Belajar', 'تعليم المتعلم'),
  B('akhlak', 'UTAMA', '6', 'Akhlak', 'الأخلاق للبنات'),
  B('adab_quran', 'UTAMA', '7', "Adab Al-Qur'an", 'التبيان'),
  B('adab_keseharian', 'UTAMA', '8', 'Adab Keseharian', 'بداية الهداية'),
  B('fiqih', 'UTAMA', '9', 'Fiqih', 'قرة العين'),
  B('ml_kitab_kuning', 'MUATAN LOKAL', '1', 'Kitab Kuning', 'قرة العين'),
  B('ml_bahasa_arab', 'MUATAN LOKAL', '2', 'Bahasa Arab', 'الممتاز'),
  B('ml_public_speaking', 'MUATAN LOKAL', '3', 'Public Speaking'),
  B('ml_kewirausahaan', 'MUATAN LOKAL', '4', 'Kewirausahaan'),
  B('ml_hadits_majalis', 'MUATAN LOKAL', '5', 'Hadits', 'المجالس السنية'),
  B('ml_hadits_riyadh', 'MUATAN LOKAL', '', '', 'رياض الصالحين'),
  B('ml_akidah', 'MUATAN LOKAL', '6', 'Akidah Islamiyah', 'تيجان الدراري', 'العقائد الإسلامية'),
  B('ml_sirah', 'MUATAN LOKAL', '7', 'Sirah Nabawiyah', 'نور اليقين', 'السيرة النبوية'),
  B('ml_tafsir', 'MUATAN LOKAL', '8', "Tafsir Al-Qur'an", 'تفسير الجلالين'),
]

export const BARIS_FORMAL: BarisRapor[] = [
  B('ppkn', 'PEMBELAJARAN FORMAL', '1', 'PPkN'),
  B('bahasa_indonesia', 'PEMBELAJARAN FORMAL', '2', 'Bahasa Indonesia'),
  B('matematika', 'PEMBELAJARAN FORMAL', '3', 'Matematika'),
  B('bahasa_inggris', 'PEMBELAJARAN FORMAL', '4', 'Bahasa Inggris'),
  B('fisika', 'PEMBELAJARAN FORMAL', '5', 'Fisika'),
  B('biologi', 'PEMBELAJARAN FORMAL', '6', 'Biologi'),
  B('kimia', 'PEMBELAJARAN FORMAL', '7', 'Kimia'),
  B('seni_budaya', 'PEMBELAJARAN FORMAL', '8', 'Seni Budaya'),
  B('pjok', 'PEMBELAJARAN FORMAL', '9', 'PJOK'),
  B('alquran', 'MUATAN KEAGAMAAN', '10', "Al-Qur'an"),
  B('alhadits', 'MUATAN KEAGAMAAN', '11', 'Al-Hadits'),
  B('akidah', 'MUATAN KEAGAMAAN', '12', 'Akidah'),
  B('akhlaq', 'MUATAN KEAGAMAAN', '13', 'Akhlaq'),
  B('fiqih', 'MUATAN KEAGAMAAN', '14', 'Fiqih'),
  B('tarikh', 'MUATAN KEAGAMAAN', '15', 'Tarikh'),
  B('bahasa_arab', 'MUATAN KEAGAMAAN', '16', 'Bahasa Arab'),
]

const P = (key: string, grup: string, label: string): BarisRapor => ({ key, grup, no: '', label })
export const BARIS_PERKEMBANGAN: BarisRapor[] = [
  P('sp_tepat_waktu', 'Aspek Spiritual', 'Kemampuan melakukan sholat wajib tepat waktu'),
  P('sp_berjamaah', 'Aspek Spiritual', 'Kemampuan melakukan sholat wajib berjamaah'),
  P('sp_tahajud', 'Aspek Spiritual', 'Kemampuan melakukan sholat tahajud'),
  P('sp_dhuha', 'Aspek Spiritual', 'Kemampuan melakukan sholat dhuha'),
  P('sp_shaum', 'Aspek Spiritual', 'Kemampuan melaksanakan shaum sunah'),
  P('sp_quran', 'Aspek Spiritual', "Kemampuan berinteraksi dengan Al-Qur'an"),
  P('em_ungkap', 'Aspek Emosi', 'Kemampuan mengungkapkan perasaan (sedih, senang, empati) kepada teman'),
  P('em_kendali', 'Aspek Emosi', 'Kemampuan mengendalikan emosi negatif'),
  P('em_perhatian', 'Aspek Emosi', 'Kemampuan memberikan perhatian mendengarkan emosi positif'),
  P('em_senyum', 'Aspek Emosi', 'Memberikan senyum kepada guru dan teman'),
  P('em_salam', 'Aspek Emosi', 'Menyampaikan salam dan menunjukkan kepatuhan kepada guru'),
  P('so_kerjasama', 'Aspek Sosial', 'Kemampuan untuk bekerja sama dengan orang lain'),
  P('so_membantu', 'Aspek Sosial', 'Kemampuan untuk membantu dan perhatian kepada orang lain'),
  P('so_perilaku', 'Aspek Sosial', 'Kemampuan untuk menunjukkan perilaku yang disukai'),
  P('so_ekspresi', 'Aspek Sosial', 'Kemampuan memberikan ekspresi tentang perilaku sosial yang tepat'),
  P('kd_tata_tertib', 'Aspek Kemandirian dan Kedisiplinan', 'Kemampuan dalam melaksanakan peraturan dan tata tertib sekolah'),
  P('kd_fasilitas', 'Aspek Kemandirian dan Kedisiplinan', 'Kemampuan menjaga penggunaan fasilitas sekolah'),
  P('kd_tidur', 'Aspek Kemandirian dan Kedisiplinan', 'Kemampuan tidur dan bangun tidur sesuai jadwal yang seharusnya'),
  P('kd_rapi', 'Aspek Kemandirian dan Kedisiplinan', 'Kemampuan dalam merapikan kelengkapan pribadi'),
  P('kd_agenda', 'Aspek Kemandirian dan Kedisiplinan', 'Kemampuan dalam mengikuti agenda setiap kegiatan sekolah'),
  P('kb_barang', 'Aspek Kebersihan dan Keterampilan', 'Kemampuan memelihara barang pribadi'),
  P('kb_diri', 'Aspek Kebersihan dan Keterampilan', 'Kemampuan menjaga kebersihan diri'),
  P('kb_lingkungan', 'Aspek Kebersihan dan Keterampilan', 'Kemampuan dalam menjaga kebersihan lingkungan'),
  P('kb_piket', 'Aspek Kebersihan dan Keterampilan', 'Kemampuan dalam menjalankan piket harian baik individu maupun kelompok'),
]

export const PILIHAN_PERKEMBANGAN = [
  { value: 'kurang', label: 'Kurang' },
  { value: 'cukup', label: 'Cukup' },
  { value: 'baik', label: 'Baik' },
  { value: 'sangat_baik', label: 'Sangat Baik' },
] as const

// ---------- Predikat ----------
export type TingkatPredikat = {
  /** Nilai minimal (inklusif) untuk tingkat ini. */
  min: number
  huruf: string
  label: string
  /** Template capaian kompetensi (dokumen formal). {predikat} diganti label. */
  capaian?: string
}

const CAPAIAN_DEFAULT =
  '{predikat}. Dapat mengingat, mengetahui, menerapkan, menganalisis sebagian besar kompetensi dasar tetapi kurang bisa mengevaluasi salah satu dari kompetensi dasar'

// CATATAN: skala ini TEBAKAN AWAL dari contoh dokumen, bukan final.
// Admin bisa mengubahnya di Pengaturan.
export const PREDIKAT_MAHAD_DEFAULT: TingkatPredikat[] = [
  { min: 90, huruf: 'A', label: 'Sangat Baik' },
  { min: 85, huruf: 'B', label: 'Baik' },
  { min: 80, huruf: 'C', label: 'Cukup' },
  { min: 0, huruf: 'D', label: 'Kurang' },
]
export const PREDIKAT_FORMAL_DEFAULT: TingkatPredikat[] = [
  { min: 90, huruf: 'A', label: 'Sangat Baik Sekali', capaian: CAPAIAN_DEFAULT },
  { min: 85, huruf: 'B', label: 'Baik Sekali', capaian: CAPAIAN_DEFAULT },
  { min: 80, huruf: 'C', label: 'Baik', capaian: CAPAIAN_DEFAULT },
  { min: 0, huruf: 'D', label: 'Cukup', capaian: CAPAIAN_DEFAULT },
]

/** Keterangan default untuk huruf prestasi ekskul. */
export const KETERANGAN_HURUF: Record<string, string> = {
  A: 'Sangat Baik',
  B: 'Baik',
  C: 'Cukup',
  D: 'Kurang',
}

// ---------- Mapping kajian ----------
export type SumberMapping = {
  kategoriId: number
  /** key custom field bertipe number di kategori tsb. */
  fieldKey: string
}

// ---------- Config institusi ----------
export type KopConfig = {
  arab: string
  /** Baris judul lembaga per dokumen. */
  judulFormal: string[]
  judulMahad: string[]
  identitas: string
  alamat: string
  kontak: string
  /** data URL logo (diunggah di pengaturan) atau path /public. Kosong = tanpa logo. */
  logo: string
}

export type RaporConfig = {
  kota: string
  kop: KopConfig
  predikatMahad: TingkatPredikat[]
  predikatFormal: TingkatPredikat[]
  baris: Record<JenisDokumen, BarisRapor[]>
  /** jenisDokumen -> barisKey -> sumber nilai. */
  mapping: Record<JenisDokumen, Record<string, SumberMapping[]>>
  /** Kategori yang dihitung untuk grade hafalan (dokumen Ma'had). Kosong = semua kategori. */
  kategoriHafalan: number[]
  /** Batas nilai untuk SARAN kategori template deskripsi (tidak pernah diterapkan otomatis). */
  saranTemplate: BatasSaran[]
}

export const CONFIG_DEFAULT: RaporConfig = {
  kota: 'Jakarta',
  kop: {
    arab: 'معهد تحفيظ القرآن قرة أعين',
    judulFormal: [
      'PENDIDIKAN KESETARAAN PONDOK PESANTREN SALAFIYAH',
      "PKPPS QURROTA A'YUN TINGKAT ULYA (TERAKREDITASI A)",
    ],
    judulMahad: ["MA'HAD TAHFIDZ QUR'AN QURROTA A'YUN (TERAKREDITASI A)"],
    identitas: 'NSPP : 510331750047     NPSN : 70023433',
    alamat: 'Jl. Batu Jambrut No. 15 Rt.014 Rw.02 Batu Ampar Kramat Jati Jakarta Timur 13520',
    kontak: 'Telp. (021) 800 3893  |  E-mail : qaisindonesia@gmail.com',
    logo: '/logo-qa.jpg',
  },
  predikatMahad: PREDIKAT_MAHAD_DEFAULT,
  predikatFormal: PREDIKAT_FORMAL_DEFAULT,
  baris: { mahad: BARIS_MAHAD, formal: BARIS_FORMAL, perkembangan: BARIS_PERKEMBANGAN },
  mapping: { mahad: {}, formal: {}, perkembangan: {} },
  kategoriHafalan: [],
  saranTemplate: SARAN_DEFAULT,
}

/** Gabungkan config tersimpan di atas default (field kosong pakai default). */
export function gabungConfig(raw: unknown): RaporConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (raw && typeof raw === 'object' ? raw : {}) as any
  const arr = <T,>(v: unknown, d: T[]): T[] => (Array.isArray(v) && v.length ? (v as T[]) : d)
  return {
    kota: typeof c.kota === 'string' && c.kota.trim() ? c.kota : CONFIG_DEFAULT.kota,
    kop: { ...CONFIG_DEFAULT.kop, ...(c.kop ?? {}) },
    predikatMahad: arr(c.predikatMahad, CONFIG_DEFAULT.predikatMahad),
    predikatFormal: arr(c.predikatFormal, CONFIG_DEFAULT.predikatFormal),
    baris: {
      mahad: arr(c.baris?.mahad, BARIS_MAHAD),
      formal: arr(c.baris?.formal, BARIS_FORMAL),
      perkembangan: arr(c.baris?.perkembangan, BARIS_PERKEMBANGAN),
    },
    mapping: {
      mahad: c.mapping?.mahad ?? {},
      formal: c.mapping?.formal ?? {},
      perkembangan: c.mapping?.perkembangan ?? {},
    },
    kategoriHafalan: Array.isArray(c.kategoriHafalan) ? c.kategoriHafalan : [],
    saranTemplate: arr<BatasSaran>(c.saranTemplate, SARAN_DEFAULT).filter(
      (b) => b && typeof b.kategori === 'string' && Number.isFinite(Number(b.min))
    ),
  }
}
