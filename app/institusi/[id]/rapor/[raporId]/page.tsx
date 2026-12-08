// ============================================================
// FILE: app/institusi/[id]/rapor/[raporId]/page.tsx
// Editor satu rapor. Rapor DRAF selalu disinkronkan dulu dengan data
// terbaru dari guru (nilai kajian, absen per mapel, kehadiran, hafalan),
// jadi angka otomatis = proyeksi nilai sampai hari ini. Editan manual
// tidak tertimpa.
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
  rentangPeriode,
  type AksesRapor,
} from '@/lib/rapor/server'
import { hariIni, sinkronRapor } from '@/lib/rapor/sinkron'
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

  let [item] = await muatRapor([raporId])
  if (!item || item.rapor.institusi_id !== institusiId) notFound()
  if (!bolehSantri(akses, item.santri.id)) redirect(`/institusi/${institusiId}/rapor`)

  const config = await muatConfig(institusiId)

  // Sinkron otomatis (draf saja). Gagal sinkron tidak boleh menutup
  // editor: tampilkan data terakhir + pesan.
  let galatSinkron: string | null = null
  if (item.rapor.status === 'draft' && item.rapor.jenis_dokumen !== 'perkembangan') {
    try {
      await sinkronRapor(
        institusiId,
        {
          id: item.rapor.id,
          santri_id: item.santri.id,
          periode_id: item.periode.id,
          jenis_dokumen: item.rapor.jenis_dokumen,
          jenis_penilaian: item.rapor.jenis_penilaian,
          status: item.rapor.status,
        },
        config
      )
      ;[item] = await muatRapor([raporId])
    } catch (e) {
      galatSinkron = e instanceof Error ? e.message : String(e)
    }
  }
  let peringkat: { peringkat: number; dari: number } | null = null
  if (item.rapor.jenis_dokumen === 'mahad') {
    const map = await peringkatMahad(institusiId, item.periode.id, item.rapor.jenis_penilaian, config)
    peringkat = map.get(item.rapor.id) ?? null
  }

  const admin = createAdminClient()
  const [{ data: kategori }, cekAbsenMapel] = await Promise.all([
    admin.from('kategori').select('id, nama').eq('institusi_id', institusiId),
    admin.from('kehadiran_mapel').select('id', { head: true, count: 'exact' }).limit(1),
  ])
  const rentang = rentangPeriode(item.periode, item.rapor.jenis_penilaian)

  return (
    <EditorClient
      institusiId={institusiId}
      isAdmin={akses.isAdmin}
      item={item}
      config={config}
      periodeLabel={labelPeriode(item.periode)}
      peringkat={peringkat}
      kategoriNama={Object.fromEntries((kategori ?? []).map((k) => [String(k.id), k.nama as string]))}
      proyeksi={{ ...rentang, hariIni: hariIni(), galat: galatSinkron }}
      absenMapelSiap={!cekAbsenMapel.error}
    />
  )
}
