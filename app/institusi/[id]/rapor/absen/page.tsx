// ============================================================
// FILE: app/institusi/[id]/rapor/absen/page.tsx
//
// Absen per mata pelajaran: pilih jenis rapor → mapel → kelas →
// tanggal, lalu isi H/S/I/A per santri. Rekapnya otomatis masuk ke
// rapor (kolom kehadiran per mapel). Terpisah dari Kehadiran harian.
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAkses, muatConfig, type AksesRapor } from '@/lib/rapor/server'
import { hariIni } from '@/lib/rapor/sinkron'
import PageHeader from '@/app/components/shell/page-header'
import AbsenClient from './absen-client'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

export default async function AbsenMapelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ jenis?: string; mapel?: string; kelas?: string; tanggal?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const institusiId = Number(id)

  let akses: AksesRapor
  try {
    akses = await cekAkses(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}`)
  }

  const config = await muatConfig(institusiId)
  const jenis: 'formal' | 'mahad' = sp.jenis === 'formal' ? 'formal' : 'mahad'
  const mapelList = config.baris[jenis].filter((b) => b.label).map((b) => ({ key: b.key, label: b.label, grup: b.grup }))
  const mapel = mapelList.find((m) => m.key === sp.mapel) ?? mapelList[0] ?? null
  const tanggal = sp.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(sp.tanggal) ? sp.tanggal : hariIni()

  const admin = createAdminClient()
  let santriQuery = admin
    .from('santri')
    .select('id, nama, kelas')
    .eq('institusi_id', institusiId)
    .order('kelas')
    .order('nama')
  if (akses.santriIds !== null) {
    santriQuery = akses.santriIds.length ? santriQuery.in('id', akses.santriIds) : santriQuery.eq('id', NO_MATCH)
  }
  const { data: santriRows } = await santriQuery
  const semua = (santriRows ?? []).map((s) => ({
    id: s.id as string,
    nama: s.nama as string,
    kelas: (s.kelas as string | null) ?? '',
  }))
  const kelasList = Array.from(new Set(semua.map((s) => s.kelas))).sort()
  const kelas = sp.kelas !== undefined && kelasList.includes(sp.kelas) ? sp.kelas : null
  const santriList = kelas === null ? semua : semua.filter((s) => s.kelas === kelas)

  const status: Record<string, string> = {}
  let galat: string | null = null
  if (mapel && santriList.length) {
    const { data, error } = await admin
      .from('kehadiran_mapel')
      .select('santri_id, status')
      .eq('institusi_id', institusiId)
      .eq('jenis_dokumen', jenis)
      .eq('baris_key', mapel.key)
      .eq('tanggal', tanggal)
      .in('santri_id', santriList.map((s) => s.id))
    if (error) galat = error.message
    for (const r of data ?? []) status[r.santri_id as string] = r.status as string
  }

  if (galat) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Rapor" title="Absen mata pelajaran" />
        <div className="bg-error-50 border border-error-500/30 text-ink-900 rounded-xl p-5 text-sm leading-relaxed">
          <p className="font-medium mb-2">Database absen mapel belum disiapkan.</p>
          <p>
            Jalankan isi file <code>supabase/absen-mapel.sql</code> di Supabase → SQL Editor, lalu muat ulang halaman ini.
          </p>
          <p className="mt-2 text-ink-500">Detail: {galat}</p>
        </div>
      </div>
    )
  }

  return (
    <AbsenClient
      institusiId={institusiId}
      jenis={jenis}
      mapelList={mapelList}
      mapel={mapel?.key ?? null}
      kelasList={kelasList}
      kelas={kelas}
      tanggal={tanggal}
      santriList={santriList.map((s) => ({ ...s, status: status[s.id] ?? null }))}
    />
  )
}
