// ============================================================
// FILE: app/institusi/[id]/rapor/[raporId]/page.tsx
// Editor satu rapor.
// ============================================================

import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  bolehSantri,
  cekAkses,
  labelPeriode,
  muatConfig,
  muatRapor,
  peringkatMahad,
  type AksesRapor,
} from '@/lib/rapor/server'
import EditorClient from './editor-client'

export default async function EditorRaporPage({
  params,
}: {
  params: Promise<{ id: string; raporId: string }>
}) {
  const { id, raporId } = await params
  const institusiId = Number(id)

  let akses: AksesRapor
  try {
    akses = await cekAkses(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}`)
  }

  const [item] = await muatRapor([raporId])
  if (!item || item.rapor.institusi_id !== institusiId) notFound()
  if (!bolehSantri(akses, item.santri.id)) redirect(`/institusi/${institusiId}/rapor`)

  const config = await muatConfig(institusiId)
  let peringkat: { peringkat: number; dari: number } | null = null
  if (item.rapor.jenis_dokumen === 'mahad') {
    const map = await peringkatMahad(institusiId, item.periode.id, item.rapor.jenis_penilaian, config)
    peringkat = map.get(item.rapor.id) ?? null
  }

  const admin = createAdminClient()
  const { data: kategori } = await admin.from('kategori').select('id, nama').eq('institusi_id', institusiId)

  return (
    <EditorClient
      institusiId={institusiId}
      isAdmin={akses.isAdmin}
      item={item}
      config={config}
      periodeLabel={labelPeriode(item.periode)}
      peringkat={peringkat}
      kategoriNama={Object.fromEntries((kategori ?? []).map((k) => [String(k.id), k.nama as string]))}
    />
  )
}
