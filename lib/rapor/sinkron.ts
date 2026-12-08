// ============================================================
// FILE: lib/rapor/sinkron.ts
//
// Hitung nilai otomatis rapor dari data yang diisi guru, lalu
// simpan ke rapor_nilai.nilai_otomatis. Dipakai oleh:
//  - tombol "Tarik dari Nilai Kajian" (server action)
//  - editor rapor: tiap rapor DRAF dibuka, nilai otomatis ikut
//    diperbarui → rapor selalu menunjukkan proyeksi terbaru.
//
// Yang tersambung:
//  - nilai kajian (kategori ber-field angka, lewat mapping)
//  - kehadiran harian/halaqoh (tabel kehadiran) → sakit/izin/alpha formal
//  - absen per mapel (tabel kehadiran_mapel) → kolom hadir/sakit/izin/alpha
//    per baris rapor
//  - hafalan (ma'had)
//
// HANYA menulis nilai_otomatis + sumber. nilai_manual dkk tidak
// disentuh, jadi editan guru tetap dipakai dan nilai aslinya tetap
// kelihatan. Akses WAJIB dicek pemanggil.
// ============================================================

import { createAdminClient } from '@/utils/supabase/admin'
import { muatConfig, rentangPeriode, type Periode } from './server'
import type { JenisDokumen, JenisPenilaian, RaporConfig } from './template'
import {
  KOLOM_ABSEN,
  hitungAbsenMapel,
  hitungAbsensi,
  hitungHafalan,
  rataRataKajian,
  type AbsenMapelRow,
  type ProgresHafalan,
  type ProgresNilai,
} from './hitung'

type BarisOtomatis = { baris_key: string; kolom: string; nilai_otomatis: number | null; sumber: object | null }

/** Error PostgREST/Postgres untuk tabel yang belum dibuat. */
function tabelBelumAda(e: { code?: string; message?: string } | null) {
  if (!e) return false
  return e.code === '42P01' || e.code === 'PGRST205' || /kehadiran_mapel/.test(e.message ?? '')
}

/** Tanggal hari ini (zona Jakarta) format YYYY-MM-DD. */
export function hariIni() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

export async function hitungOtomatis(
  institusiId: number,
  santriId: string,
  jenis: JenisDokumen,
  penilaian: JenisPenilaian,
  periode: Periode,
  config: RaporConfig
): Promise<BarisOtomatis[]> {
  const admin = createAdminClient()
  const { mulai, selesai } = rentangPeriode(periode, penilaian)
  const out: BarisOtomatis[] = []

  // 1. Nilai kajian (formal & ma'had)
  if (jenis !== 'perkembangan') {
    const mapping = config.mapping[jenis] ?? {}
    const kategoriIds = Array.from(new Set(Object.values(mapping).flatMap((s) => s.map((x) => x.kategoriId))))
    let progres: ProgresNilai[] = []
    if (kategoriIds.length) {
      const { data, error } = await admin
        .from('progress')
        .select('kategori_id, tanggal, absen, custom_values')
        .eq('santri_id', santriId)
        .in('kategori_id', kategoriIds)
        .gte('tanggal', mulai)
        .lte('tanggal', selesai)
      if (error) throw new Error(error.message)
      progres = (data ?? []) as ProgresNilai[]
    }
    for (const b of config.baris[jenis]) {
      const sumber = mapping[b.key] ?? []
      const { nilai, jumlahData } = rataRataKajian(progres, sumber, mulai, selesai)
      out.push({
        baris_key: b.key,
        kolom: 'nilai',
        nilai_otomatis: nilai,
        sumber: sumber.length ? { mulai, selesai, jumlahData, kategori: sumber } : null,
      })
    }

    // 2. Absen per mapel (tabel terpisah; kalau belum dipasang, dilewati)
    const { data: absen, error: absenErr } = await admin
      .from('kehadiran_mapel')
      .select('baris_key, tanggal, status')
      .eq('santri_id', santriId)
      .eq('institusi_id', institusiId)
      .eq('jenis_dokumen', jenis)
      .gte('tanggal', mulai)
      .lte('tanggal', selesai)
    if (absenErr && !tabelBelumAda(absenErr)) throw new Error(absenErr.message)
    if (!absenErr) {
      const rekap = hitungAbsenMapel((absen ?? []) as AbsenMapelRow[], mulai, selesai)
      for (const b of config.baris[jenis]) {
        if (!b.label) continue // sub-baris (mis. Hadits lanjutan) tidak punya absen sendiri
        const r = rekap[b.key]
        const jumlahData = r ? r.hadir + r.sakit + r.izin + r.alpha : 0
        for (const kolom of KOLOM_ABSEN) {
          out.push({
            baris_key: b.key,
            kolom,
            nilai_otomatis: r ? r[kolom] : null,
            sumber: { mulai, selesai, jumlahData },
          })
        }
      }
    }
  }

  // 3. Ketidakhadiran harian (formal) — dari menu Kehadiran, tidak berubah
  if (jenis === 'formal') {
    const { data, error } = await admin
      .from('kehadiran')
      .select('tanggal, status')
      .eq('santri_id', santriId)
      .eq('institusi_id', institusiId)
      .gte('tanggal', mulai)
      .lte('tanggal', selesai)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as { tanggal: string; status: string }[]
    const a = hitungAbsensi(rows, mulai, selesai)
    // Tanpa catatan kehadiran sama sekali → kosong (bukan 0 karangan).
    const v = (n: number) => (a.jumlahData ? n : null)
    const src = { mulai, selesai, jumlahData: a.jumlahData }
    out.push({ baris_key: 'absen_sakit', kolom: 'nilai', nilai_otomatis: v(a.sakit), sumber: src })
    out.push({ baris_key: 'absen_izin', kolom: 'nilai', nilai_otomatis: v(a.izin), sumber: src })
    out.push({ baris_key: 'absen_alpha', kolom: 'nilai', nilai_otomatis: v(a.alpha), sumber: src })
  }

  // 4. Hafalan (ma'had) — kumulatif sampai akhir rentang
  if (jenis === 'mahad') {
    let q = admin
      .from('progress')
      .select('tanggal, jenis_setoran, halaman_mulai, halaman_selesai')
      .eq('santri_id', santriId)
      .lte('tanggal', selesai)
      .not('halaman_selesai', 'is', null)
    if (config.kategoriHafalan.length) q = q.in('kategori_id', config.kategoriHafalan)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    const h = hitungHafalan((data ?? []) as ProgresHafalan[], selesai)
    const src = h ? { sampai: selesai, jumlahData: h.jumlahData } : null
    out.push({ baris_key: 'hafalan_juz', kolom: 'nilai', nilai_otomatis: h?.juz ?? null, sumber: src })
    out.push({ baris_key: 'hafalan_halaman', kolom: 'nilai', nilai_otomatis: h?.halaman ?? null, sumber: src })
    out.push({ baris_key: 'lanjut_halaman', kolom: 'nilai', nilai_otomatis: h?.lanjutHalaman ?? null, sumber: src })
    out.push({ baris_key: 'lanjut_juz', kolom: 'nilai', nilai_otomatis: h?.lanjutJuz ?? null, sumber: src })
  }
  return out
}

/**
 * Perbarui nilai otomatis satu rapor (draf). Akses dicek pemanggil.
 * Rapor final atau laporan perkembangan tidak disentuh.
 */
export async function sinkronRapor(
  institusiId: number,
  rapor: { id: string; santri_id: string; periode_id: number; jenis_dokumen: string; jenis_penilaian: string; status: string },
  config?: RaporConfig
) {
  if (rapor.status === 'final') return { diisi: 0, kosong: 0, catatan: 'Rapor sudah final.' }
  if (rapor.jenis_dokumen === 'perkembangan') {
    return { diisi: 0, kosong: 0, catatan: 'Laporan perkembangan diisi manual oleh pembimbing.' }
  }
  const admin = createAdminClient()
  const [{ data: periode }, cfg] = await Promise.all([
    admin
      .from('rapor_periode')
      .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
      .eq('id', rapor.periode_id)
      .single(),
    config ? Promise.resolve(config) : muatConfig(institusiId),
  ])
  if (!periode) throw new Error('Periode rapor tidak ditemukan.')

  const baris = await hitungOtomatis(
    institusiId,
    rapor.santri_id,
    rapor.jenis_dokumen as JenisDokumen,
    rapor.jenis_penilaian as JenisPenilaian,
    periode as Periode,
    cfg
  )
  // Upsert HANYA kolom otomatis: baris yang sudah ada mempertahankan
  // nilai_manual dkk; baris baru dibuat dengan kolom manual kosong.
  const now = new Date().toISOString()
  const { error } = await admin.from('rapor_nilai').upsert(
    baris.map((b) => ({ rapor_id: rapor.id, ...b, updated_at: now })),
    { onConflict: 'rapor_id,baris_key,kolom' }
  )
  if (error) throw new Error(error.message)
  await admin.from('rapor').update({ ditarik_pada: now, updated_at: now }).eq('id', rapor.id)
  const nilai = baris.filter((b) => b.kolom === 'nilai')
  const diisi = nilai.filter((b) => b.nilai_otomatis !== null).length
  return { diisi, kosong: nilai.length - diisi, catatan: '' }
}
