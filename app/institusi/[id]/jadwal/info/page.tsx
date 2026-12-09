// ============================================================
// FILE: app/institusi/[id]/jadwal/info/page.tsx
//
// Blok pendukung jadwal: PIC Madrasah, jadwal ekskul, NB/catatan.
// ============================================================

import { redirect } from 'next/navigation'
import Link from 'next/link'
import {
  bacaPilihan,
  cekAksesJadwal,
  daftarJadwal,
  muatIsiJadwal,
  muatPengaturan,
  pilihanTahunAjaran,
  type AksesJadwal,
} from '@/lib/jadwal/server'
import { KELOMPOK } from '@/lib/jadwal/inti'
import PageHeader from '@/app/components/shell/page-header'
import Pemilih, { BelumSiap, KotakPesan } from '../pemilih'
import InfoClient from './info-client'

export default async function InfoPage({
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
  const { siap, error } = await muatPengaturan(institusiId)
  if (!siap) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Jadwal" title="Info & catatan" />
        <BelumSiap error={error} />
      </div>
    )
  }
  const daftar = await daftarJadwal(institusiId)
  const { ta, kelompok } = bacaPilihan(sp, daftar)
  const taList = await pilihanTahunAjaran(institusiId, daftar)
  const ringkas = daftar.find((d) => d.tahun_ajaran === ta && d.kelompok === kelompok)
  const isi = ringkas ? await muatIsiJadwal(ringkas.id) : null
  const labelKel = KELOMPOK.find((k) => k.value === kelompok)?.label ?? ''
  const back = { href: `/institusi/${institusiId}/jadwal?k=${kelompok}&ta=${encodeURIComponent(ta)}`, label: 'Kembali ke jadwal' }

  return (
    <div>
      <PageHeader
        back={back}
        eyebrow={`Jadwal · ${labelKel}`}
        title="Info & catatan"
        subtitle="PIC Madrasah, jadwal ekskul, dan NB. Tampil di bawah tabel jadwal dan ikut tercetak di PDF."
      />
      <Pemilih kelompok={kelompok} ta={ta} taList={taList.includes(ta) ? taList : [ta, ...taList]} />
      {isi ? (
        <InfoClient
          key={isi.info.id}
          institusiId={institusiId}
          jadwalId={isi.info.id}
          bolehEdit={akses.bolehEdit}
          pic={isi.info.pic}
          ekskul={isi.info.ekskul}
          catatan={isi.info.catatan}
        />
      ) : (
        <KotakPesan jenis="info">
          Jadwal {labelKel} {ta} belum dibuat. <Link className="underline" href={back.href}>Buat di halaman jadwal</Link>.
        </KotakPesan>
      )}
    </div>
  )
}
