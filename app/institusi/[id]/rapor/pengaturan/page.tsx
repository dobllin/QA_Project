// ============================================================
// FILE: app/institusi/[id]/rapor/pengaturan/page.tsx
// Pengaturan rapor (admin): periode, kop, predikat, baris, mapping.
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAdmin, muatConfig, muatPeriode } from '@/lib/rapor/server'
import type { KategoriInfo } from '@/lib/rapor/hitung'
import PengaturanClient from './pengaturan-client'

export default async function PengaturanRaporPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const institusiId = Number(id)
  try {
    await cekAdmin(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}/rapor`)
  }

  const admin = createAdminClient()
  const [config, periode, { data: kategori }] = await Promise.all([
    muatConfig(institusiId),
    muatPeriode(institusiId),
    admin.from('kategori').select('id, nama, custom_fields').eq('institusi_id', institusiId).order('nama'),
  ])

  const kategoriList: KategoriInfo[] = (kategori ?? []).map((k) => ({
    id: k.id as number,
    nama: k.nama as string,
    fields: Array.isArray(k.custom_fields)
      ? (k.custom_fields as { key: string; label: string; type: string }[])
      : [],
  }))

  return (
    <PengaturanClient institusiId={institusiId} config={config} periode={periode} kategori={kategoriList} />
  )
}
