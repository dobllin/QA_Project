// ============================================================
// FILE: app/institusi/[id]/jadwal/pengajar/page.tsx
//
// Data pengajar jadwal (admin): warna, mapel diampu, pengajar lain,
// dan hak edit jadwal untuk guru.
// ============================================================

import { redirect } from 'next/navigation'
import { cekAksesJadwal, daftarGuru, muatPengajar, muatPengaturan, type AksesJadwal } from '@/lib/jadwal/server'
import PageHeader from '@/app/components/shell/page-header'
import { BelumSiap } from '../pemilih'
import PengajarClient from './pengajar-client'

export default async function PengajarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const institusiId = Number(id)
  let akses: AksesJadwal
  try {
    akses = await cekAksesJadwal(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}`)
  }
  if (!akses.isAdmin) redirect(`/institusi/${institusiId}/jadwal`)

  const { siap, pengaturan, error } = await muatPengaturan(institusiId)
  if (!siap) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Jadwal" title="Pengajar" />
        <BelumSiap error={error} />
      </div>
    )
  }
  const [pengajar, guru] = await Promise.all([muatPengajar(institusiId), daftarGuru(institusiId)])
  const peran = new Map(guru.map((g) => [g.userId, g.peran]))
  return (
    <PengajarClient
      institusiId={institusiId}
      pengajar={pengajar.map((x) => ({
        ...x,
        peran: x.userId ? peran.get(x.userId) ?? [] : [],
        bolehEdit: !!x.userId && pengaturan.editorIds.includes(x.userId),
      }))}
    />
  )
}
