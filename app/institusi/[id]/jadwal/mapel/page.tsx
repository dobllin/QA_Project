// ============================================================
// FILE: app/institusi/[id]/jadwal/mapel/page.tsx
//
// Mapel umum bergiliran per jenjang: aturan N× per minggu, pola hari &
// jam, daftar mapel, dan giliran mapel + pengajar per pertemuan
// (dengan saran rotasi otomatis satu semester).
// URL: ?k=&ta=&j=<jenjangId>&s=<1|2>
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
  muatPertemuan,
  pilihanTahunAjaran,
  type AksesJadwal,
} from '@/lib/jadwal/server'
import { posisiMinggu } from '@/lib/jadwal/inti'
import PageHeader from '@/app/components/shell/page-header'
import { BelumSiap } from '../pemilih'
import MapelClient from './mapel-client'

export default async function MapelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ta?: string; k?: string; j?: string; s?: string }>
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
        <PageHeader eyebrow="Jadwal" title="Mapel umum" />
        <BelumSiap error={error} />
      </div>
    )
  }
  const daftar = await daftarJadwal(institusiId)
  const { ta, kelompok } = bacaPilihan(sp, daftar)
  const [taList, pengajar] = await Promise.all([pilihanTahunAjaran(institusiId, daftar), muatPengajar(institusiId)])
  const ringkas = daftar.find((d) => d.tahun_ajaran === ta && d.kelompok === kelompok)
  const isi = ringkas ? await muatIsiJadwal(ringkas.id) : null
  const posisi = isi ? posisiMinggu(isi.info, pengaturan.mingguPerSemester) : null
  const semester = sp.s === '2' ? 2 : sp.s === '1' ? 1 : posisi?.semester ?? 1
  const jenjang = isi?.jenjang.find((j) => String(j.id) === sp.j) ?? isi?.jenjang[0] ?? null
  const [pertemuan, bentrok] = isi
    ? await Promise.all([muatPertemuan(isi.info.id, semester), bentrokTahunAjaran(institusiId, ta)])
    : [[], []]

  return (
    <MapelClient
      institusiId={institusiId}
      bolehEdit={akses.bolehEdit}
      isAdmin={akses.isAdmin}
      ta={ta}
      kelompok={kelompok}
      taList={taList.includes(ta) ? taList : [ta, ...taList]}
      isi={isi}
      jenjangId={jenjang?.id ?? null}
      semester={semester}
      posisi={posisi}
      pertemuan={pertemuan}
      pengajar={pengajar}
      pengaturan={pengaturan}
      bentrok={bentrok.filter((b) => b.a.includes('Mapel umum') || b.b.includes('Mapel umum'))}
    />
  )
}
