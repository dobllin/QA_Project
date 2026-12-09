// ============================================================
// FILE: lib/jadwal/server.ts
//
// Helper server jadwal madrasah: hak akses + muat data.
// Hanya diimpor dari server component / server action.
//
// HAK AKSES
//  - super admin & admin institusi : lihat + edit semua
//  - ustadz / ustadzah             : lihat; edit hanya bila id-nya ada di
//                                    jadwal_pengaturan.editor_ids
//  - selain itu                    : ditolak
// Tabel jadwal_* dibaca lewat service role (RLS tanpa policy), jadi
// SEMUA akses wajib lewat cekAksesJadwal() dulu.
// ============================================================

import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  KELOMPOK,
  bacaCatatan,
  bacaEkskul,
  bacaPic,
  cariBentrok,
  posisiMinggu,
  tahunAjaranSekarang,
  warnaBerikut,
  type Bentrok,
  type Ekskul,
  type Jenjang,
  type Kelompok,
  type Mapel,
  type Pengajar,
  type Pertemuan,
  type Pic,
  type Pola,
  type Sel,
  type Sesi,
  type Slot,
  rentangJam,
  namaHari,
} from './inti'

export type AksesJadwal = {
  userId: string
  nama: string
  isAdmin: boolean
  isSuper: boolean
  /** Admin dan semua ustadz/ustadzah. */
  bolehEdit: boolean
}

export type Pengaturan = {
  pertemuanPerMinggu: number
  aturan: 'peringatan' | 'blokir'
  mingguPerSemester: number
  editorIds: string[]
}
const PENGATURAN_AWAL: Pengaturan = { pertemuanPerMinggu: 2, aturan: 'peringatan', mingguPerSemester: 18, editorIds: [] }

export async function muatPengaturan(institusiId: number): Promise<{ siap: boolean; pengaturan: Pengaturan; error?: string }> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('jadwal_pengaturan')
    .select('pertemuan_per_minggu, aturan, minggu_per_semester, editor_ids')
    .eq('institusi_id', institusiId)
    .maybeSingle()
  if (error) return { siap: false, pengaturan: PENGATURAN_AWAL, error: error.message }
  if (!data) return { siap: true, pengaturan: PENGATURAN_AWAL }
  return {
    siap: true,
    pengaturan: {
      pertemuanPerMinggu: Number(data.pertemuan_per_minggu) || 2,
      aturan: data.aturan === 'blokir' ? 'blokir' : 'peringatan',
      mingguPerSemester: Number(data.minggu_per_semester) || 18,
      editorIds: (data.editor_ids as string[]) ?? [],
    },
  }
}

export async function cekAksesJadwal(institusiId: number): Promise<AksesJadwal> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Sesi habis. Silakan masuk ulang.')

  const { data: profile } = await supabase.from('profiles').select('nama, is_super_admin').eq('id', user.id).single()
  const nama = (profile?.nama as string) ?? ''
  if (profile?.is_super_admin) return { userId: user.id, nama, isAdmin: true, isSuper: true, bolehEdit: true }

  const { data: peran } = await supabase
    .from('user_institusi')
    .select('peran')
    .eq('user_id', user.id)
    .eq('institusi_id', institusiId)
  const daftar = (peran ?? []).map((p) => p.peran as string)
  if (daftar.includes('admin')) return { userId: user.id, nama, isAdmin: true, isSuper: false, bolehEdit: true }
  if (!daftar.some((p) => p === 'ustadz' || p === 'ustadzah')) throw new Error('Tidak punya akses ke jadwal institusi ini.')

  // Semua guru boleh membuat & mengisi jadwal. Hapus jadwal, hapus pengajar,
  // dan pengaturan aturan tetap khusus admin (cekAdminJadwal).
  return { userId: user.id, nama, isAdmin: false, isSuper: false, bolehEdit: true }
}

export async function cekEditJadwal(institusiId: number) {
  const akses = await cekAksesJadwal(institusiId)
  if (!akses.bolehEdit) throw new Error('Kamu tidak punya hak mengedit jadwal.')
  return akses
}
export async function cekAdminJadwal(institusiId: number) {
  const akses = await cekAksesJadwal(institusiId)
  if (!akses.isAdmin) throw new Error('Hanya admin institusi yang boleh mengubah bagian ini.')
  return akses
}

/** Pastikan jadwal milik institusi ini. */
export async function jadwalMilik(institusiId: number, jadwalId: number) {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('jadwal')
    .select('id, institusi_id, tahun_ajaran, kelompok')
    .eq('id', jadwalId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data || data.institusi_id !== institusiId) throw new Error('Jadwal tidak ditemukan.')
  return data as { id: number; institusi_id: number; tahun_ajaran: string; kelompok: Kelompok }
}

// ---------- Pengajar ----------
export type GuruAkun = { userId: string; nama: string; peran: string[] }

export async function daftarGuru(institusiId: number): Promise<GuruAkun[]> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_institusi')
    .select('user_id, peran')
    .eq('institusi_id', institusiId)
    .in('peran', ['ustadz', 'ustadzah', 'admin'])
  const per = new Map<string, string[]>()
  for (const r of data ?? []) {
    const arr = per.get(r.user_id as string) ?? []
    arr.push(r.peran as string)
    per.set(r.user_id as string, arr)
  }
  const ids = Array.from(per.keys())
  if (!ids.length) return []
  const { data: prof } = await admin.from('profiles').select('id, nama').in('id', ids)
  const nama = new Map((prof ?? []).map((p) => [p.id as string, (p.nama as string) ?? '']))
  return ids
    .map((id) => ({ userId: id, nama: nama.get(id) || 'Tanpa nama', peran: per.get(id) ?? [] }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
}

/**
 * Daftar pengajar institusi. Akun ustadz/ustadzah yang belum punya baris
 * jadwal_pengajar dibuatkan otomatis (warna berikutnya yang belum dipakai),
 * supaya sel jadwal selalu menunjuk ke id yang stabil.
 */
export async function muatPengajar(institusiId: number): Promise<Pengajar[]> {
  const admin = createAdminClient()
  const [guru, { data: rows, error }] = await Promise.all([
    daftarGuru(institusiId),
    admin.from('jadwal_pengajar').select('id, user_id, nama, warna, mapel').eq('institusi_id', institusiId).order('id'),
  ])
  if (error) throw new Error(error.message)
  const list = rows ?? []
  const punya = new Set(list.map((r) => r.user_id as string | null).filter(Boolean))
  const pengajarGuru = guru.filter((g) => g.peran.some((p) => p === 'ustadz' || p === 'ustadzah'))
  const baru = pengajarGuru.filter((g) => !punya.has(g.userId))
  if (baru.length) {
    const dipakai = list.map((r) => r.warna as string)
    const isi = baru.map((g) => {
      const warna = warnaBerikut(dipakai)
      dipakai.push(warna)
      return { institusi_id: institusiId, user_id: g.userId, nama: g.nama, warna, mapel: '' }
    })
    const { data: dibuat } = await admin
      .from('jadwal_pengajar')
      .upsert(isi, { onConflict: 'institusi_id,user_id', ignoreDuplicates: true })
      .select('id, user_id, nama, warna, mapel')
    list.push(...(dibuat ?? []))
  }
  const namaAkun = new Map(guru.map((g) => [g.userId, g.nama]))
  return list
    .map((r) => ({
      id: r.id as number,
      userId: (r.user_id as string) ?? null,
      nama: (r.user_id ? namaAkun.get(r.user_id as string) : null) || (r.nama as string) || 'Tanpa nama',
      warna: r.warna as string,
      mapel: (r.mapel as string) ?? '',
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
}

// ---------- Jadwal ----------
export type RingkasJadwal = { id: number; tahun_ajaran: string; kelompok: Kelompok }

export async function daftarJadwal(institusiId: number): Promise<RingkasJadwal[]> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('jadwal')
    .select('id, tahun_ajaran, kelompok')
    .eq('institusi_id', institusiId)
    .order('tahun_ajaran', { ascending: false })
  return (data ?? []) as RingkasJadwal[]
}

/** Pilihan tahun ajaran: yang sudah ada jadwalnya + periode rapor + tahun berjalan & berikutnya. */
export async function pilihanTahunAjaran(institusiId: number, daftar: RingkasJadwal[]) {
  const admin = createAdminClient()
  const { data } = await admin.from('rapor_periode').select('tahun_ajaran').eq('institusi_id', institusiId)
  const kini = tahunAjaranSekarang()
  const y = Number(kini.slice(0, 4))
  const set = new Set<string>([kini, `${y + 1}/${y + 2}`, ...daftar.map((d) => d.tahun_ajaran)])
  for (const r of data ?? []) if (/^\d{4}\/\d{4}$/.test(r.tahun_ajaran as string)) set.add(r.tahun_ajaran as string)
  return Array.from(set).sort().reverse()
}

export type InfoJadwal = {
  id: number
  tahun_ajaran: string
  kelompok: Kelompok
  judul: string
  mulai_sem1: string | null
  mulai_sem2: string | null
  pic: Pic[]
  ekskul: Ekskul[]
  catatan: string[]
}

export type IsiJadwal = {
  info: InfoJadwal
  jenjang: Jenjang[]
  slot: Slot[]
  sel: Sel[]
  pola: Pola[]
  mapel: Mapel[]
}

export async function muatIsiJadwal(jadwalId: number): Promise<IsiJadwal | null> {
  const admin = createAdminClient()
  const { data: j } = await admin
    .from('jadwal')
    .select('id, tahun_ajaran, kelompok, judul, mulai_sem1, mulai_sem2, pic, ekskul, catatan')
    .eq('id', jadwalId)
    .maybeSingle()
  if (!j) return null
  const [jen, slot, pola, mapel] = await Promise.all([
    admin.from('jadwal_jenjang').select('id, nama, kelas, urutan').eq('jadwal_id', jadwalId).order('urutan').order('id'),
    admin.from('jadwal_slot').select('id, tipe, mulai, selesai, judul, hari, urutan').eq('jadwal_id', jadwalId),
    admin
      .from('jadwal_mapel_pola')
      .select('id, jenjang_id, hari, mulai, selesai, urutan')
      .eq('jadwal_id', jadwalId)
      .order('urutan')
      .order('id'),
    admin
      .from('jadwal_mapel')
      .select('id, jenjang_id, nama, grup, pengajar_id, urutan')
      .eq('jadwal_id', jadwalId)
      .order('urutan')
      .order('id'),
  ])
  const slotIds = (slot.data ?? []).map((s) => s.id as number)
  const { data: sel } = slotIds.length
    ? await admin.from('jadwal_sel').select('id, slot_id, hari, jenjang_id, kegiatan, pengajar_id').in('slot_id', slotIds)
    : { data: [] }
  return {
    info: {
      id: j.id as number,
      tahun_ajaran: j.tahun_ajaran as string,
      kelompok: j.kelompok as Kelompok,
      judul: (j.judul as string) ?? '',
      mulai_sem1: (j.mulai_sem1 as string) ?? null,
      mulai_sem2: (j.mulai_sem2 as string) ?? null,
      pic: bacaPic(j.pic),
      ekskul: bacaEkskul(j.ekskul),
      catatan: bacaCatatan(j.catatan),
    },
    jenjang: (jen.data ?? []).map((r) => ({
      id: r.id as number,
      nama: r.nama as string,
      kelas: (r.kelas as string) ?? '',
      urutan: r.urutan as number,
    })),
    slot: (slot.data ?? []).map((r) => ({
      id: r.id as number,
      tipe: r.tipe as Slot['tipe'],
      mulai: (r.mulai as string).slice(0, 5),
      selesai: (r.selesai as string).slice(0, 5),
      judul: (r.judul as string) ?? '',
      hari: ((r.hari as number[]) ?? []).map(Number),
      urutan: r.urutan as number,
    })),
    sel: (sel ?? []).map((r) => ({
      id: r.id as number,
      slotId: r.slot_id as number,
      hari: r.hari as number,
      jenjangId: (r.jenjang_id as number) ?? null,
      kegiatan: (r.kegiatan as string) ?? '',
      pengajarId: (r.pengajar_id as number) ?? null,
    })),
    pola: (pola.data ?? []).map((r) => ({
      id: r.id as number,
      jenjangId: r.jenjang_id as number,
      hari: r.hari as number,
      mulai: (r.mulai as string).slice(0, 5),
      selesai: (r.selesai as string).slice(0, 5),
      urutan: r.urutan as number,
    })),
    mapel: (mapel.data ?? []).map((r) => ({
      id: r.id as number,
      jenjangId: r.jenjang_id as number,
      nama: r.nama as string,
      grup: (r.grup as string) ?? '',
      pengajarId: (r.pengajar_id as number) ?? null,
      urutan: r.urutan as number,
    })),
  }
}

export async function muatPertemuan(jadwalId: number, semester?: number, minggu?: number): Promise<Pertemuan[]> {
  const admin = createAdminClient()
  let q = admin
    .from('jadwal_pertemuan')
    .select('id, pola_id, jenjang_id, semester, minggu_ke, mapel_id, pengajar_id')
    .eq('jadwal_id', jadwalId)
  if (semester) q = q.eq('semester', semester)
  if (minggu) q = q.eq('minggu_ke', minggu)
  const { data } = await q
  return (data ?? []).map((r) => ({
    id: r.id as number,
    polaId: r.pola_id as number,
    jenjangId: r.jenjang_id as number,
    semester: r.semester as number,
    minggu: r.minggu_ke as number,
    mapelId: (r.mapel_id as number) ?? null,
    pengajarId: (r.pengajar_id as number) ?? null,
  }))
}

/** Pertemuan minggu berjalan (kosong bila tanggal semester belum diisi). */
export async function pertemuanMingguIni(info: InfoJadwal, mingguPerSemester: number) {
  const pos = posisiMinggu(info, mingguPerSemester)
  if (!pos) return { posisi: null, pertemuan: [] as Pertemuan[] }
  return { posisi: pos, pertemuan: await muatPertemuan(info.id, pos.semester, pos.minggu) }
}

// ---------- Bentrok pengajar ----------
export type BentrokTampil = { pengajarId: number; hari: number; a: string; b: string }

/**
 * Semua sesi berpengajar di SEMUA jadwal institusi pada tahun ajaran yang
 * sama (Akhwat + Ikhwan), termasuk pertemuan mapel umum per minggu.
 */
export async function kumpulSesi(institusiId: number, tahunAjaran: string): Promise<Sesi[]> {
  const admin = createAdminClient()
  const { data: jadwal } = await admin
    .from('jadwal')
    .select('id, kelompok')
    .eq('institusi_id', institusiId)
    .eq('tahun_ajaran', tahunAjaran)
  const sesi: Sesi[] = []
  for (const j of jadwal ?? []) {
    const isi = await muatIsiJadwal(j.id as number)
    if (!isi) continue
    const kel = KELOMPOK.find((k) => k.value === j.kelompok)?.label ?? ''
    const jenjang = new Map(isi.jenjang.map((x) => [x.id, x.nama]))
    const slot = new Map(isi.slot.map((s) => [s.id, s]))
    for (const s of isi.sel) {
      const sl = slot.get(s.slotId)
      if (!s.pengajarId || !sl || !sl.hari.includes(s.hari)) continue
      sesi.push({
        kunci: `sel-${s.id}`,
        pengajarId: s.pengajarId,
        hari: s.hari,
        mulai: sl.mulai,
        selesai: sl.selesai,
        label: `${kel} ${s.jenjangId ? jenjang.get(s.jenjangId) ?? '' : 'semua jenjang'} · ${s.kegiatan || sl.judul || 'Sesi'} (${rentangJam(sl.mulai, sl.selesai)})`,
        minggu: null,
      })
    }
    const pola = new Map(isi.pola.map((p) => [p.id, p]))
    const mapel = new Map(isi.mapel.map((m) => [m.id, m]))
    for (const p of await muatPertemuan(j.id as number)) {
      const pl = pola.get(p.polaId)
      const pengajarId = p.pengajarId ?? (p.mapelId ? mapel.get(p.mapelId)?.pengajarId ?? null : null)
      if (!pl || !pengajarId) continue
      sesi.push({
        kunci: `pt-${p.id}`,
        pengajarId,
        hari: pl.hari,
        mulai: pl.mulai,
        selesai: pl.selesai,
        label: `${kel} ${jenjang.get(p.jenjangId) ?? ''} · Mapel umum ${mapel.get(p.mapelId ?? 0)?.nama ?? ''} (smt ${p.semester} minggu ${p.minggu}, ${rentangJam(pl.mulai, pl.selesai)})`,
        minggu: `${p.semester}-${p.minggu}`,
      })
    }
  }
  return sesi
}

export async function bentrokTahunAjaran(institusiId: number, tahunAjaran: string): Promise<BentrokTampil[]> {
  const hasil: Bentrok[] = cariBentrok(await kumpulSesi(institusiId, tahunAjaran))
  return hasil.slice(0, 100).map((x) => ({ pengajarId: x.a.pengajarId, hari: x.a.hari, a: x.a.label, b: x.b.label }))
}

export const labelBentrok = (b: BentrokTampil, namaPengajar: string) =>
  `${namaPengajar} bentrok hari ${namaHari(b.hari)}: ${b.a} ↔ ${b.b}`

// ---------- Pilihan halaman (tahun ajaran & kelompok dari URL) ----------
/**
 * Tanpa ?ta di URL: tahun ajaran berjalan bila jadwalnya sudah ada,
 * kalau belum, jadwal terbaru yang ada (supaya halaman tidak kosong).
 */
export function bacaPilihan(sp: { ta?: string; k?: string }, daftar: RingkasJadwal[] = []) {
  const kelompok: Kelompok = sp.k === 'IKHWAN' ? 'IKHWAN' : 'AKHWAT'
  let ta = sp.ta && /^\d{4}\/\d{4}$/.test(sp.ta) ? sp.ta : ''
  if (!ta) {
    const kini = tahunAjaranSekarang()
    const milik = daftar.filter((d) => d.kelompok === kelompok)
    ta = milik.some((d) => d.tahun_ajaran === kini) || !milik.length ? kini : milik[0].tahun_ajaran
  }
  return { ta, kelompok }
}
