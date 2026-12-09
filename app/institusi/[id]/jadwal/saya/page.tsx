// ============================================================
// FILE: app/institusi/[id]/jadwal/saya/page.tsx
//
// "Jadwal saya": semua sesi yang diampu guru yang sedang masuk pada
// tahun ajaran terpilih (Akhwat + Ikhwan), termasuk giliran mapel umum
// minggu ini. Sesi berikutnya ditonjolkan (dihitung di browser).
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import {
  cekAksesJadwal,
  daftarJadwal,
  detailBadal,
  hariIniIso,
  muatBadal,
  muatIsiJadwal,
  muatPengajar,
  muatPengaturan,
  pertemuanMingguIni,
  pilihanTahunAjaran,
  type AksesJadwal,
} from '@/lib/jadwal/server'
import { KELOMPOK, hariIso, seninIso, tahunAjaranSekarang, tambahHari } from '@/lib/jadwal/inti'
import PageHeader from '@/app/components/shell/page-header'
import { BelumSiap } from '../pemilih'
import SayaClient, { type BadalSaya, type SesiSaya } from './saya-client'

export default async function JadwalSayaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ta?: string }>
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
        <PageHeader eyebrow="Jadwal" title="Jadwal saya" />
        <BelumSiap error={error} />
      </div>
    )
  }

  const daftar = await daftarJadwal(institusiId)
  const taList = await pilihanTahunAjaran(institusiId, daftar)
  const kini = tahunAjaranSekarang()
  const ta =
    sp.ta && /^\d{4}\/\d{4}$/.test(sp.ta)
      ? sp.ta
      : daftar.some((d) => d.tahun_ajaran === kini) || !daftar.length
        ? kini
        : daftar[0].tahun_ajaran

  const { data: saya } = await createAdminClient()
    .from('jadwal_pengajar')
    .select('id')
    .eq('institusi_id', institusiId)
    .eq('user_id', akses.userId)
    .maybeSingle()
  const pengajarId = (saya?.id as number) ?? null

  const sesi: SesiSaya[] = []
  let infoMinggu: string | null = null
  if (pengajarId) {
    for (const d of daftar.filter((x) => x.tahun_ajaran === ta)) {
      const isi = await muatIsiJadwal(d.id)
      if (!isi) continue
      const kel = KELOMPOK.find((k) => k.value === d.kelompok)?.label ?? ''
      const jenjang = new Map(isi.jenjang.map((j) => [j.id, j.nama]))
      const slot = new Map(isi.slot.map((s) => [s.id, s]))
      for (const s of isi.sel) {
        const sl = slot.get(s.slotId)
        if (s.pengajarId !== pengajarId || !sl || !sl.hari.includes(s.hari)) continue
        sesi.push({
          kunci: `sel-${s.id}`,
          hari: s.hari,
          mulai: sl.mulai,
          selesai: sl.selesai,
          judul: s.kegiatan || sl.judul || 'Sesi',
          konteks: `${kel} · ${s.jenjangId ? jenjang.get(s.jenjangId) ?? '' : 'Semua jenjang'}`,
          mapelUmum: false,
        })
      }
      const { posisi, pertemuan } = await pertemuanMingguIni(isi.info, pengaturan.mingguPerSemester)
      if (posisi) infoMinggu = `Semester ${posisi.semester}, minggu ke-${posisi.minggu}`
      const pola = new Map(isi.pola.map((x) => [x.id, x]))
      const mapel = new Map(isi.mapel.map((m) => [m.id, m]))
      for (const p of pertemuan) {
        const m = p.mapelId ? mapel.get(p.mapelId) : undefined
        const pj = p.pengajarId ?? m?.pengajarId ?? null
        const pl = pola.get(p.polaId)
        if (pj !== pengajarId || !pl) continue
        sesi.push({
          kunci: `pt-${p.id}`,
          hari: pl.hari,
          mulai: pl.mulai,
          selesai: pl.selesai,
          judul: `Mapel umum: ${m?.nama ?? '—'}`,
          konteks: `${kel} · ${jenjang.get(p.jenjangId) ?? ''}`,
          mapelUmum: true,
        })
      }
    }
  }

  // Badal: dari Senin minggu ini sampai 30 hari ke depan.
  const hariIni = hariIniIso()
  const senin = seninIso(hariIni)
  const akhirMinggu = tambahHari(senin, 6)
  const badalMasuk: BadalSaya[] = []
  const badalKeluar: BadalSaya[] = []
  if (pengajarId) {
    const [mentah, semuaPengajar] = await Promise.all([
      muatBadal({ institusiId, pengajarId, dari: senin, sampai: tambahHari(hariIni, 30) }),
      muatPengajar(institusiId),
    ])
    const nama = new Map(semuaPengajar.map((x) => [x.id, x.nama]))
    for (const b of await detailBadal(mentah ?? [])) {
      if (b.tahunAjaran !== ta) continue
      const item: BadalSaya = {
        id: b.id,
        kunci: b.selId ? `sel-${b.selId}` : `pt-${b.pertemuanId}`,
        tanggal: b.tanggal,
        hari: hariIso(b.tanggal),
        mulai: b.mulai,
        selesai: b.selesai,
        judul: b.judul,
        konteks: b.konteks,
        alasan: b.alasan,
        asli: nama.get(b.pengajarAsliId ?? 0) ?? '—',
        pengganti: nama.get(b.penggantiId) ?? '—',
        mingguIni: b.tanggal <= akhirMinggu,
      }
      if (b.penggantiId === pengajarId) badalMasuk.push(item)
      else if (b.pengajarAsliId === pengajarId) badalKeluar.push(item)
    }
  }

  return (
    <SayaClient
      institusiId={institusiId}
      nama={akses.nama}
      punyaPengajar={!!pengajarId}
      ta={ta}
      taList={taList.includes(ta) ? taList : [ta, ...taList]}
      sesi={sesi}
      infoMinggu={infoMinggu}
      badalMasuk={badalMasuk}
      badalKeluar={badalKeluar}
    />
  )
}
