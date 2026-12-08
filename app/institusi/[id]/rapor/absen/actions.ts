'use server'

// ============================================================
// FILE: app/institusi/[id]/rapor/absen/actions.ts
//
// Absen per mata pelajaran. Mapel = baris rapor (Pengaturan rapor).
// Hak akses mengikuti rapor: admin semua santri, ustadz/ustadzah
// hanya santri ampuan / wali kelasnya. Tabel kehadiran harian
// (halaqoh) tidak disentuh.
// ============================================================

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/utils/supabase/admin'
import { bolehSantri, cekAkses, muatConfig } from '@/lib/rapor/server'

export type StatusAbsen = 'hadir' | 'izin' | 'sakit' | 'alpha'
type Hasil = { ok: true } | { ok: false; error: string }

type Target = { jenis: string; barisKey: string; tanggal: string }

async function periksa(institusiId: number, t: Target, santriIds: string[]) {
  const akses = await cekAkses(institusiId)
  if (t.jenis !== 'formal' && t.jenis !== 'mahad') throw new Error('Jenis rapor tidak valid.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.tanggal)) throw new Error('Tanggal tidak valid.')
  const config = await muatConfig(institusiId)
  if (!config.baris[t.jenis].some((b) => b.key === t.barisKey && b.label)) {
    throw new Error('Mata pelajaran tidak ditemukan di pengaturan rapor.')
  }
  const admin = createAdminClient()
  const { data: santri, error } = await admin.from('santri').select('id, institusi_id').in('id', santriIds)
  if (error) throw new Error(error.message)
  if ((santri ?? []).length !== new Set(santriIds).size) throw new Error('Santri tidak ditemukan.')
  for (const s of santri ?? []) {
    if (s.institusi_id !== institusiId) throw new Error('Santri bukan dari institusi ini.')
    if (!bolehSantri(akses, s.id as string)) throw new Error('Santri ini bukan binaan Anda.')
  }
  return { akses, admin }
}

const pesan = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Set status satu santri. status null = hapus catatan. */
export async function setAbsenMapel(
  institusiId: number,
  t: Target & { santriId: string; status: StatusAbsen | null }
): Promise<Hasil> {
  try {
    if (t.status !== null && !['hadir', 'izin', 'sakit', 'alpha'].includes(t.status)) {
      throw new Error('Status tidak valid.')
    }
    const { akses, admin } = await periksa(institusiId, t, [t.santriId])
    const kunci = { santri_id: t.santriId, jenis_dokumen: t.jenis, baris_key: t.barisKey, tanggal: t.tanggal }
    const { error } =
      t.status === null
        ? await admin.from('kehadiran_mapel').delete().match(kunci)
        : await admin.from('kehadiran_mapel').upsert(
            {
              ...kunci,
              institusi_id: institusiId,
              status: t.status,
              dicatat_oleh: akses.userId,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'santri_id,jenis_dokumen,baris_key,tanggal' }
          )
    if (error) throw new Error(error.message)
    revalidatePath(`/institusi/${institusiId}/rapor/absen`)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: pesan(e) }
  }
}

/** Tandai "hadir" untuk santri yang BELUM punya catatan di mapel & tanggal ini. */
export async function semuaHadirMapel(institusiId: number, t: Target & { santriIds: string[] }): Promise<Hasil> {
  try {
    if (!t.santriIds.length) return { ok: true }
    const { akses, admin } = await periksa(institusiId, t, t.santriIds)
    const { data: ada, error: e1 } = await admin
      .from('kehadiran_mapel')
      .select('santri_id')
      .eq('jenis_dokumen', t.jenis)
      .eq('baris_key', t.barisKey)
      .eq('tanggal', t.tanggal)
      .in('santri_id', t.santriIds)
    if (e1) throw new Error(e1.message)
    const sudah = new Set((ada ?? []).map((r) => r.santri_id as string))
    const now = new Date().toISOString()
    const baru = t.santriIds
      .filter((id) => !sudah.has(id))
      .map((id) => ({
        institusi_id: institusiId,
        santri_id: id,
        jenis_dokumen: t.jenis,
        baris_key: t.barisKey,
        tanggal: t.tanggal,
        status: 'hadir',
        dicatat_oleh: akses.userId,
        updated_at: now,
      }))
    if (baru.length) {
      const { error } = await admin.from('kehadiran_mapel').insert(baru)
      if (error) throw new Error(error.message)
    }
    revalidatePath(`/institusi/${institusiId}/rapor/absen`)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: pesan(e) }
  }
}
