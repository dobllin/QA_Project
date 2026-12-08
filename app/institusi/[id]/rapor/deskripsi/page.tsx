// ============================================================
// FILE: app/institusi/[id]/rapor/deskripsi/page.tsx
//
// Deskripsi rapor satu kelas: pilih template sekali → terapkan ke
// seluruh santri di kelas → edit beberapa santri yang berbeda.
// Kolom yang diisi: Capaian kompetensi (formal), Keterangan (Ma'had),
// Catatan khusus (Laporan perkembangan).
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAkses, labelPeriode, muatConfig, type AksesRapor, type Periode } from '@/lib/rapor/server'
import { cariPredikat, nilaiEfektif, teksCapaian } from '@/lib/rapor/hitung'
import {
  JENIS_DOKUMEN,
  JENIS_PENILAIAN,
  PILIHAN_PERKEMBANGAN,
  type JenisDokumen,
  type JenisPenilaian,
} from '@/lib/rapor/template'
import { cocokTarget, kolomManual, konteksBaris, type KonteksDeskripsi } from '@/lib/rapor/deskripsi'
import PageHeader from '@/app/components/shell/page-header'
import DeskripsiClient, { SEMUA_BARIS, type BarisSantri, type SantriDeskripsi, type TemplatePilihan } from './deskripsi-client'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export default async function DeskripsiPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ periode?: string; jenis?: string; penilaian?: string; kelas?: string; baris?: string }>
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
  const [{ data: periodeRows }, config, tplRes] = await Promise.all([
    admin
      .from('rapor_periode')
      .select('id, tahun_ajaran, semester, tanggal_mulai, tanggal_selesai, tanggal_uts')
      .eq('institusi_id', institusiId)
      .order('tanggal_mulai', { ascending: false }),
    muatConfig(institusiId),
    admin
      .from('rapor_template')
      .select('id, pemilik_id, nama, kategori, teks, target')
      .eq('institusi_id', institusiId)
      .or(`pemilik_id.is.null,pemilik_id.eq.${akses.userId}`)
      .order('urutan')
      .order('nama'),
  ])

  if (tplRes.error) {
    return (
      <div className="max-w-2xl">
        <PageHeader
          back={{ href: `/institusi/${institusiId}/rapor`, label: 'Kembali ke rapor' }}
          eyebrow="Rapor"
          title="Deskripsi kelas"
        />
        <div className="bg-error-50 border border-error-500/30 text-ink-900 rounded-xl p-5 text-sm leading-relaxed">
          <p className="font-medium mb-2">Database template belum disiapkan.</p>
          <p>
            Jalankan isi file <code>supabase/rapor-template.sql</code> di Supabase → SQL Editor, lalu muat ulang
            halaman ini.
          </p>
          <p className="mt-2 text-ink-500">Detail: {tplRes.error.message}</p>
        </div>
      </div>
    )
  }

  const periodeList = (periodeRows ?? []) as Periode[]
  const periode = periodeList.find((p) => String(p.id) === sp.periode) ?? periodeList[0] ?? null
  const jenis: JenisDokumen = JENIS_DOKUMEN.some((j) => j.value === sp.jenis) ? (sp.jenis as JenisDokumen) : 'mahad'
  const penilaian: JenisPenilaian = JENIS_PENILAIAN.some((j) => j.value === sp.penilaian)
    ? (sp.penilaian as JenisPenilaian)
    : 'uts'

  const semuaBarisCfg = config.baris[jenis]
  const barisList = semuaBarisCfg.map((b) => ({
    key: b.key,
    // Sub-baris tanpa label (mis. Hadits lanjutan) diberi nama kitabnya.
    label: b.label || (b.kitab ? `↳ ${b.kitab}` : b.key),
    grup: b.grup,
  }))
  const mode: 'satu' | 'semua' = sp.baris === SEMUA_BARIS ? 'semua' : 'satu'
  const barisAktif = mode === 'semua' ? null : barisList.find((b) => b.key === sp.baris) ?? barisList[0] ?? null
  const barisKeys = mode === 'semua' ? semuaBarisCfg.map((b) => b.key) : barisAktif ? [barisAktif.key] : []

  // Santri yang boleh diakses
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
  const kelas = sp.kelas !== undefined && kelasList.includes(sp.kelas) ? sp.kelas : kelasList[0] ?? null
  const santriList = kelas === null ? semuaSantri : semuaSantri.filter((s) => s.kelas === kelas)

  // Rapor + sel deskripsi
  const raporPer = new Map<string, { id: string; status: string }>()
  if (periode && santriList.length) {
    const { data: rapors } = await admin
      .from('rapor')
      .select('id, santri_id, status')
      .eq('institusi_id', institusiId)
      .eq('periode_id', periode.id)
      .eq('jenis_dokumen', jenis)
      .eq('jenis_penilaian', penilaian)
      .in('santri_id', santriList.map((s) => s.id))
    for (const r of rapors ?? []) raporPer.set(r.santri_id as string, { id: r.id as string, status: r.status as string })
  }
  const kolomTeks = kolomManual(jenis)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sel = new Map<string, any>() // `${raporId}|${baris}|${kolom}`
  const raporIds = Array.from(raporPer.values()).map((r) => r.id)
  // Dipecah per 20 rapor supaya tidak kena batas 1000 baris per query.
  for (let i = 0; i < raporIds.length && barisKeys.length; i += 20) {
    const { data } = await admin
      .from('rapor_nilai')
      .select(`rapor_id, baris_key, kolom, nilai_otomatis, nilai_manual, pilihan, template_id, ${kolomTeks}`)
      .in('rapor_id', raporIds.slice(i, i + 20))
      .in('kolom', ['nilai', 'uts'])
      .in('baris_key', barisKeys)
    for (const n of data ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const x = n as any
      sel.set(`${x.rapor_id}|${x.baris_key}|${x.kolom}`, x)
    }
  }

  const skala = jenis === 'formal' ? config.predikatFormal : config.predikatMahad
  const santri: SantriDeskripsi[] = santriList.map((s) => {
    const r = raporPer.get(s.id) ?? null
    const baris: Record<string, BarisSantri> = {}
    for (const b of semuaBarisCfg.filter((x) => barisKeys.includes(x.key))) {
      const n = r ? sel.get(`${r.id}|${b.key}|nilai`) : undefined
      const u = r ? sel.get(`${r.id}|${b.key}|uts`) : undefined
      let nilai: number | null = null
      let predikat = ''
      let otomatis = ''
      if (jenis === 'perkembangan') {
        predikat = PILIHAN_PERKEMBANGAN.find((p) => p.value === n?.pilihan)?.label ?? ''
      } else {
        const ef = (x: typeof n) => (x ? nilaiEfektif({ nilai_otomatis: num(x.nilai_otomatis), nilai_manual: num(x.nilai_manual) }) : null)
        nilai = ef(n) ?? (jenis === 'mahad' ? ef(u) : null)
        const t = cariPredikat(nilai, skala)
        predikat = t?.label ?? ''
        otomatis = jenis === 'mahad' ? t?.label ?? '' : teksCapaian(t)
      }
      const ctx: KonteksDeskripsi = konteksBaris({
        nama: s.nama,
        periode,
        label: b.label,
        kitab: b.kitab,
        nilai,
        predikat,
      })
      baris[b.key] = {
        nilai,
        templateId: (n?.template_id as number | null) ?? null,
        manual: ((n?.[kolomTeks] as string | null) ?? '').trim(),
        otomatis,
        ctx,
      }
    }
    return { id: s.id, nama: s.nama, kelas: s.kelas, raporId: r?.id ?? null, status: r?.status ?? null, baris }
  })

  const templates: TemplatePilihan[] = (tplRes.data ?? [])
    .filter((t) => cocokTarget(t.target as string, jenis))
    .map((t) => ({
      id: t.id as number,
      nama: t.nama as string,
      kategori: t.kategori as string,
      teks: t.teks as string,
      bersama: t.pemilik_id === null,
    }))

  return (
    <DeskripsiClient
      institusiId={institusiId}
      periodeList={periodeList.map((p) => ({ id: p.id, label: labelPeriode(p) }))}
      periodeId={periode?.id ?? null}
      jenis={jenis}
      penilaian={penilaian}
      kelasList={kelasList}
      kelas={kelas}
      barisList={barisList}
      mode={mode}
      barisKey={barisAktif?.key ?? null}
      barisKeys={barisKeys}
      santri={santri}
      templates={templates}
      batasSaran={config.saranTemplate}
    />
  )
}
