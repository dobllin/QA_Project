'use server'

// ============================================================
// FILE: app/institusi/[id]/rapor/deskripsi/actions.ts
//
// Terapkan template deskripsi ke banyak santri & edit teks per santri.
//
// ATURAN
//  - Hanya menulis rapor_nilai.template_id dan kolom teks manual
//    (keterangan_manual / catatan). Nilai, predikat, absen: tidak disentuh.
//  - Teks yang sudah diedit manual TIDAK tertimpa, kecuali pemanggil
//    meminta `timpa: true` (UI: "Timpa juga yang sudah diedit manual?",
//    default tidak).
//  - Rapor final dilewati. Rapor yang belum ada dibuat dulu (draf).
// ============================================================

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/utils/supabase/admin'
import { bolehSantri, cekAkses, muatConfig } from '@/lib/rapor/server'
import type { JenisDokumen, JenisPenilaian } from '@/lib/rapor/template'
import { cocokTarget, kolomManual } from '@/lib/rapor/deskripsi'
import { bukaRapor } from '../actions'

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

export type InputTerapkan = {
  periodeId: number
  jenis: JenisDokumen
  penilaian: JenisPenilaian
  /** Baris rapor yang dikenai (mode cepat = semua baris). */
  barisKeys: string[]
  /** Template per santri. templateId null = lepas template (sel kembali kosong/otomatis). */
  pasangan: { santriId: string; templateId: number | null }[]
  /** Timpa juga teks yang sudah diedit manual? Default UI: tidak. */
  timpa: boolean
}

export async function terapkanTemplate(institusiId: number, input: InputTerapkan) {
  return jalan(async () => {
    const akses = await cekAkses(institusiId)
    if (!JENIS_OK.includes(input.jenis) || !PENILAIAN_OK.includes(input.penilaian)) {
      throw new Error('Jenis rapor tidak valid.')
    }
    if (!input.pasangan.length) throw new Error('Pilih minimal satu santri.')
    if (!input.barisKeys.length) throw new Error('Pilih baris rapor.')

    const config = await muatConfig(institusiId)
    const kunciSah = new Set(config.baris[input.jenis].map((b) => b.key))
    if (input.barisKeys.some((k) => !kunciSah.has(k))) throw new Error('Baris rapor tidak ditemukan di pengaturan.')

    const admin = createAdminClient()

    // Template harus milik institusi ini, terlihat oleh pemanggil, dan cocok target.
    const tplIds = Array.from(new Set(input.pasangan.map((p) => p.templateId).filter((x): x is number => x !== null)))
    if (tplIds.length) {
      const { data: tpl, error } = await admin
        .from('rapor_template')
        .select('id, institusi_id, pemilik_id, target')
        .in('id', tplIds)
      if (error) throw new Error(error.message)
      if ((tpl ?? []).length !== tplIds.length) throw new Error('Template tidak ditemukan.')
      for (const t of tpl ?? []) {
        if (t.institusi_id !== institusiId) throw new Error('Template bukan milik institusi ini.')
        if (t.pemilik_id && t.pemilik_id !== akses.userId && !akses.isAdmin) throw new Error('Template milik guru lain.')
        if (!cocokTarget(t.target as string, input.jenis)) throw new Error('Template ini bukan untuk jenis rapor ini.')
      }
    }

    for (const p of input.pasangan) {
      if (!bolehSantri(akses, p.santriId)) throw new Error('Ada santri yang bukan binaan Anda.')
    }

    // Rapor per santri (buat dulu bila belum ada).
    const santriIds = input.pasangan.map((p) => p.santriId)
    const { data: ada, error: eAda } = await admin
      .from('rapor')
      .select('id, santri_id, status')
      .eq('institusi_id', institusiId)
      .eq('periode_id', input.periodeId)
      .eq('jenis_dokumen', input.jenis)
      .eq('jenis_penilaian', input.penilaian)
      .in('santri_id', santriIds)
    if (eAda) throw new Error(eAda.message)
    const raporPer = new Map((ada ?? []).map((r) => [r.santri_id as string, { id: r.id as string, status: r.status as string }]))
    let raporBaru = 0
    for (const sid of santriIds) {
      if (raporPer.has(sid)) continue
      const r = await bukaRapor(institusiId, {
        santriId: sid,
        periodeId: input.periodeId,
        jenis: input.jenis,
        penilaian: input.penilaian,
      })
      if (!r.ok) throw new Error(r.error)
      raporPer.set(sid, { id: r.id, status: 'draft' })
      raporBaru++
    }

    const kolom = kolomManual(input.jenis)
    const draf = input.pasangan.filter((p) => raporPer.get(p.santriId)?.status !== 'final')
    const dilewatiFinal = input.pasangan.length - draf.length
    const raporIds = draf.map((p) => raporPer.get(p.santriId)!.id)

    // Teks manual yang sudah ada.
    const manual = new Set<string>()
    if (raporIds.length) {
      for (let i = 0; i < raporIds.length; i += 200) {
        const { data, error } = await admin
          .from('rapor_nilai')
          .select(`rapor_id, baris_key, ${kolom}`)
          .in('rapor_id', raporIds.slice(i, i + 200))
          .eq('kolom', 'nilai')
          .in('baris_key', input.barisKeys)
        if (error) throw new Error(error.message)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const n of (data ?? []) as any[]) {
          if (typeof n[kolom] === 'string' && n[kolom].trim()) manual.add(`${n.rapor_id}|${n.baris_key}`)
        }
      }
    }

    const now = new Date().toISOString()
    const rows: Record<string, unknown>[] = []
    let dilewatiManual = 0
    for (const p of draf) {
      const raporId = raporPer.get(p.santriId)!.id
      for (const key of input.barisKeys) {
        const adaManual = manual.has(`${raporId}|${key}`)
        if (adaManual && !input.timpa) {
          dilewatiManual++
          continue
        }
        const row: Record<string, unknown> = {
          rapor_id: raporId,
          baris_key: key,
          kolom: 'nilai',
          template_id: p.templateId,
          updated_at: now,
        }
        if (adaManual) row[kolom] = null // timpa = buang teks manual
        rows.push(row)
      }
    }
    // Upsert hanya kolom di atas; nilai/predikat/dll di baris yang sudah ada tetap.
    // Baris dengan & tanpa kolom manual dipisah supaya bentuk tiap batch seragam.
    const denganManual = rows.filter((r) => kolom in r)
    const tanpaManual = rows.filter((r) => !(kolom in r))
    for (const batch of [denganManual, tanpaManual]) {
      for (let i = 0; i < batch.length; i += 500) {
        const { error } = await admin
          .from('rapor_nilai')
          .upsert(batch.slice(i, i + 500), { onConflict: 'rapor_id,baris_key,kolom' })
        if (error) {
          if (/template_id/.test(error.message)) {
            throw new Error('Database template belum disiapkan. Jalankan supabase/rapor-template.sql di Supabase.')
          }
          throw new Error(error.message)
        }
      }
    }
    if (raporIds.length) {
      for (let i = 0; i < raporIds.length; i += 200) {
        await admin.from('rapor').update({ updated_at: now }).in('id', raporIds.slice(i, i + 200))
      }
    }
    revalidatePath(`/institusi/${institusiId}/rapor`, 'layout')
    const santriDiterapkan = new Set(
      rows.map((r) => r.rapor_id as string)
    ).size
    return { sel: rows.length, santri: santriDiterapkan, dilewatiManual, dilewatiFinal, raporBaru }
  })
}

/**
 * Simpan teks manual satu santri di satu baris. teks null/kosong =
 * "Kembalikan ke template" (pakai teks template/otomatis lagi).
 */
export async function simpanTeksDeskripsi(
  institusiId: number,
  input: { raporId: string; barisKey: string; teks: string | null }
) {
  return jalan(async () => {
    const akses = await cekAkses(institusiId)
    const admin = createAdminClient()
    const { data: r, error } = await admin
      .from('rapor')
      .select('id, institusi_id, santri_id, jenis_dokumen, status')
      .eq('id', input.raporId)
      .single()
    if (error || !r) throw new Error('Rapor tidak ditemukan.')
    if (r.institusi_id !== institusiId) throw new Error('Rapor bukan milik institusi ini.')
    if (!bolehSantri(akses, r.santri_id as string)) throw new Error('Santri ini bukan binaan Anda.')
    if (r.status === 'final') throw new Error('Rapor sudah final. Minta admin membuka kembali untuk mengubah.')
    const jenis = r.jenis_dokumen as JenisDokumen
    const config = await muatConfig(institusiId)
    if (!config.baris[jenis].some((b) => b.key === input.barisKey)) throw new Error('Baris rapor tidak ditemukan.')
    const teks = input.teks?.trim() || null
    if (teks && teks.length > 2000) throw new Error('Teks maksimal 2000 huruf.')
    const now = new Date().toISOString()
    const { error: e2 } = await admin.from('rapor_nilai').upsert(
      { rapor_id: r.id, baris_key: input.barisKey, kolom: 'nilai', [kolomManual(jenis)]: teks, updated_at: now },
      { onConflict: 'rapor_id,baris_key,kolom' }
    )
    if (e2) throw new Error(e2.message)
    await admin.from('rapor').update({ updated_at: now }).eq('id', r.id)
    revalidatePath(`/institusi/${institusiId}/rapor`, 'layout')
    return {}
  })
}
