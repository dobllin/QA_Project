// ============================================================
// FILE: lib/rapor/server.ts
//
// Helper server untuk fitur rapor: cek hak akses + muat data.
// Hanya diimpor dari server component / server action.
//
// HAK AKSES (mengikuti sistem peran yang sudah ada):
//  - super admin & admin institusi : semua santri di institusi
//  - ustadz / ustadzah             : santri ampuannya (ustadz_santri)
//                                    + santri yang ia wali-kelasi
//  - selain itu                    : ditolak
// Tabel rapor_* dibaca lewat service role (RLS tanpa policy), jadi
// SEMUA akses wajib lewat cekAkses() dulu.
// ============================================================

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { gabungConfig, type RaporConfig } from './template'
import { nilaiEfektif, ringkasanNilai, hitungPeringkat } from './hitung'

export type AksesRapor = {
  userId: string
  nama: string
  isAdmin: boolean
  /** null = boleh semua santri institusi ini. */
  santriIds: string[] | null
}

export async function cekAkses(institusiId: number): Promise<AksesRapor> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Sesi habis. Silakan masuk ulang.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('nama, is_super_admin')
    .eq('id', user.id)
    .single()
  const nama = (profile?.nama as string) ?? ''

  if (profile?.is_super_admin) {
    return { userId: user.id, nama, isAdmin: true, santriIds: null }
  }

  const { data: peran } = await supabase
    .from('user_institusi')
    .select('peran')
    .eq('user_id', user.id)
    .eq('institusi_id', institusiId)
  const daftar = (peran ?? []).map((p) => p.peran as string)

  if (daftar.includes('admin')) {
    return { userId: user.id, nama, isAdmin: true, santriIds: null }
  }
  if (!daftar.some((p) => p === 'ustadz' || p === 'ustadzah')) {
    throw new Error('Tidak punya akses ke rapor institusi ini.')
  }

  const admin = createAdminClient()
  const [{ data: ampuan }, { data: wali }] = await Promise.all([
    admin.from('ustadz_santri').select('santri_id').eq('ustadz_id', user.id).eq('institusi_id', institusiId),
    admin.from('santri').select('id').eq('wali_kelas_id', user.id).eq('institusi_id', institusiId),
  ])
  const ids = new Set<string>()
  for (const a of ampuan ?? []) ids.add(a.santri_id as string)
  for (const w of wali ?? []) ids.add(w.id as string)
  return { userId: user.id, nama, isAdmin: false, santriIds: Array.from(ids) }
}

export function bolehSantri(akses: AksesRapor, santriId: string) {
  return akses.santriIds === null || akses.santriIds.includes(santriId)
}

export async function cekAdmin(institusiId: number) {
  const akses = await cekAkses(institusiId)
  if (!akses.isAdmin) throw new Error('Hanya admin institusi yang boleh mengubah pengaturan rapor.')
  return akses
}

export async function muatConfig(institusiId: number): Promise<RaporConfig> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('rapor_pengaturan')
    .select('config')
    .eq('institusi_id', institusiId)
    .maybeSingle()
  return gabungConfig(data?.config)
}

export type Periode = {
  id: number
  tahun_ajaran: string
  semester: number
  tanggal_mulai: string
  tanggal_selesai: string
  tanggal_uts: string | null
}

export async function muatPeriode(institusiId: number): Promise<Periode[]> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('rapor_periode')
    .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
    .eq('institusi_id', institusiId)
    .order('tanggal_mulai', { ascending: false })
  return (data ?? []) as Periode[]
}

/** Rentang tanggal nilai: UTS = mulai..tanggal_uts (kalau diisi), akhir semester = mulai..selesai. */
export function rentangPeriode(p: Periode, penilaian: 'uts' | 'uas') {
  const selesai = penilaian === 'uts' && p.tanggal_uts ? p.tanggal_uts : p.tanggal_selesai
  return { mulai: p.tanggal_mulai, selesai }
}

export function labelPeriode(p: Pick<Periode, 'tahun_ajaran' | 'semester'>) {
  return `${p.tahun_ajaran} · Semester ${p.semester} (${p.semester === 1 ? 'Ganjil' : 'Genap'})`
}

export type NilaiRow = {
  baris_key: string
  kolom: string
  nilai_otomatis: number | null
  nilai_manual: number | null
  predikat_manual: string | null
  keterangan_manual: string | null
  pilihan: string | null
  catatan: string | null
  sumber: Record<string, unknown> | null
  /** Template deskripsi yang dipakai sel ini (null = tanpa template). */
  template_id?: number | null
  template_teks?: string | null
  template_nama?: string | null
  template_kategori?: string | null
}

export type RaporLengkap = {
  rapor: {
    id: string
    institusi_id: number
    santri_id: string
    periode_id: number
    jenis_dokumen: 'perkembangan' | 'formal' | 'mahad'
    jenis_penilaian: 'uts' | 'uas'
    status: 'draft' | 'final'
    data: Record<string, unknown>
    ditarik_pada: string | null
    difinalisasi_pada: string | null
  }
  santri: {
    id: string
    nama: string
    kelas: string | null
    nisn: string | null
    no_induk: string | null
    no_absen: string | null
    wali_kelas_id: string | null
  }
  periode: Periode
  nilai: NilaiRow[]
}

const KOLOM_NILAI =
  'baris_key, kolom, nilai_otomatis, nilai_manual, predikat_manual, keterangan_manual, pilihan, catatan, sumber'

/**
 * rapor_nilai + template deskripsinya. Kolom template_id baru ada setelah
 * supabase/rapor-template.sql dijalankan; sebelum itu tetap jalan tanpa template.
 */
async function muatNilaiDenganTemplate(raporIds: string[]) {
  const admin = createAdminClient()
  const denganTpl = await admin
    .from('rapor_nilai')
    .select('rapor_id, template_id, ' + KOLOM_NILAI)
    .in('rapor_id', raporIds)
  if (denganTpl.error) {
    return admin.from('rapor_nilai').select('rapor_id, ' + KOLOM_NILAI).in('rapor_id', raporIds)
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (denganTpl.data ?? []) as any[]
  const tplIds = Array.from(new Set(rows.map((r) => r.template_id).filter((x) => x !== null && x !== undefined)))
  if (tplIds.length) {
    const { data: tpl } = await admin.from('rapor_template').select('id, nama, kategori, teks').in('id', tplIds)
    const map = new Map((tpl ?? []).map((t) => [t.id as number, t]))
    for (const r of rows) {
      const t = r.template_id !== null ? map.get(r.template_id) : undefined
      r.template_teks = (t?.teks as string) ?? null
      r.template_nama = (t?.nama as string) ?? null
      r.template_kategori = (t?.kategori as string) ?? null
    }
  }
  return { data: rows, error: null }
}

/** Muat banyak rapor sekaligus (editor & cetak massal). Akses dicek pemanggil. */
export async function muatRapor(raporIds: string[]): Promise<RaporLengkap[]> {
  if (!raporIds.length) return []
  const admin = createAdminClient()
  const { data: rapors, error } = await admin
    .from('rapor')
    .select(
      'id, institusi_id, santri_id, periode_id, jenis_dokumen, jenis_penilaian, status, data, ditarik_pada, difinalisasi_pada'
    )
    .in('id', raporIds)
  if (error) throw new Error(error.message)
  const list = rapors ?? []
  if (!list.length) return []

  const santriIds = Array.from(new Set(list.map((r) => r.santri_id as string)))
  const periodeIds = Array.from(new Set(list.map((r) => r.periode_id as number)))
  const [{ data: santri }, { data: periode }, { data: nilai }] = await Promise.all([
    admin
      .from('santri')
      .select('id, nama, kelas, nisn, no_induk, no_absen, wali_kelas_id')
      .in('id', santriIds),
    admin
      .from('rapor_periode')
      .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
      .in('id', periodeIds),
    muatNilaiDenganTemplate(raporIds),
  ])
  const sMap = new Map((santri ?? []).map((s) => [s.id as string, s]))
  const pMap = new Map((periode ?? []).map((p) => [p.id as number, p]))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nAll = (nilai ?? []) as any[]

  const out: RaporLengkap[] = []
  for (const r of list) {
    const s = sMap.get(r.santri_id as string)
    const p = pMap.get(r.periode_id as number)
    if (!s || !p) continue
    out.push({
      rapor: { ...(r as RaporLengkap['rapor']), data: (r.data ?? {}) as Record<string, unknown> },
      santri: s as RaporLengkap['santri'],
      periode: p as Periode,
      nilai: nAll
        .filter((n) => n.rapor_id === r.id)
        .map((n) => ({
          ...n,
          nilai_otomatis: n.nilai_otomatis === null ? null : Number(n.nilai_otomatis),
          nilai_manual: n.nilai_manual === null ? null : Number(n.nilai_manual),
        })) as NilaiRow[],
    })
  }
  // urutkan sesuai urutan id yang diminta
  const urut = new Map(raporIds.map((id, i) => [id, i]))
  out.sort((a, b) => (urut.get(a.rapor.id) ?? 0) - (urut.get(b.rapor.id) ?? 0))
  return out
}

/** Nama profil (penandatangan default). */
export async function namaProfil(ids: string[]): Promise<Map<string, string>> {
  const bersih = Array.from(new Set(ids.filter(Boolean)))
  if (!bersih.length) return new Map()
  const admin = createAdminClient()
  const { data } = await admin.from('profiles').select('id, nama').in('id', bersih)
  return new Map((data ?? []).map((p) => [p.id as string, (p.nama as string) ?? '']))
}

/**
 * Peringkat rapor Ma'had per kelas (berdasarkan RATA-RATA nilai raport
 * baris yang terisi). Rapor tanpa nilai tidak diberi peringkat.
 * Hasil: raporId -> { peringkat, dari }.
 */
export async function peringkatMahad(
  institusiId: number,
  periodeId: number,
  penilaian: 'uts' | 'uas',
  config: RaporConfig
): Promise<Map<string, { peringkat: number; dari: number }>> {
  const admin = createAdminClient()
  const { data: rapors } = await admin
    .from('rapor')
    .select('id, santri_id')
    .eq('institusi_id', institusiId)
    .eq('periode_id', periodeId)
    .eq('jenis_dokumen', 'mahad')
    .eq('jenis_penilaian', penilaian)
  const list = rapors ?? []
  const out = new Map<string, { peringkat: number; dari: number }>()
  if (!list.length) return out

  const ids = list.map((r) => r.id as string)
  const keys = config.baris.mahad.map((b) => b.key)
  const [{ data: santri }, { data: nilai }] = await Promise.all([
    admin.from('santri').select('id, kelas').in('id', list.map((r) => r.santri_id as string)),
    admin
      .from('rapor_nilai')
      .select('rapor_id, baris_key, nilai_otomatis, nilai_manual')
      .in('rapor_id', ids)
      .eq('kolom', 'nilai')
      .in('baris_key', keys),
  ])
  const kelas = new Map((santri ?? []).map((s) => [s.id as string, (s.kelas as string) ?? '']))
  const perRapor = new Map<string, (number | null)[]>()
  for (const n of nilai ?? []) {
    const arr = perRapor.get(n.rapor_id as string) ?? []
    arr.push(
      nilaiEfektif({
        nilai_otomatis: n.nilai_otomatis === null ? null : Number(n.nilai_otomatis),
        nilai_manual: n.nilai_manual === null ? null : Number(n.nilai_manual),
      })
    )
    perRapor.set(n.rapor_id as string, arr)
  }
  const perKelas = new Map<string, Record<string, number | null>>()
  for (const r of list) {
    const k = kelas.get(r.santri_id as string) ?? ''
    const g = perKelas.get(k) ?? {}
    g[r.id as string] = ringkasanNilai(perRapor.get(r.id as string) ?? []).rata
    perKelas.set(k, g)
  }
  for (const g of perKelas.values()) {
    const rank = hitungPeringkat(g)
    const dari = Object.keys(rank).length
    for (const [id, p] of Object.entries(rank)) out.set(id, { peringkat: p, dari })
  }
  return out
}
