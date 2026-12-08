'use server'

// ============================================================
// FILE: app/institusi/[id]/rapor/template/actions.ts
//
// Perpustakaan template deskripsi rapor.
//  - Guru (ustadz/ustadzah) mengelola template MILIKNYA.
//  - Admin institusi mengelola template BERSAMA (pemilik_id null) dan
//    batas nilai untuk saran template.
// Tabel rapor_template dibaca lewat service role; hak akses dicek di sini.
// ============================================================

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAdmin, cekAkses } from '@/lib/rapor/server'
import { gabungConfig } from '@/lib/rapor/template'
import { TEMPLATE_CONTOH, placeholderAsing, type BatasSaran, type TargetTemplate } from '@/lib/rapor/deskripsi'

type Hasil<T = object> = ({ ok: true } & T) | { ok: false; error: string }
async function jalan<T extends object>(fn: () => Promise<T>): Promise<Hasil<T>> {
  try {
    return { ok: true, ...(await fn()) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

const TARGET_OK: TargetTemplate[] = ['semua', 'capaian', 'keterangan', 'catatan']

function segarkan(institusiId: number) {
  revalidatePath(`/institusi/${institusiId}/rapor`, 'layout')
}

/** Ambil template + pastikan pemanggil boleh mengubahnya. */
async function templateBoleh(institusiId: number, id: number) {
  const akses = await cekAkses(institusiId)
  const admin = createAdminClient()
  const { data: t, error } = await admin
    .from('rapor_template')
    .select('id, institusi_id, pemilik_id')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!t || t.institusi_id !== institusiId) throw new Error('Template tidak ditemukan.')
  const milikSendiri = t.pemilik_id === akses.userId
  if (!milikSendiri && !akses.isAdmin) {
    throw new Error(t.pemilik_id ? 'Ini template milik guru lain.' : 'Template bersama hanya bisa diubah admin.')
  }
  return { akses, admin, t }
}

export type InputTemplate = {
  id?: number
  nama: string
  kategori: string
  teks: string
  target: TargetTemplate
  /** true = template bersama institusi (khusus admin). */
  bersama: boolean
}

export async function simpanTemplate(institusiId: number, input: InputTemplate) {
  return jalan(async () => {
    const nama = input.nama.trim()
    const kategori = input.kategori.trim()
    const teks = input.teks.trim()
    if (!nama) throw new Error('Nama template wajib diisi.')
    if (!kategori) throw new Error('Kategori wajib diisi.')
    if (!teks) throw new Error('Teks template wajib diisi.')
    if (nama.length > 80 || kategori.length > 60) throw new Error('Nama/kategori terlalu panjang.')
    if (teks.length > 2000) throw new Error('Teks template maksimal 2000 huruf.')
    if (!TARGET_OK.includes(input.target)) throw new Error('Target kolom tidak valid.')
    const asing = placeholderAsing(teks)
    if (asing.length) {
      throw new Error(
        `Placeholder tidak dikenal: ${asing.join(', ')}. Yang tersedia: {nama}, {mapel}, {kitab}, {nilai}, {predikat}, {semester}.`
      )
    }

    const now = new Date().toISOString()
    if (input.id) {
      const { akses, admin } = await templateBoleh(institusiId, input.id)
      if (input.bersama && !akses.isAdmin) throw new Error('Hanya admin yang bisa membuat template bersama.')
      const patch: Record<string, unknown> = { nama, kategori, teks, target: input.target, updated_at: now }
      // Admin boleh memindah template ke "bersama" atau sebaliknya ke miliknya.
      if (akses.isAdmin) patch.pemilik_id = input.bersama ? null : akses.userId
      const { error } = await admin.from('rapor_template').update(patch).eq('id', input.id)
      if (error) throw new Error(error.message)
      segarkan(institusiId)
      return { id: input.id }
    }

    const akses = await cekAkses(institusiId)
    if (input.bersama && !akses.isAdmin) throw new Error('Hanya admin yang bisa membuat template bersama.')
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('rapor_template')
      .insert({
        institusi_id: institusiId,
        pemilik_id: input.bersama ? null : akses.userId,
        nama,
        kategori,
        teks,
        target: input.target,
      })
      .select('id')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Gagal menyimpan template.')
    segarkan(institusiId)
    return { id: data.id as number }
  })
}

/**
 * Hapus template. Kalau masih dipakai di rapor dan `yakin` belum true,
 * TIDAK menghapus — kembalikan jumlah pemakaian supaya UI bisa
 * memperingatkan dulu. Setelah dihapus, sel yang memakainya kembali
 * kosong (teks manual guru tetap utuh).
 */
export async function hapusTemplate(institusiId: number, id: number, yakin: boolean) {
  return jalan(async () => {
    const { admin } = await templateBoleh(institusiId, id)
    const { count, error: e1 } = await admin
      .from('rapor_nilai')
      .select('id', { count: 'exact', head: true })
      .eq('template_id', id)
    if (e1) throw new Error(e1.message)
    const dipakai = count ?? 0
    if (dipakai > 0 && !yakin) return { dihapus: false, dipakai }
    const { error } = await admin.from('rapor_template').delete().eq('id', id)
    if (error) throw new Error(error.message)
    segarkan(institusiId)
    return { dihapus: true, dipakai }
  })
}

/** Buat ulang template contoh (bersama). Hanya bila institusi belum punya template sama sekali. */
export async function buatTemplateContoh(institusiId: number) {
  return jalan(async () => {
    await cekAdmin(institusiId)
    const admin = createAdminClient()
    const { count } = await admin
      .from('rapor_template')
      .select('id', { count: 'exact', head: true })
      .eq('institusi_id', institusiId)
    if ((count ?? 0) > 0) throw new Error('Institusi ini sudah punya template.')
    const { error } = await admin.from('rapor_template').insert(
      TEMPLATE_CONTOH.map((t, i) => ({
        institusi_id: institusiId,
        pemilik_id: null,
        nama: t.nama,
        kategori: t.kategori,
        teks: t.teks,
        target: 'semua',
        urutan: i + 1,
      }))
    )
    if (error) throw new Error(error.message)
    segarkan(institusiId)
    return {}
  })
}

/** Simpan batas nilai untuk SARAN kategori (admin). Bagian config lain tidak berubah. */
export async function simpanBatasSaran(institusiId: number, batas: BatasSaran[]) {
  return jalan(async () => {
    await cekAdmin(institusiId)
    const bersih = batas
      .map((b) => ({ min: Number(b.min), kategori: String(b.kategori ?? '').trim() }))
      .filter((b) => b.kategori)
    if (!bersih.length) throw new Error('Isi minimal satu batas.')
    if (bersih.some((b) => !Number.isFinite(b.min) || b.min < 0 || b.min > 1000)) {
      throw new Error('Nilai minimal harus angka 0–1000.')
    }
    const admin = createAdminClient()
    const { data } = await admin
      .from('rapor_pengaturan')
      .select('config')
      .eq('institusi_id', institusiId)
      .maybeSingle()
    const raw = (data?.config && typeof data.config === 'object' ? data.config : {}) as Record<string, unknown>
    // Simpan config lama apa adanya + saranTemplate baru (lewat gabungConfig supaya bentuknya valid).
    const config = gabungConfig({ ...raw, saranTemplate: bersih.sort((a, b) => b.min - a.min) })
    const { error } = await admin
      .from('rapor_pengaturan')
      .upsert({ institusi_id: institusiId, config, updated_at: new Date().toISOString() })
    if (error) throw new Error(error.message)
    segarkan(institusiId)
    return {}
  })
}
