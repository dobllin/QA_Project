'use server'

// ============================================================
// FILE: app/institusi/[id]/rapor/actions.ts
//
// Server action fitur Rapor. Semua aksi:
//  1. cek hak akses (lib/rapor/server.ts → cekAkses / cekAdmin)
//  2. tolak perubahan kalau rapor sudah final (kecuali buka kembali)
//  3. kembalikan { error } / { ok } sebagai data (bukan throw), supaya
//     pesan asli tampil di production.
//
// ATURAN NILAI
//  - Tarik nilai HANYA menulis nilai_otomatis + sumber.
//    nilai_manual / predikat_manual / keterangan_manual tidak disentuh.
//  - Sel tanpa data → nilai_otomatis null (kosong), tidak dikarang.
// ============================================================

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  cekAkses,
  cekAdmin,
  bolehSantri,
  muatConfig,
  rentangPeriode,
  namaProfil,
  type Periode,
} from '@/lib/rapor/server'
import { gabungConfig, type JenisDokumen, type JenisPenilaian, type RaporConfig } from '@/lib/rapor/template'
import {
  rataRataKajian,
  hitungAbsensi,
  hitungHafalan,
  type ProgresNilai,
  type ProgresHafalan,
} from '@/lib/rapor/hitung'

type Hasil<T = object> = ({ ok: true } & T) | { ok: false; error: string }

async function jalan<T extends object>(fn: () => Promise<T>): Promise<Hasil<T>> {
  try {
    return { ok: true, ...(await fn()) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

const JENIS_OK: JenisDokumen[] = ['perkembangan', 'formal', 'mahad']
const PENILAIAN_OK: JenisPenilaian[] = ['uts', 'uas']

function segarkan(institusiId: number, raporId?: string) {
  revalidatePath(`/institusi/${institusiId}/rapor`)
  if (raporId) revalidatePath(`/institusi/${institusiId}/rapor/${raporId}`)
}

/** Ambil rapor + pastikan pemanggil berhak & (opsional) rapor masih draft. */
async function ambilRaporBoleh(institusiId: number, raporId: string, harusDraft = true) {
  const akses = await cekAkses(institusiId)
  const admin = createAdminClient()
  const { data: r, error } = await admin
    .from('rapor')
    .select('id, institusi_id, santri_id, periode_id, jenis_dokumen, jenis_penilaian, status, data')
    .eq('id', raporId)
    .single()
  if (error || !r) throw new Error('Rapor tidak ditemukan.')
  if (r.institusi_id !== institusiId) throw new Error('Rapor bukan milik institusi ini.')
  if (!bolehSantri(akses, r.santri_id as string)) throw new Error('Santri ini bukan binaan Anda.')
  if (harusDraft && r.status === 'final') {
    throw new Error('Rapor sudah final. Minta admin membuka kembali untuk mengubah.')
  }
  return { akses, admin, rapor: r }
}

// ============================================================
// PERIODE (admin)
// ============================================================
export async function simpanPeriode(
  institusiId: number,
  input: {
    id?: number
    tahun_ajaran: string
    semester: number
    tanggal_mulai: string
    tanggal_selesai: string
    tanggal_uts: string | null
  }
) {
  return jalan(async () => {
    await cekAdmin(institusiId)
    const ta = input.tahun_ajaran.trim()
    if (!/^\d{4}\/\d{4}$/.test(ta)) throw new Error('Tahun ajaran harus berformat 2025/2026.')
    if (![1, 2].includes(Number(input.semester))) throw new Error('Semester harus 1 atau 2.')
    if (!input.tanggal_mulai || !input.tanggal_selesai) throw new Error('Tanggal mulai dan selesai wajib diisi.')
    if (input.tanggal_selesai < input.tanggal_mulai) throw new Error('Tanggal selesai harus setelah tanggal mulai.')
    const uts = input.tanggal_uts || null
    if (uts && (uts < input.tanggal_mulai || uts > input.tanggal_selesai)) {
      throw new Error('Batas nilai UTS harus di dalam rentang semester.')
    }
    const row = {
      institusi_id: institusiId,
      tahun_ajaran: ta,
      semester: Number(input.semester),
      tanggal_mulai: input.tanggal_mulai,
      tanggal_selesai: input.tanggal_selesai,
      tanggal_uts: uts,
    }
    const admin = createAdminClient()
    const { error } = input.id
      ? await admin.from('rapor_periode').update(row).eq('id', input.id).eq('institusi_id', institusiId)
      : await admin.from('rapor_periode').insert(row)
    if (error) {
      if (error.code === '23505') throw new Error('Periode dengan tahun ajaran & semester ini sudah ada.')
      throw new Error(error.message)
    }
    segarkan(institusiId)
    revalidatePath(`/institusi/${institusiId}/rapor/pengaturan`)
    return {}
  })
}

export async function hapusPeriode(institusiId: number, periodeId: number) {
  return jalan(async () => {
    await cekAdmin(institusiId)
    const admin = createAdminClient()
    const { count } = await admin
      .from('rapor')
      .select('id', { count: 'exact', head: true })
      .eq('periode_id', periodeId)
    if ((count ?? 0) > 0) throw new Error(`Periode ini sudah dipakai ${count} rapor, tidak bisa dihapus.`)
    const { error } = await admin.from('rapor_periode').delete().eq('id', periodeId).eq('institusi_id', institusiId)
    if (error) throw new Error(error.message)
    segarkan(institusiId)
    revalidatePath(`/institusi/${institusiId}/rapor/pengaturan`)
    return {}
  })
}

// ============================================================
// PENGATURAN (admin)
// ============================================================
export async function simpanPengaturan(institusiId: number, config: RaporConfig) {
  return jalan(async () => {
    await cekAdmin(institusiId)
    const bersih = gabungConfig(config)
    // Logo data URL dibatasi ~600 KB supaya baris config tidak membengkak.
    if (bersih.kop.logo.startsWith('data:') && bersih.kop.logo.length > 800_000) {
      throw new Error('Logo terlalu besar. Gunakan gambar yang lebih kecil (maks ±600 KB).')
    }
    for (const skala of [bersih.predikatMahad, bersih.predikatFormal]) {
      if (skala.some((t) => !t.huruf.trim() || Number.isNaN(Number(t.min)))) {
        throw new Error('Setiap tingkat predikat wajib punya huruf dan nilai minimal.')
      }
    }
    const admin = createAdminClient()
    const { error } = await admin
      .from('rapor_pengaturan')
      .upsert({ institusi_id: institusiId, config: bersih, updated_at: new Date().toISOString() })
    if (error) throw new Error(error.message)
    revalidatePath(`/institusi/${institusiId}/rapor`, 'layout')
    return {}
  })
}

// ============================================================
// BUKA / BUAT RAPOR
// ============================================================
export async function bukaRapor(
  institusiId: number,
  input: { santriId: string; periodeId: number; jenis: JenisDokumen; penilaian: JenisPenilaian }
) {
  return jalan(async () => {
    const akses = await cekAkses(institusiId)
    if (!JENIS_OK.includes(input.jenis) || !PENILAIAN_OK.includes(input.penilaian)) {
      throw new Error('Jenis rapor tidak valid.')
    }
    if (!bolehSantri(akses, input.santriId)) throw new Error('Santri ini bukan binaan Anda.')

    const admin = createAdminClient()
    const [{ data: santri }, { data: periode }] = await Promise.all([
      admin.from('santri').select('id, institusi_id, wali_kelas_id').eq('id', input.santriId).single(),
      admin.from('rapor_periode').select('id, institusi_id').eq('id', input.periodeId).single(),
    ])
    if (!santri || santri.institusi_id !== institusiId) throw new Error('Santri tidak valid.')
    if (!periode || periode.institusi_id !== institusiId) throw new Error('Periode tidak valid.')

    const { data: ada } = await admin
      .from('rapor')
      .select('id')
      .eq('santri_id', input.santriId)
      .eq('periode_id', input.periodeId)
      .eq('jenis_dokumen', input.jenis)
      .eq('jenis_penilaian', input.penilaian)
      .maybeSingle()
    if (ada) return { id: ada.id as string }

    // Penandatangan default: wali kelas (formal) / guru pembuat (lainnya).
    const nama = await namaProfil([santri.wali_kelas_id as string])
    const penandatangan =
      input.jenis === 'formal'
        ? nama.get(santri.wali_kelas_id as string) ?? ''
        : akses.nama
    const { data: baru, error } = await admin
      .from('rapor')
      .insert({
        institusi_id: institusiId,
        santri_id: input.santriId,
        periode_id: input.periodeId,
        jenis_dokumen: input.jenis,
        jenis_penilaian: input.penilaian,
        data: { penandatangan, ekskul: [] },
        dibuat_oleh: akses.userId,
      })
      .select('id')
      .single()
    if (error || !baru) {
      // Bisa bentrok kalau dua orang membuka bersamaan → ambil yang ada.
      const { data: lagi } = await admin
        .from('rapor')
        .select('id')
        .eq('santri_id', input.santriId)
        .eq('periode_id', input.periodeId)
        .eq('jenis_dokumen', input.jenis)
        .eq('jenis_penilaian', input.penilaian)
        .maybeSingle()
      if (lagi) return { id: lagi.id as string }
      throw new Error(error?.message ?? 'Gagal membuat rapor.')
    }
    segarkan(institusiId)
    return { id: baru.id as string }
  })
}

/** Buka (buat bila perlu) rapor untuk banyak santri sekaligus — dipakai tarik massal. */
export async function bukaRaporKelas(
  institusiId: number,
  input: { santriIds: string[]; periodeId: number; jenis: JenisDokumen; penilaian: JenisPenilaian }
) {
  return jalan(async () => {
    const ids: string[] = []
    for (const santriId of input.santriIds) {
      const r = await bukaRapor(institusiId, { ...input, santriId })
      if (!r.ok) throw new Error(r.error)
      ids.push(r.id)
    }
    return { ids }
  })
}

// ============================================================
// TARIK NILAI
// ============================================================
type BarisOtomatis = { baris_key: string; kolom: string; nilai_otomatis: number | null; sumber: object | null }

async function hitungOtomatis(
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
    const kategoriIds = Array.from(
      new Set(Object.values(mapping).flatMap((s) => s.map((x) => x.kategoriId)))
    )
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
  }

  // 2. Ketidakhadiran (formal)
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

  // 3. Hafalan (ma'had) — kumulatif sampai akhir rentang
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

async function tarikSatu(institusiId: number, raporId: string) {
  const { admin, rapor } = await ambilRaporBoleh(institusiId, raporId)
  if (rapor.jenis_dokumen === 'perkembangan') {
    return { diisi: 0, kosong: 0, catatan: 'Laporan perkembangan diisi manual oleh pembimbing.' }
  }
  const [{ data: periode }, config] = await Promise.all([
    admin
      .from('rapor_periode')
      .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
      .eq('id', rapor.periode_id)
      .single(),
    muatConfig(institusiId),
  ])
  if (!periode) throw new Error('Periode rapor tidak ditemukan.')

  const baris = await hitungOtomatis(
    institusiId,
    rapor.santri_id as string,
    rapor.jenis_dokumen as JenisDokumen,
    rapor.jenis_penilaian as JenisPenilaian,
    periode as Periode,
    config
  )
  // Upsert HANYA kolom otomatis: baris yang sudah ada mempertahankan
  // nilai_manual dkk; baris baru dibuat dengan kolom manual kosong.
  const now = new Date().toISOString()
  const { error } = await admin.from('rapor_nilai').upsert(
    baris.map((b) => ({ rapor_id: raporId, ...b, updated_at: now })),
    { onConflict: 'rapor_id,baris_key,kolom' }
  )
  if (error) throw new Error(error.message)
  await admin.from('rapor').update({ ditarik_pada: now, updated_at: now }).eq('id', raporId)
  const diisi = baris.filter((b) => b.nilai_otomatis !== null).length
  return { diisi, kosong: baris.length - diisi, catatan: '' }
}

export async function tarikNilai(institusiId: number, raporId: string) {
  return jalan(async () => {
    const r = await tarikSatu(institusiId, raporId)
    segarkan(institusiId, raporId)
    return r
  })
}

export async function tarikNilaiBanyak(institusiId: number, raporIds: string[]) {
  return jalan(async () => {
    let berhasil = 0
    const gagal: string[] = []
    for (const id of raporIds) {
      try {
        await tarikSatu(institusiId, id)
        berhasil++
      } catch (e) {
        gagal.push(e instanceof Error ? e.message : String(e))
      }
    }
    segarkan(institusiId)
    return { berhasil, gagal }
  })
}

// ============================================================
// EDIT SEL
// ============================================================
export type PerubahanSel = {
  baris_key: string
  kolom: string
  nilai_manual?: number | null
  predikat_manual?: string | null
  keterangan_manual?: string | null
  pilihan?: string | null
  catatan?: string | null
}

const BOLEH_PILIHAN = ['kurang', 'cukup', 'baik', 'sangat_baik']

export async function simpanSel(institusiId: number, raporId: string, perubahan: PerubahanSel[]) {
  return jalan(async () => {
    const { admin } = await ambilRaporBoleh(institusiId, raporId)
    const now = new Date().toISOString()
    // Satu upsert per sel, berisi HANYA kolom yang berubah, supaya kolom
    // lain (terutama nilai_otomatis) tidak ikut tertimpa null.
    for (const p of perubahan) {
      if (!p.baris_key || !['nilai', 'uts'].includes(p.kolom)) throw new Error('Sel tidak valid.')
      const row: Record<string, unknown> = { rapor_id: raporId, baris_key: p.baris_key, kolom: p.kolom, updated_at: now }
      if ('nilai_manual' in p) {
        const n = p.nilai_manual
        if (n !== null && n !== undefined && (Number.isNaN(Number(n)) || Number(n) < 0 || Number(n) > 1000)) {
          throw new Error('Nilai harus angka 0–1000.')
        }
        row.nilai_manual = n === undefined ? null : n
      }
      if ('predikat_manual' in p) row.predikat_manual = p.predikat_manual?.trim() || null
      if ('keterangan_manual' in p) row.keterangan_manual = p.keterangan_manual?.trim() || null
      if ('pilihan' in p) {
        if (p.pilihan && !BOLEH_PILIHAN.includes(p.pilihan)) throw new Error('Pilihan evaluasi tidak valid.')
        row.pilihan = p.pilihan || null
      }
      if ('catatan' in p) row.catatan = p.catatan?.trim() || null
      const { error } = await admin.from('rapor_nilai').upsert(row, { onConflict: 'rapor_id,baris_key,kolom' })
      if (error) throw new Error(error.message)
    }
    await admin.from('rapor').update({ updated_at: now }).eq('id', raporId)
    segarkan(institusiId, raporId)
    return {}
  })
}

/** Hapus override manual satu sel → kembali ke nilai & predikat otomatis. */
export async function kembalikanOtomatis(institusiId: number, raporId: string, barisKey: string, kolom: string) {
  return jalan(async () => {
    const { admin } = await ambilRaporBoleh(institusiId, raporId)
    const { error } = await admin
      .from('rapor_nilai')
      .update({ nilai_manual: null, predikat_manual: null, keterangan_manual: null, updated_at: new Date().toISOString() })
      .eq('rapor_id', raporId)
      .eq('baris_key', barisKey)
      .eq('kolom', kolom)
    if (error) throw new Error(error.message)
    segarkan(institusiId, raporId)
    return {}
  })
}

// ============================================================
// DATA HEADER / FOOTER
// ============================================================
export type DataRapor = {
  tanggal?: string | null
  penandatangan?: string | null
  ekskul?: { nama: string; prestasi: string; keterangan: string }[]
  peringkat_manual?: string | null
  sembunyikan_peringkat?: boolean
}

export async function simpanDataRapor(institusiId: number, raporId: string, patch: DataRapor) {
  return jalan(async () => {
    const { admin, rapor } = await ambilRaporBoleh(institusiId, raporId)
    const lama = (rapor.data ?? {}) as Record<string, unknown>
    const baru: Record<string, unknown> = { ...lama }
    if ('tanggal' in patch) baru.tanggal = patch.tanggal || null
    if ('penandatangan' in patch) baru.penandatangan = patch.penandatangan?.trim() ?? ''
    if ('ekskul' in patch) {
      baru.ekskul = (patch.ekskul ?? [])
        .map((e) => ({ nama: e.nama.trim(), prestasi: e.prestasi.trim().toUpperCase(), keterangan: e.keterangan.trim() }))
        .filter((e) => e.nama)
    }
    if ('peringkat_manual' in patch) baru.peringkat_manual = patch.peringkat_manual?.trim() || null
    if ('sembunyikan_peringkat' in patch) baru.sembunyikan_peringkat = !!patch.sembunyikan_peringkat
    const { error } = await admin
      .from('rapor')
      .update({ data: baru, updated_at: new Date().toISOString() })
      .eq('id', raporId)
    if (error) throw new Error(error.message)
    segarkan(institusiId, raporId)
    return {}
  })
}

/** Identitas santri (NISN, No. Induk, No. Absen) — tersimpan di tabel santri. */
export async function simpanIdentitasSantri(
  institusiId: number,
  santriId: string,
  input: { nisn: string; no_induk: string; no_absen: string }
) {
  return jalan(async () => {
    const akses = await cekAkses(institusiId)
    if (!bolehSantri(akses, santriId)) throw new Error('Santri ini bukan binaan Anda.')
    const admin = createAdminClient()
    const { error } = await admin
      .from('santri')
      .update({
        nisn: input.nisn.trim() || null,
        no_induk: input.no_induk.trim() || null,
        no_absen: input.no_absen.trim() || null,
      })
      .eq('id', santriId)
      .eq('institusi_id', institusiId)
    if (error) {
      if (/column .* does not exist/i.test(error.message)) {
        throw new Error('Kolom NISN/No. Induk belum ada. Jalankan supabase/rapor.sql di Supabase dulu.')
      }
      throw new Error(error.message)
    }
    segarkan(institusiId)
    revalidatePath(`/institusi/${institusiId}/rapor`, 'layout')
    return {}
  })
}

// ============================================================
// FINALISASI
// ============================================================
export async function finalisasiRapor(institusiId: number, raporId: string) {
  return jalan(async () => {
    const { admin, akses, rapor } = await ambilRaporBoleh(institusiId, raporId)
    const now = new Date().toISOString()
    const data = { ...((rapor.data ?? {}) as Record<string, unknown>) }
    // Tanggal tanda tangan kosong → isi tanggal finalisasi.
    if (!data.tanggal) data.tanggal = now.slice(0, 10)
    const { error } = await admin
      .from('rapor')
      .update({ status: 'final', data, difinalisasi_oleh: akses.userId, difinalisasi_pada: now, updated_at: now })
      .eq('id', raporId)
    if (error) throw new Error(error.message)
    segarkan(institusiId, raporId)
    return {}
  })
}

export async function bukaKembaliRapor(institusiId: number, raporId: string) {
  return jalan(async () => {
    const akses = await cekAkses(institusiId)
    if (!akses.isAdmin) throw new Error('Hanya admin yang bisa membuka kembali rapor final.')
    await ambilRaporBoleh(institusiId, raporId, false)
    const admin = createAdminClient()
    const { error } = await admin
      .from('rapor')
      .update({ status: 'draft', difinalisasi_oleh: null, difinalisasi_pada: null, updated_at: new Date().toISOString() })
      .eq('id', raporId)
    if (error) throw new Error(error.message)
    segarkan(institusiId, raporId)
    return {}
  })
}
