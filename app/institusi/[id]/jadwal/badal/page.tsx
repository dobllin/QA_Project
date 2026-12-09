// ============================================================
// FILE: app/institusi/[id]/jadwal/badal/page.tsx
//
// Riwayat badal (guru pengganti sementara) per bulan, bisa disaring per
// guru, dengan rekap siapa paling sering berhalangan / menggantikan.
// URL: ?bulan=2026-12&g=<pengajarId>
// ============================================================

import { redirect } from 'next/navigation'
import { cekAksesJadwal, detailBadal, hariIniIso, muatBadal, muatPengajar, type AksesJadwal } from '@/lib/jadwal/server'
import PageHeader from '@/app/components/shell/page-header'
import { BelumSiap } from '../pemilih'
import BadalClient from './badal-client'

export default async function BadalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ bulan?: string; g?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const institusiId = Number(id)
  let akses: AksesJadwal
  try {
    akses = await cekAksesJadwal(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}`)
  }

  const hariIni = hariIniIso()
  const bulan = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : hariIni.slice(0, 7)
  const [y, m] = bulan.split('-').map(Number)
  const akhir = `${bulan}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
  const g = Number(sp.g) || undefined

  const [mentah, pengajar] = await Promise.all([
    muatBadal({ institusiId, dari: `${bulan}-01`, sampai: akhir, pengajarId: g }),
    muatPengajar(institusiId),
  ])
  if (mentah === null) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Jadwal" title="Riwayat badal" />
        <BelumSiap error="Tabel jadwal_badal belum ada. Jalankan supabase/jadwal-badal.sql di Supabase SQL Editor." />
      </div>
    )
  }
  const daftar = await detailBadal(mentah)

  return (
    <BadalClient
      institusiId={institusiId}
      bolehEdit={akses.bolehEdit}
      bulan={bulan}
      hariIni={hariIni}
      g={g ?? null}
      pengajar={pengajar}
      daftar={daftar.map((b) => ({
        id: b.id,
        tanggal: b.tanggal,
        mulai: b.mulai,
        selesai: b.selesai,
        judul: b.judul,
        konteks: b.konteks,
        alasan: b.alasan,
        asliId: b.pengajarAsliId,
        penggantiId: b.penggantiId,
      }))}
    />
  )
}
