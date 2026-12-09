// ============================================================
// FILE: app/institusi/[id]/jadwal/page.tsx
//
// Jadwal madrasah mingguan per tahun ajaran & kelompok (Akhwat/Ikhwan).
// Desktop/tablet: tabel; HP: agenda per hari. Edit lewat lembar bawah.
// URL: ?k=AKHWAT|IKHWAN&ta=2026/2027
// ============================================================

import { redirect } from 'next/navigation'
import {
  bacaPilihan,
  bentrokTahunAjaran,
  cekAksesJadwal,
  daftarJadwal,
  muatIsiJadwal,
  muatPengajar,
  muatPengaturan,
  pertemuanMingguIni,
  pilihanTahunAjaran,
  type AksesJadwal,
} from '@/lib/jadwal/server'
import { tahunAjaranSebelum } from '@/lib/jadwal/inti'
import PageHeader from '@/app/components/shell/page-header'
import { BelumSiap } from './pemilih'
import JadwalClient from './jadwal-client'

export default async function JadwalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ta?: string; k?: string }>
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

  const { siap, pengaturan, error } = await muatPengaturan(institusiId)
  if (!siap) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Jadwal" title="Jadwal madrasah" />
        <BelumSiap error={error} />
      </div>
    )
  }

  const daftar = await daftarJadwal(institusiId)
  const { ta, kelompok } = bacaPilihan(sp, daftar)
  const [taList, pengajar] = await Promise.all([pilihanTahunAjaran(institusiId, daftar), muatPengajar(institusiId)])
  const ringkas = daftar.find((d) => d.tahun_ajaran === ta && d.kelompok === kelompok)
  const isi = ringkas ? await muatIsiJadwal(ringkas.id) : null
  const [minggu, bentrok] = isi
    ? await Promise.all([pertemuanMingguIni(isi.info, pengaturan.mingguPerSemester), bentrokTahunAjaran(institusiId, ta)])
    : [{ posisi: null, pertemuan: [] }, []]

  // Sumber "Salin dari tahun lalu": jadwal lain (utamakan tahun sebelumnya, kelompok sama).
  const sebelum = tahunAjaranSebelum(ta)
  const sumberSalin = daftar
    .filter((d) => !(d.tahun_ajaran === ta && d.kelompok === kelompok))
    .sort(
      (a, b) =>
        Number(b.tahun_ajaran === sebelum && b.kelompok === kelompok) - Number(a.tahun_ajaran === sebelum && a.kelompok === kelompok) ||
        Number(b.kelompok === kelompok) - Number(a.kelompok === kelompok) ||
        b.tahun_ajaran.localeCompare(a.tahun_ajaran)
    )

  return (
    <JadwalClient
      institusiId={institusiId}
      bolehEdit={akses.bolehEdit}
      isAdmin={akses.isAdmin}
      ta={ta}
      kelompok={kelompok}
      taList={taList.includes(ta) ? taList : [ta, ...taList]}
      isi={isi}
      pengajar={pengajar}
      pertemuanIni={minggu.pertemuan}
      posisi={minggu.posisi}
      bentrok={bentrok}
      sumberSalin={sumberSalin}
      pertemuanPerMinggu={pengaturan.pertemuanPerMinggu}
    />
  )
}
