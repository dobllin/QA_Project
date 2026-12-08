// ============================================================
// FILE: app/institusi/[id]/rapor/page.tsx
//
// Daftar rapor: pilih periode → jenis rapor → penilaian → kelas,
// lalu buka rapor per santri atau proses satu kelas sekaligus.
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAkses, labelPeriode, muatConfig, type AksesRapor, type Periode } from '@/lib/rapor/server'
import { nilaiEfektif, ringkasanNilai } from '@/lib/rapor/hitung'
import { JENIS_DOKUMEN, JENIS_PENILAIAN, type JenisDokumen, type JenisPenilaian } from '@/lib/rapor/template'
import RaporClient from './rapor-client'
import PageHeader from '@/app/components/shell/page-header'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

export default async function RaporPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periode?: string; jenis?: string; penilaian?: string; kelas?: string }>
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

  const admin = createAdminClient()
  const { data: periodeRows, error: periodeError } = await admin
    .from('rapor_periode')
    .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
    .eq('institusi_id', institusiId)
    .order('tanggal_mulai', { ascending: false })

  // Tabel belum dibuat → tampilkan petunjuk pemasangan, jangan crash.
  if (periodeError) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Laporan hasil belajar" title="Rapor" />
        <div className="bg-error-50 border border-error-500/30 text-ink-900 rounded-xl p-5 text-sm leading-relaxed">
          <p className="font-medium mb-2">Database rapor belum disiapkan.</p>
          <p>
            Jalankan isi file <code>supabase/rapor.sql</code> di Supabase → SQL Editor, lalu muat ulang halaman ini.
          </p>
          <p className="mt-2 text-ink-500">Detail: {periodeError.message}</p>
        </div>
      </div>
    )
  }

  const periodeList = (periodeRows ?? []) as Periode[]
  const periode = periodeList.find((p) => String(p.id) === sp.periode) ?? periodeList[0] ?? null
  const jenis: JenisDokumen = JENIS_DOKUMEN.some((j) => j.value === sp.jenis)
    ? (sp.jenis as JenisDokumen)
    : 'mahad'
  const penilaian: JenisPenilaian = JENIS_PENILAIAN.some((j) => j.value === sp.penilaian)
    ? (sp.penilaian as JenisPenilaian)
    : 'uts'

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
  const semuaSantri = (santriRows ?? []).map((s) => ({
    id: s.id as string,
    nama: s.nama as string,
    kelas: (s.kelas as string | null) ?? '',
  }))
  const kelasList = Array.from(new Set(semuaSantri.map((s) => s.kelas))).sort()
  const kelas = sp.kelas !== undefined && kelasList.includes(sp.kelas) ? sp.kelas : null
  const santriList = kelas === null ? semuaSantri : semuaSantri.filter((s) => s.kelas === kelas)

  const statusMap: Record<string, { id: string; status: string; ditarik_pada: string | null }> = {}
  if (periode && santriList.length) {
    const { data: rapors } = await admin
      .from('rapor')
      .select('id, santri_id, status, ditarik_pada')
      .eq('institusi_id', institusiId)
      .eq('periode_id', periode.id)
      .eq('jenis_dokumen', jenis)
      .eq('jenis_penilaian', penilaian)
      .in('santri_id', santriList.map((s) => s.id))
    for (const r of rapors ?? []) {
      statusMap[r.santri_id as string] = {
        id: r.id as string,
        status: r.status as string,
        ditarik_pada: (r.ditarik_pada as string | null) ?? null,
      }
    }
  }

  // Rata-rata sementara (nilai efektif baris rapor) untuk rapor yang sudah ada.
  const rataMap: Record<string, number | null> = {}
  const raporIds = Object.values(statusMap).map((r) => r.id)
  if (jenis !== 'perkembangan' && raporIds.length) {
    const config = await muatConfig(institusiId)
    const keys = config.baris[jenis].map((b) => b.key)
    const { data: nilai } = await admin
      .from('rapor_nilai')
      .select('rapor_id, baris_key, nilai_otomatis, nilai_manual')
      .in('rapor_id', raporIds)
      .eq('kolom', 'nilai')
      .in('baris_key', keys)
    const per = new Map<string, (number | null)[]>()
    for (const n of nilai ?? []) {
      const arr = per.get(n.rapor_id as string) ?? []
      arr.push(
        nilaiEfektif({
          nilai_otomatis: n.nilai_otomatis === null ? null : Number(n.nilai_otomatis),
          nilai_manual: n.nilai_manual === null ? null : Number(n.nilai_manual),
        })
      )
      per.set(n.rapor_id as string, arr)
    }
    for (const id of raporIds) rataMap[id] = ringkasanNilai(per.get(id) ?? []).rata
  }

  return (
    <RaporClient
      rataMap={rataMap}
      institusiId={institusiId}
      isAdmin={akses.isAdmin}
      periodeList={periodeList.map((p) => ({ id: p.id, label: labelPeriode(p) }))}
      periodeId={periode?.id ?? null}
      jenis={jenis}
      penilaian={penilaian}
      kelasList={kelasList}
      kelas={kelas}
      santriList={santriList}
      statusMap={statusMap}
    />
  )
}
