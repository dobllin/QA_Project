'use server'

// ============================================================
// FILE: app/institusi/[id]/jadwal/actions.ts
//
// Semua perubahan jadwal madrasah & mapel umum.
//  - Edit jadwal (slot, sel, jenjang, mapel, pola, pertemuan, blok
//    pendukung, pengajar): admin + semua ustadz/ustadzah.
//  - Hapus jadwal, hapus pengajar, pengaturan aturan: admin saja.
// Aturan "N pertemuan per minggu" & bentrok pengajar: PERINGATAN
// (tetap tersimpan) kecuali pengaturan aturan = 'blokir'.
// ============================================================

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  CONTOH_CATATAN,
  CONTOH_JENJANG,
  CONTOH_PIC,
  CONTOH_POLA,
  CONTOH_SLOT,
  WARNA,
  cariBentrok,
  cekPertemuan,
  contohMapelUntuk,
  hariIso,
  isoValid,
  keMenit,
  mingguKeIso,
  namaHari,
  rentangJam,
  saranRotasi,
  taValid,
  type Ekskul,
  type Kelompok,
  type Pic,
  type Sesi,
  type TipeSlot,
} from '@/lib/jadwal/inti'
import {
  cekAdminJadwal,
  cekEditJadwal,
  bentrokBadal,
  jadwalMilik,
  kumpulSesi,
  muatPengajar,
  muatPengaturan,
} from '@/lib/jadwal/server'

type Hasil<T = object> = ({ ok: true; peringatan?: string[] } & T) | { ok: false; error: string }
async function jalan<T extends object>(fn: () => Promise<T & { peringatan?: string[] }>): Promise<Hasil<T>> {
  try {
    return { ok: true, ...(await fn()) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function segarkan(institusiId: number) {
  revalidatePath(`/institusi/${institusiId}/jadwal`, 'layout')
}

const db = () => createAdminClient()
const cek = <T>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
const teks = (v: unknown, maks: number, label: string) => {
  const s = String(v ?? '').trim()
  if (s.length > maks) throw new Error(`${label} maksimal ${maks} huruf.`)
  return s
}
const jamValid = (mulai: string, selesai: string) => {
  const a = keMenit(mulai)
  const b = keMenit(selesai)
  if (Number.isNaN(a) || Number.isNaN(b)) throw new Error('Jam tidak valid. Pakai format 07:30.')
  if (b <= a) throw new Error('Jam selesai harus setelah jam mulai.')
}
const hariValid = (h: number) => Number.isInteger(h) && h >= 1 && h <= 7

/** Pengajar harus milik institusi ini. */
async function pengajarMilik(institusiId: number, pengajarId: number | null) {
  if (pengajarId === null) return
  const r = await db().from('jadwal_pengajar').select('institusi_id').eq('id', pengajarId).maybeSingle()
  if (!r.data || r.data.institusi_id !== institusiId) throw new Error('Pengajar tidak ditemukan.')
}

/** Ambil baris tabel anak + pastikan jadwal induknya milik institusi ini. */
async function anakMilik(institusiId: number, tabel: string, id: number) {
  const r = await db().from(tabel).select('*').eq('id', id).maybeSingle()
  if (r.error) throw new Error(r.error.message)
  if (!r.data) throw new Error('Data tidak ditemukan. Muat ulang halaman.')
  const jadwalId = (r.data as { jadwal_id?: number }).jadwal_id
  if (!jadwalId) throw new Error('Data tidak ditemukan.')
  const j = await jadwalMilik(institusiId, jadwalId)
  return { row: r.data as Record<string, unknown>, jadwal: j }
}

/**
 * Peringatan bentrok. `kandidat` = sesi yang akan disimpan (dicek SEBELUM
 * menulis); `buang` = kunci sesi lama yang digantikan kandidat. Tanpa
 * kandidat: semua bentrok yang melibatkan kunci yang lolos `saring`.
 */
async function peringatanBentrok(
  institusiId: number,
  ta: string,
  opsi: { kandidat?: Sesi; buang?: string | null; saring?: (k: string) => boolean }
) {
  let sesi = await kumpulSesi(institusiId, ta)
  if (opsi.buang) sesi = sesi.filter((x) => x.kunci !== opsi.buang)
  if (opsi.kandidat) sesi.push(opsi.kandidat)
  const cocok = opsi.kandidat ? (k: string) => k === opsi.kandidat!.kunci : opsi.saring ?? (() => true)
  const hasil = cariBentrok(sesi).filter((x) => cocok(x.a.kunci) || cocok(x.b.kunci))
  if (!hasil.length) return []
  const pengajar = new Map((await muatPengajar(institusiId)).map((p) => [p.id, p.nama]))
  return hasil.slice(0, 5).map((x) => {
    const [a, b] = x.b.kunci === 'baru' ? [x.b, x.a] : [x.a, x.b]
    return `Bentrok: ${pengajar.get(a.pengajarId) ?? 'Pengajar'} hari ${namaHari(a.hari)} — ${a.label} ↔ ${b.label}`
  })
}

async function blokirBentrok(institusiId: number) {
  const { pengaturan } = await muatPengaturan(institusiId)
  return pengaturan.aturan === 'blokir'
}

// ============================================================
// JADWAL (buat / salin / info)
// ============================================================

export async function buatJadwal(
  institusiId: number,
  input: { tahunAjaran: string; kelompok: Kelompok; salinDariId?: number | null }
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const ta = input.tahunAjaran.trim()
    if (!taValid(ta)) throw new Error('Tahun ajaran harus berformat 2026/2027.')
    if (input.kelompok !== 'AKHWAT' && input.kelompok !== 'IKHWAN') throw new Error('Kelompok tidak valid.')
    const admin = db()
    const ada = await admin
      .from('jadwal')
      .select('id')
      .eq('institusi_id', institusiId)
      .eq('tahun_ajaran', ta)
      .eq('kelompok', input.kelompok)
      .maybeSingle()
    if (ada.data) throw new Error('Jadwal untuk tahun ajaran & kelompok ini sudah ada.')

    if (input.salinDariId) {
      const sumber = await jadwalMilik(institusiId, input.salinDariId)
      return { id: await salinJadwal(institusiId, sumber.id, ta, input.kelompok) }
    }

    const label = input.kelompok === 'AKHWAT' ? 'Akhwat' : 'Ikhwan'
    const j = cek(
      await admin
        .from('jadwal')
        .insert({
          institusi_id: institusiId,
          tahun_ajaran: ta,
          kelompok: input.kelompok,
          judul: `Jadwal Madrasah Santri ${label}`,
          pic: CONTOH_PIC,
          ekskul: [],
          catatan: CONTOH_CATATAN,
        })
        .select('id')
        .single()
    ) as { id: number }
    const jenjang = cek(
      await admin
        .from('jadwal_jenjang')
        .insert(CONTOH_JENJANG.map((nama, i) => ({ jadwal_id: j.id, nama, kelas: '', urutan: i })))
        .select('id, nama')
    ) as { id: number; nama: string }[]
    const slot = cek(
      await admin
        .from('jadwal_slot')
        .insert(
          CONTOH_SLOT.map((s, i) => ({
            jadwal_id: j.id,
            tipe: s.tipe,
            mulai: s.mulai,
            selesai: s.selesai,
            judul: s.judul,
            hari: s.hari,
            urutan: i,
          }))
        )
        .select('id, urutan')
    ) as { id: number; urutan: number }[]
    const sabtu = slot
      .map((s) => ({ s, c: CONTOH_SLOT[s.urutan] }))
      .filter((x) => x.c?.sabtu)
      .map((x) => ({ slot_id: x.s.id, hari: 6, jenjang_id: null, kegiatan: x.c.sabtu! }))
    if (sabtu.length) cek(await admin.from('jadwal_sel').insert(sabtu))
    const mapel = jenjang.flatMap((jj) =>
      contohMapelUntuk(jj.nama).map((m, i) => ({ jadwal_id: j.id, jenjang_id: jj.id, nama: m.nama, grup: m.grup, urutan: i }))
    )
    if (mapel.length) cek(await admin.from('jadwal_mapel').insert(mapel))
    const pola = jenjang.flatMap((jj) =>
      CONTOH_POLA[input.kelompok].map((p, i) => ({ jadwal_id: j.id, jenjang_id: jj.id, ...p, urutan: i }))
    )
    if (pola.length) cek(await admin.from('jadwal_mapel_pola').insert(pola))
    segarkan(institusiId)
    return { id: j.id }
  })
}

/** Salin seluruh struktur jadwal (tanpa pertemuan per minggu & tanggal semester). */
async function salinJadwal(institusiId: number, sumberId: number, ta: string, kelompok: Kelompok) {
  const admin = db()
  const src = cek(
    await admin.from('jadwal').select('judul, pic, ekskul, catatan').eq('id', sumberId).single()
  ) as Record<string, unknown>
  const j = cek(
    await admin
      .from('jadwal')
      .insert({ institusi_id: institusiId, tahun_ajaran: ta, kelompok, judul: src.judul, pic: src.pic, ekskul: src.ekskul, catatan: src.catatan })
      .select('id')
      .single()
  ) as { id: number }
  const petaJenjang = new Map<number, number>()
  const jen = (cek(await admin.from('jadwal_jenjang').select('id, nama, kelas, urutan').eq('jadwal_id', sumberId)) ?? []) as {
    id: number
    nama: string
    kelas: string
    urutan: number
  }[]
  for (const x of jen) {
    const b = cek(
      await admin.from('jadwal_jenjang').insert({ jadwal_id: j.id, nama: x.nama, kelas: x.kelas, urutan: x.urutan }).select('id').single()
    ) as { id: number }
    petaJenjang.set(x.id, b.id)
  }
  const slot = (cek(await admin.from('jadwal_slot').select('id, tipe, mulai, selesai, judul, hari, urutan').eq('jadwal_id', sumberId)) ??
    []) as Record<string, unknown>[]
  const petaSlot = new Map<number, number>()
  for (const s of slot) {
    const { id, ...rest } = s
    const b = cek(await admin.from('jadwal_slot').insert({ ...rest, jadwal_id: j.id }).select('id').single()) as { id: number }
    petaSlot.set(id as number, b.id)
  }
  if (petaSlot.size) {
    const sel = (cek(
      await admin.from('jadwal_sel').select('slot_id, hari, jenjang_id, kegiatan, pengajar_id').in('slot_id', Array.from(petaSlot.keys()))
    ) ?? []) as Record<string, unknown>[]
    const isi = sel
      .map((s) => ({
        ...s,
        slot_id: petaSlot.get(s.slot_id as number),
        jenjang_id: s.jenjang_id === null ? null : petaJenjang.get(s.jenjang_id as number),
      }))
      .filter((s) => s.slot_id && s.jenjang_id !== undefined)
    if (isi.length) cek(await admin.from('jadwal_sel').insert(isi))
  }
  const mapel = (cek(await admin.from('jadwal_mapel').select('jenjang_id, nama, grup, pengajar_id, urutan').eq('jadwal_id', sumberId)) ??
    []) as Record<string, unknown>[]
  const mIsi = mapel
    .map((m) => ({ ...m, jadwal_id: j.id, jenjang_id: petaJenjang.get(m.jenjang_id as number) }))
    .filter((m) => m.jenjang_id)
  if (mIsi.length) cek(await admin.from('jadwal_mapel').insert(mIsi))
  const pola = (cek(await admin.from('jadwal_mapel_pola').select('jenjang_id, hari, mulai, selesai, urutan').eq('jadwal_id', sumberId)) ??
    []) as Record<string, unknown>[]
  const pIsi = pola
    .map((p) => ({ ...p, jadwal_id: j.id, jenjang_id: petaJenjang.get(p.jenjang_id as number) }))
    .filter((p) => p.jenjang_id)
  if (pIsi.length) cek(await admin.from('jadwal_mapel_pola').insert(pIsi))
  segarkan(institusiId)
  return j.id
}

export async function simpanInfoJadwal(
  institusiId: number,
  jadwalId: number,
  input: { judul: string; mulaiSem1: string | null; mulaiSem2: string | null }
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
    const tgl = (v: string | null) => {
      if (!v) return null
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Tanggal tidak valid.')
      return v
    }
    cek(
      await db()
        .from('jadwal')
        .update({
          judul: teks(input.judul, 160, 'Judul'),
          mulai_sem1: tgl(input.mulaiSem1),
          mulai_sem2: tgl(input.mulaiSem2),
          updated_at: new Date().toISOString(),
        })
        .eq('id', jadwalId)
    )
    segarkan(institusiId)
    return {}
  })
}

export async function hapusJadwal(institusiId: number, jadwalId: number) {
  return jalan(async () => {
    await cekAdminJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
    cek(await db().from('jadwal').delete().eq('id', jadwalId))
    segarkan(institusiId)
    return {}
  })
}

export async function simpanBlok(institusiId: number, jadwalId: number, input: { pic: Pic[]; ekskul: Ekskul[]; catatan: string[] }) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
    if (input.pic.length > 30 || input.ekskul.length > 50 || input.catatan.length > 40) throw new Error('Daftar terlalu panjang.')
    const pic = input.pic
      .map((p) => ({ peran: teks(p.peran, 60, 'Peran PIC'), nama: teks(p.nama, 120, 'Nama PIC') }))
      .filter((p) => p.peran || p.nama)
    const ekskul = input.ekskul
      .map((e) => ({
        nama: teks(e.nama, 80, 'Nama ekskul'),
        hari: teks(e.hari, 60, 'Hari ekskul'),
        jam: teks(e.jam, 40, 'Jam ekskul'),
        pengajar: teks(e.pengajar, 120, 'Pengajar ekskul'),
      }))
      .filter((e) => e.nama || e.hari || e.jam || e.pengajar)
    const catatan = input.catatan.map((c) => teks(c, 400, 'Catatan')).filter(Boolean)
    cek(await db().from('jadwal').update({ pic, ekskul, catatan, updated_at: new Date().toISOString() }).eq('id', jadwalId))
    segarkan(institusiId)
    return {}
  })
}

// ============================================================
// JENJANG
// ============================================================

export async function simpanJenjang(
  institusiId: number,
  jadwalId: number,
  daftar: { id?: number; nama: string; kelas: string }[]
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
    if (!daftar.length) throw new Error('Minimal satu jenjang.')
    if (daftar.length > 12) throw new Error('Maksimal 12 jenjang.')
    const admin = db()
    const lama = (cek(await admin.from('jadwal_jenjang').select('id').eq('jadwal_id', jadwalId)) ?? []) as { id: number }[]
    const idLama = new Set(lama.map((x) => x.id))
    const dipertahankan = new Set<number>()
    for (const [i, d] of daftar.entries()) {
      const nama = teks(d.nama, 60, 'Nama jenjang')
      if (!nama) throw new Error('Nama jenjang wajib diisi.')
      const kelas = teks(d.kelas, 60, 'Kelas')
      if (d.id && idLama.has(d.id)) {
        cek(await admin.from('jadwal_jenjang').update({ nama, kelas, urutan: i }).eq('id', d.id))
        dipertahankan.add(d.id)
      } else {
        const b = cek(
          await admin.from('jadwal_jenjang').insert({ jadwal_id: jadwalId, nama, kelas, urutan: i }).select('id').single()
        ) as { id: number }
        // jenjang baru langsung dapat daftar mapel contoh (bisa diedit)
        const contoh = contohMapelUntuk(nama).map((m, k) => ({ jadwal_id: jadwalId, jenjang_id: b.id, nama: m.nama, grup: m.grup, urutan: k }))
        if (contoh.length) cek(await admin.from('jadwal_mapel').insert(contoh))
      }
    }
    const hapus = Array.from(idLama).filter((id) => !dipertahankan.has(id))
    if (hapus.length) cek(await admin.from('jadwal_jenjang').delete().in('id', hapus))
    segarkan(institusiId)
    return {}
  })
}

// ============================================================
// SLOT (baris waktu)
// ============================================================

export type InputSlot = { id?: number; tipe: TipeSlot; mulai: string; selesai: string; judul: string; hari: number[] }

export async function simpanSlot(institusiId: number, jadwalId: number, input: InputSlot) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
    if (!['kegiatan_bersama', 'per_jenjang', 'istirahat'].includes(input.tipe)) throw new Error('Tipe slot tidak valid.')
    jamValid(input.mulai, input.selesai)
    const hari = Array.from(new Set(input.hari.map(Number))).filter(hariValid).sort()
    if (!hari.length) throw new Error('Pilih minimal satu hari.')
    const isi = {
      tipe: input.tipe,
      mulai: input.mulai,
      selesai: input.selesai,
      judul: teks(input.judul, 160, 'Nama kegiatan'),
      hari,
    }
    const admin = db()
    if (input.id) {
      const { row } = await anakMilik(institusiId, 'jadwal_slot', input.id)
      if (row.jadwal_id !== jadwalId) throw new Error('Slot tidak ditemukan.')
      cek(await admin.from('jadwal_slot').update(isi).eq('id', input.id))
    } else {
      cek(await admin.from('jadwal_slot').insert({ ...isi, jadwal_id: jadwalId, urutan: keMenit(input.mulai) }))
    }
    segarkan(institusiId)
    return {}
  })
}

export async function hapusSlot(institusiId: number, slotId: number) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await anakMilik(institusiId, 'jadwal_slot', slotId)
    cek(await db().from('jadwal_slot').delete().eq('id', slotId))
    segarkan(institusiId)
    return {}
  })
}

// ============================================================
// SEL
// ============================================================

export async function simpanSel(
  institusiId: number,
  input: { slotId: number; hari: number; jenjangId: number | null; kegiatan: string; pengajarId: number | null }
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const { row: slot, jadwal } = await anakMilik(institusiId, 'jadwal_slot', input.slotId)
    if (!hariValid(input.hari)) throw new Error('Hari tidak valid.')
    if (input.jenjangId !== null) {
      const jj = await anakMilik(institusiId, 'jadwal_jenjang', input.jenjangId)
      if (jj.row.jadwal_id !== slot.jadwal_id) throw new Error('Jenjang tidak ditemukan.')
    }
    await pengajarMilik(institusiId, input.pengajarId)
    const kegiatan = teks(input.kegiatan, 160, 'Kegiatan')
    const admin = db()
    let q = admin.from('jadwal_sel').select('id').eq('slot_id', input.slotId).eq('hari', input.hari)
    q = input.jenjangId === null ? q.is('jenjang_id', null) : q.eq('jenjang_id', input.jenjangId)
    const ada = (await q.maybeSingle()).data as { id: number } | null

    if (!kegiatan && !input.pengajarId) {
      if (ada) cek(await admin.from('jadwal_sel').delete().eq('id', ada.id))
      segarkan(institusiId)
      return {}
    }
    let peringatan: string[] = []
    if (input.pengajarId && (slot.hari as number[]).includes(input.hari)) {
      peringatan = await peringatanBentrok(institusiId, jadwal.tahun_ajaran, {
        kandidat: {
          kunci: 'baru',
          pengajarId: input.pengajarId,
          hari: input.hari,
          mulai: String(slot.mulai).slice(0, 5),
          selesai: String(slot.selesai).slice(0, 5),
          label: `${kegiatan || String(slot.judul) || 'sesi ini'} (${rentangJam(String(slot.mulai), String(slot.selesai))})`,
        },
        buang: ada ? `sel-${ada.id}` : null,
      })
      if (peringatan.length && (await blokirBentrok(institusiId))) {
        throw new Error(`Tidak disimpan karena pengajar bentrok (aturan blokir). ${peringatan[0]}`)
      }
    }
    const isi = { kegiatan, pengajar_id: input.pengajarId }
    if (ada) {
      cek(await admin.from('jadwal_sel').update(isi).eq('id', ada.id))
    } else {
      cek(await admin.from('jadwal_sel').insert({ ...isi, slot_id: input.slotId, hari: input.hari, jenjang_id: input.jenjangId }))
    }
    segarkan(institusiId)
    return { peringatan }
  })
}

// ============================================================
// PENGAJAR & PENGATURAN (admin)
// ============================================================

export async function simpanPengajar(
  institusiId: number,
  input: { id?: number; nama: string; warna: string; mapel: string }
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    if (!WARNA.some((w) => w.key === input.warna)) throw new Error('Warna tidak valid.')
    const mapel = teks(input.mapel, 200, 'Mapel diampu')
    const nama = teks(input.nama, 120, 'Nama')
    const admin = db()
    if (input.id) {
      const r = await admin.from('jadwal_pengajar').select('institusi_id, user_id').eq('id', input.id).maybeSingle()
      if (!r.data || r.data.institusi_id !== institusiId) throw new Error('Pengajar tidak ditemukan.')
      const ubah: Record<string, string> = { warna: input.warna, mapel }
      if (!r.data.user_id) {
        if (!nama) throw new Error('Nama pengajar wajib diisi.')
        ubah.nama = nama
      }
      cek(await admin.from('jadwal_pengajar').update(ubah).eq('id', input.id))
    } else {
      if (!nama) throw new Error('Nama pengajar wajib diisi.')
      const b = cek(
        await admin
          .from('jadwal_pengajar')
          .insert({ institusi_id: institusiId, user_id: null, nama, warna: input.warna, mapel })
          .select('id')
          .single()
      ) as { id: number }
      segarkan(institusiId)
      return { id: b.id }
    }
    segarkan(institusiId)
    return { id: input.id }
  })
}

export async function hapusPengajar(institusiId: number, id: number) {
  return jalan(async () => {
    await cekAdminJadwal(institusiId)
    const admin = db()
    const r = await admin.from('jadwal_pengajar').select('institusi_id, user_id').eq('id', id).maybeSingle()
    if (!r.data || r.data.institusi_id !== institusiId) throw new Error('Pengajar tidak ditemukan.')
    if (r.data.user_id) throw new Error('Pengajar dari akun guru tidak bisa dihapus di sini (otomatis dari data guru).')
    cek(await admin.from('jadwal_pengajar').delete().eq('id', id))
    segarkan(institusiId)
    return {}
  })
}

export async function simpanPengaturan(
  institusiId: number,
  input: { pertemuanPerMinggu: number; aturan: 'peringatan' | 'blokir'; mingguPerSemester: number }
) {
  return jalan(async () => {
    await cekAdminJadwal(institusiId)
    const n = Math.round(Number(input.pertemuanPerMinggu))
    const w = Math.round(Number(input.mingguPerSemester))
    if (!(n >= 1 && n <= 14)) throw new Error('Pertemuan per minggu 1–14.')
    if (!(w >= 1 && w <= 30)) throw new Error('Minggu per semester 1–30.')
    if (input.aturan !== 'peringatan' && input.aturan !== 'blokir') throw new Error('Aturan tidak valid.')
    cek(
      await db()
        .from('jadwal_pengaturan')
        .upsert(
          { institusi_id: institusiId, pertemuan_per_minggu: n, aturan: input.aturan, minggu_per_semester: w, updated_at: new Date().toISOString() },
          { onConflict: 'institusi_id' }
        )
    )
    segarkan(institusiId)
    return {}
  })
}

// ============================================================
// MAPEL UMUM
// ============================================================

export async function simpanDaftarMapel(
  institusiId: number,
  jenjangId: number,
  daftar: { id?: number; nama: string; grup: string; pengajarId: number | null }[]
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const { row: jj } = await anakMilik(institusiId, 'jadwal_jenjang', jenjangId)
    if (daftar.length > 40) throw new Error('Maksimal 40 mapel per jenjang.')
    const admin = db()
    const lama = (cek(await admin.from('jadwal_mapel').select('id').eq('jenjang_id', jenjangId)) ?? []) as { id: number }[]
    const idLama = new Set(lama.map((x) => x.id))
    const tetap = new Set<number>()
    for (const [i, m] of daftar.entries()) {
      const nama = teks(m.nama, 80, 'Nama mapel')
      if (!nama) throw new Error('Nama mapel wajib diisi.')
      await pengajarMilik(institusiId, m.pengajarId)
      const isi = { nama, grup: teks(m.grup, 60, 'Grup'), pengajar_id: m.pengajarId, urutan: i }
      if (m.id && idLama.has(m.id)) {
        cek(await admin.from('jadwal_mapel').update(isi).eq('id', m.id))
        tetap.add(m.id)
      } else {
        cek(await admin.from('jadwal_mapel').insert({ ...isi, jadwal_id: jj.jadwal_id, jenjang_id: jenjangId }))
      }
    }
    const hapus = Array.from(idLama).filter((id) => !tetap.has(id))
    if (hapus.length) cek(await admin.from('jadwal_mapel').delete().in('id', hapus))
    segarkan(institusiId)
    return {}
  })
}

/** Simpan pola pertemuan mingguan (hari + jam) satu jenjang. */
export async function simpanPola(
  institusiId: number,
  jenjangId: number,
  daftar: { id?: number; hari: number; mulai: string; selesai: string }[]
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const { row: jj } = await anakMilik(institusiId, 'jadwal_jenjang', jenjangId)
    if (daftar.length > 14) throw new Error('Maksimal 14 pertemuan per minggu.')
    for (const p of daftar) {
      if (!hariValid(Number(p.hari))) throw new Error('Hari tidak valid.')
      jamValid(p.mulai, p.selesai)
    }
    const { pengaturan } = await muatPengaturan(institusiId)
    const cp = cekPertemuan(daftar.length, pengaturan.pertemuanPerMinggu)
    if (!cp.ok && pengaturan.aturan === 'blokir') throw new Error(`${cp.pesan} Aturan diatur "blokir", jadi tidak disimpan.`)

    const admin = db()
    const lama = (cek(await admin.from('jadwal_mapel_pola').select('id').eq('jenjang_id', jenjangId)) ?? []) as { id: number }[]
    const idLama = new Set(lama.map((x) => x.id))
    const tetap = new Set<number>()
    const urut = [...daftar].sort((a, b) => a.hari - b.hari || keMenit(a.mulai) - keMenit(b.mulai))
    for (const [i, p] of urut.entries()) {
      const isi = { hari: Number(p.hari), mulai: p.mulai, selesai: p.selesai, urutan: i }
      if (p.id && idLama.has(p.id)) {
        cek(await admin.from('jadwal_mapel_pola').update(isi).eq('id', p.id))
        tetap.add(p.id)
      } else {
        cek(await admin.from('jadwal_mapel_pola').insert({ ...isi, jadwal_id: jj.jadwal_id, jenjang_id: jenjangId }))
      }
    }
    const hapus = Array.from(idLama).filter((id) => !tetap.has(id))
    if (hapus.length) cek(await admin.from('jadwal_mapel_pola').delete().in('id', hapus))
    segarkan(institusiId)
    return { peringatan: cp.ok ? [] : [cp.pesan!] }
  })
}

export async function simpanPertemuan(
  institusiId: number,
  input: { polaId: number; semester: number; minggu: number; mapelId: number | null; pengajarId: number | null }
) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const { row: pola, jadwal } = await anakMilik(institusiId, 'jadwal_mapel_pola', input.polaId)
    if (input.semester !== 1 && input.semester !== 2) throw new Error('Semester tidak valid.')
    if (!(Number.isInteger(input.minggu) && input.minggu >= 1 && input.minggu <= 30)) throw new Error('Minggu tidak valid.')
    if (input.mapelId) {
      const m = await anakMilik(institusiId, 'jadwal_mapel', input.mapelId)
      if (m.row.jenjang_id !== pola.jenjang_id) throw new Error('Mapel bukan milik jenjang ini.')
    }
    await pengajarMilik(institusiId, input.pengajarId)
    const admin = db()
    if (!input.mapelId && !input.pengajarId) {
      cek(
        await admin
          .from('jadwal_pertemuan')
          .delete()
          .eq('pola_id', input.polaId)
          .eq('semester', input.semester)
          .eq('minggu_ke', input.minggu)
      )
      segarkan(institusiId)
      return {}
    }
    const pengajarEfektif =
      input.pengajarId ??
      (input.mapelId
        ? ((await admin.from('jadwal_mapel').select('pengajar_id').eq('id', input.mapelId).maybeSingle()).data?.pengajar_id as
            | number
            | null) ?? null
        : null)
    let peringatan: string[] = []
    if (pengajarEfektif) {
      const lama = (
        await admin
          .from('jadwal_pertemuan')
          .select('id')
          .eq('pola_id', input.polaId)
          .eq('semester', input.semester)
          .eq('minggu_ke', input.minggu)
          .maybeSingle()
      ).data as { id: number } | null
      const mulai = String(pola.mulai).slice(0, 5)
      const selesai = String(pola.selesai).slice(0, 5)
      peringatan = await peringatanBentrok(institusiId, jadwal.tahun_ajaran, {
        kandidat: {
          kunci: 'baru',
          pengajarId: pengajarEfektif,
          hari: pola.hari as number,
          mulai,
          selesai,
          label: `Mapel umum smt ${input.semester} minggu ${input.minggu} (${rentangJam(mulai, selesai)})`,
          minggu: `${input.semester}-${input.minggu}`,
        },
        buang: lama ? `pt-${lama.id}` : null,
      })
      if (peringatan.length && (await blokirBentrok(institusiId))) {
        throw new Error(`Tidak disimpan karena pengajar bentrok (aturan blokir). ${peringatan[0]}`)
      }
    }
    cek(
      await admin.from('jadwal_pertemuan').upsert(
        {
          jadwal_id: pola.jadwal_id,
          jenjang_id: pola.jenjang_id,
          pola_id: input.polaId,
          semester: input.semester,
          minggu_ke: input.minggu,
          mapel_id: input.mapelId,
          pengajar_id: input.pengajarId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'pola_id,semester,minggu_ke' }
      )
    )
    segarkan(institusiId)
    return { peringatan }
  })
}

/** Isi pertemuan satu semester dengan saran rotasi (menimpa isi lama jenjang tsb). */
export async function terapkanRotasi(institusiId: number, jenjangId: number, semester: number, mulaiDari = 0) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const { row: jj, jadwal } = await anakMilik(institusiId, 'jadwal_jenjang', jenjangId)
    if (semester !== 1 && semester !== 2) throw new Error('Semester tidak valid.')
    const admin = db()
    const [mapel, pola, { pengaturan }] = await Promise.all([
      admin.from('jadwal_mapel').select('id, pengajar_id').eq('jenjang_id', jenjangId).order('urutan').order('id'),
      admin.from('jadwal_mapel_pola').select('id').eq('jenjang_id', jenjangId).order('urutan').order('id'),
      muatPengaturan(institusiId),
    ])
    const m = (mapel.data ?? []).map((x) => ({ id: x.id as number, pengajarId: (x.pengajar_id as number) ?? null }))
    const p = (pola.data ?? []).map((x) => x.id as number)
    if (!m.length) throw new Error('Isi dulu daftar mapel jenjang ini.')
    if (!p.length) throw new Error('Atur dulu hari & jam pertemuan jenjang ini.')
    const isi = saranRotasi(m, p, pengaturan.mingguPerSemester, mulaiDari)
    cek(await admin.from('jadwal_pertemuan').delete().eq('jenjang_id', jenjangId).eq('semester', semester))
    const baris = isi.map((x) => ({
      jadwal_id: jj.jadwal_id,
      jenjang_id: jenjangId,
      pola_id: x.polaId,
      semester,
      minggu_ke: x.minggu,
      mapel_id: x.mapelId,
      pengajar_id: x.pengajarId,
    }))
    for (let i = 0; i < baris.length; i += 200) cek(await admin.from('jadwal_pertemuan').insert(baris.slice(i, i + 200)))
    const peringatan = await peringatanBentrok(institusiId, jadwal.tahun_ajaran, { saring: (k) => k.startsWith('pt-') })
    segarkan(institusiId)
    return { jumlah: baris.length, peringatan }
  })
}

export async function kosongkanPertemuan(institusiId: number, jenjangId: number, semester: number) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    await anakMilik(institusiId, 'jadwal_jenjang', jenjangId)
    cek(await db().from('jadwal_pertemuan').delete().eq('jenjang_id', jenjangId).eq('semester', semester))
    segarkan(institusiId)
    return {}
  })
}

// ============================================================
// BADAL (guru pengganti sementara per tanggal)
// ============================================================

/**
 * Catat / ubah badal satu sesi pada satu tanggal. Sesi = sel jadwal tetap
 * (selId) atau pertemuan mapel umum (pertemuanId). Jadwal tetap tidak
 * berubah. Bentrok pengganti hanya peringatan.
 */
export async function simpanBadal(
  institusiId: number,
  input: { selId?: number | null; pertemuanId?: number | null; tanggal: string; penggantiId: number; alasan: string }
) {
  return jalan(async () => {
    const akses = await cekEditJadwal(institusiId)
    const tanggal = String(input.tanggal ?? '')
    if (!isoValid(tanggal)) throw new Error('Tanggal tidak valid.')
    if (!input.penggantiId) throw new Error('Pilih guru pengganti.')
    await pengajarMilik(institusiId, input.penggantiId)
    const alasan = teks(input.alasan, 200, 'Alasan')
    const admin = db()

    let jadwalId: number
    let ta: string
    let asli: number | null
    let mulai: string
    let selesai: string
    if (input.selId) {
      const sel = cek(await admin.from('jadwal_sel').select('id, slot_id, hari, pengajar_id').eq('id', input.selId).maybeSingle())
      if (!sel) throw new Error('Sesi tidak ditemukan. Muat ulang halaman.')
      const { row: slot, jadwal } = await anakMilik(institusiId, 'jadwal_slot', sel.slot_id as number)
      if (!((slot.hari as number[]) ?? []).map(Number).includes(sel.hari as number)) throw new Error('Sesi ini tidak aktif di hari itu.')
      if (hariIso(tanggal) !== sel.hari) throw new Error(`Tanggal harus hari ${namaHari(sel.hari as number)}.`)
      jadwalId = slot.jadwal_id as number
      ta = jadwal.tahun_ajaran as string
      asli = (sel.pengajar_id as number) ?? null
      mulai = String(slot.mulai).slice(0, 5)
      selesai = String(slot.selesai).slice(0, 5)
    } else if (input.pertemuanId) {
      const { row: pt, jadwal } = await anakMilik(institusiId, 'jadwal_pertemuan', input.pertemuanId)
      const [pola, info, mapel] = await Promise.all([
        admin.from('jadwal_mapel_pola').select('hari, mulai, selesai').eq('id', pt.pola_id as number).maybeSingle(),
        admin.from('jadwal').select('mulai_sem1, mulai_sem2').eq('id', pt.jadwal_id as number).single(),
        pt.mapel_id
          ? admin.from('jadwal_mapel').select('pengajar_id').eq('id', pt.mapel_id as number).maybeSingle()
          : Promise.resolve({ data: null }),
      ])
      if (!pola.data) throw new Error('Pertemuan tidak ditemukan.')
      if (hariIso(tanggal) !== pola.data.hari) throw new Error(`Tanggal harus hari ${namaHari(pola.data.hari as number)}.`)
      const mulaiSem = (pt.semester === 1 ? info.data?.mulai_sem1 : info.data?.mulai_sem2) as string | null
      if (!mulaiSem) throw new Error('Tanggal mulai semester belum diisi (Judul & semester), jadi badal mapel umum belum bisa dicatat.')
      if (mingguKeIso(mulaiSem, tanggal) !== pt.minggu_ke)
        throw new Error(`Tanggal itu bukan minggu ke-${pt.minggu_ke} semester ${pt.semester}.`)
      jadwalId = pt.jadwal_id as number
      ta = jadwal.tahun_ajaran as string
      asli = (pt.pengajar_id as number) ?? ((mapel.data?.pengajar_id as number) ?? null)
      mulai = String(pola.data.mulai).slice(0, 5)
      selesai = String(pola.data.selesai).slice(0, 5)
    } else {
      throw new Error('Sesi tidak dipilih.')
    }
    if (!asli) throw new Error('Sesi ini belum punya pengajar, jadi tidak perlu badal. Isi pengajarnya saja.')
    if (asli === input.penggantiId) throw new Error('Pengganti sama dengan pengajar aslinya.')

    let q = admin.from('jadwal_badal').select('id').eq('tanggal', tanggal)
    q = input.selId ? q.eq('sel_id', input.selId) : q.eq('pertemuan_id', input.pertemuanId!)
    const ada = cek(await q.maybeSingle()) as { id: number } | null

    const peringatan = await bentrokBadal(institusiId, ta, {
      tanggal,
      penggantiId: input.penggantiId,
      mulai,
      selesai,
      kecualiBadalId: ada?.id,
    })
    const isi = { pengajar_asli_id: asli, pengganti_id: input.penggantiId, alasan }
    if (ada) {
      cek(await admin.from('jadwal_badal').update(isi).eq('id', ada.id))
    } else {
      cek(
        await admin.from('jadwal_badal').insert({
          ...isi,
          institusi_id: institusiId,
          jadwal_id: jadwalId,
          tanggal,
          sel_id: input.selId ?? null,
          pertemuan_id: input.selId ? null : input.pertemuanId,
          dibuat_oleh: akses.userId,
        })
      )
    }
    segarkan(institusiId)
    return { peringatan }
  })
}

export async function hapusBadal(institusiId: number, id: number) {
  return jalan(async () => {
    await cekEditJadwal(institusiId)
    const admin = db()
    const r = await admin.from('jadwal_badal').select('institusi_id').eq('id', id).maybeSingle()
    if (!r.data || r.data.institusi_id !== institusiId) throw new Error('Badal tidak ditemukan.')
    cek(await admin.from('jadwal_badal').delete().eq('id', id))
    segarkan(institusiId)
    return {}
  })
}
