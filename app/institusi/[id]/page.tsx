import { createClient } from '@/utils/supabase/server'
import Link from 'next/link'
import AdminOverviewClient from './admin-overview-client'

// Server component: istilah diambil langsung lewat getIstilah(),
// bukan lewat hook useIstilah() (hook cuma jalan di client component).
import { getIstilah } from '@/lib/istilah'
import PageHeader from '@/app/components/shell/page-header'
import { StatCard } from '@/app/components/shell/cards'
import { RaporCepatInstitusi } from '@/app/components/shell/rapor-cepat'
import { createAdminClient } from '@/utils/supabase/admin'
import { CalendarCheck, ClipboardCheck, GraduationCap, Sparkles, TrendingUp } from 'lucide-react'

/**
 * Sudah ada periode rapor? Untuk kartu akses cepat rapor di home.
 * null = tidak diketahui (mis. tabel rapor belum dibuat) → kartu tetap tampil.
 */
async function adaPeriodeRapor(institusiId: number): Promise<boolean | null> {
  try {
    const { count, error } = await createAdminClient()
      .from('rapor_periode')
      .select('id', { count: 'exact', head: true })
      .eq('institusi_id', institusiId)
    if (error) return null
    return (count ?? 0) > 0
  } catch {
    return null
  }
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function getWeekStart(): string {
  const d = new Date()
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1) // Monday
  d.setDate(diff)
  return d.toISOString().split('T')[0]
}

export default async function InstitusiOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const institusiId = Number(id)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // Profile & data institusi diambil bersamaan (paralel), bukan berurutan.
  const [{ data: profile }, { data: institusi }] = await Promise.all([
    supabase
      .from('profiles')
      .select('is_super_admin')
      .eq('id', user.id)
      .single(),
    supabase
      .from('institusi')
      .select('id, nama, jenis')
      .eq('id', institusiId)
      .single(),
  ])

  if (!institusi) return null

  let isAdmin = profile?.is_super_admin ?? false
  if (!isAdmin) {
    const { data: perans } = await supabase
      .from('user_institusi')
      .select('peran')
      .eq('user_id', user.id)
      .eq('institusi_id', institusiId)
    isAdmin = perans?.some((p) => p.peran === 'admin') ?? false
  }

  if (isAdmin) {
    return <AdminOverview institusiId={institusiId} institusi={institusi} />
  }

  return (
    <UstadzOverview
      institusiId={institusiId}
      institusi={institusi}
      userId={user.id}
    />
  )
}

async function AdminOverview({
  institusiId,
  institusi,
}: {
  institusiId: number
  institusi: { nama: string; jenis: string }
}) {
  const istilah = getIstilah(institusi.jenis)
  const supabase = await createClient()
  const weekStart = getWeekStart()

  const [
    { count: santriCount },
    { count: kategoriCount },
    { count: pengajarCount },
    { count: progresMingguIni },
    { data: allProgress },
    { data: santriList },
  ] = await Promise.all([
    supabase
      .from('santri')
      .select('*', { count: 'exact', head: true })
      .eq('institusi_id', institusiId),
    supabase
      .from('kategori')
      .select('*', { count: 'exact', head: true })
      .eq('institusi_id', institusiId),
    supabase
      .from('user_institusi')
      .select('*', { count: 'exact', head: true })
      .eq('institusi_id', institusiId),
    supabase
      .from('progress')
      .select('*', { count: 'exact', head: true })
      .eq('institusi_id', institusiId)
      .gte('tanggal', weekStart),
    supabase
      .from('progress')
      .select('absen, lancar')
      .eq('institusi_id', institusiId),
    supabase
      .from('santri')
      .select('id, nama, kelas, halaqoh, tahun_masuk')
      .eq('institusi_id', institusiId)
      .order('nama'),
  ])

  // Absensi & kelancaran percentages
  const absenData = (allProgress ?? []).filter((p) => p.absen !== null)
  const hadirCount = absenData.filter((p) => p.absen === false).length
  const kehadiranPct =
    absenData.length > 0
      ? Math.round((hadirCount / absenData.length) * 100)
      : null

  const lancarData = (allProgress ?? []).filter((p) => p.lancar !== null)
  const lancarCount = lancarData.filter((p) => p.lancar === true).length
  const kelancaranPct =
    lancarData.length > 0
      ? Math.round((lancarCount / lancarData.length) * 100)
      : null

  const santriIds = (santriList ?? []).map((s) => s.id)
  const today = new Date().toISOString().split('T')[0]

  const [assignmentsResult, todayProgresResult] = await Promise.all([
    santriIds.length
      ? supabase
          .from('ustadz_santri')
          .select('santri_id')
          .in('santri_id', santriIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from('progress')
      .select('santri_id')
      .eq('institusi_id', institusiId)
      .eq('tanggal', today),
  ])

  const assignments = (assignmentsResult as { data: { santri_id: string }[] | null }).data ?? []
  const todayProgres = (todayProgresResult as { data: { santri_id: string }[] | null }).data ?? []

  const assignmentCounts = new Map<string, number>()
  for (const a of assignments) {
    assignmentCounts.set(a.santri_id, (assignmentCounts.get(a.santri_id) ?? 0) + 1)
  }
  const progresCounts = new Map<string, number>()
  for (const p of todayProgres) {
    progresCounts.set(p.santri_id, (progresCounts.get(p.santri_id) ?? 0) + 1)
  }

  const enrichedSantri = (santriList ?? []).map((s) => ({
    ...s,
    assignmentCount: assignmentCounts.get(s.id) ?? 0,
    todayProgresCount: progresCounts.get(s.id) ?? 0,
  }))

  const stats = [
    { label: `${istilah.Murid} terdaftar`, value: santriCount ?? 0, suffix: '' },
    { label: 'Kategori aktif', value: kategoriCount ?? 0, suffix: '' },
    { label: 'Pengajar', value: pengajarCount ?? 0, suffix: '' },
    { label: 'Progres minggu ini', value: progresMingguIni ?? 0, suffix: '' },
    {
      label: 'Kehadiran',
      value: kehadiranPct ?? '—',
      suffix: kehadiranPct !== null ? '%' : '',
    },
    {
      label: 'Kelancaran',
      value: kelancaranPct ?? '—',
      suffix: kelancaranPct !== null ? '%' : '',
    },
  ]

  return (
    <AdminOverviewClient
      institusi={institusi}
      stats={stats}
      santriList={enrichedSantri}
      institusiId={institusiId}
      adaPeriode={await adaPeriodeRapor(institusiId)}
    />
  )
}

async function UstadzOverview({
  institusiId,
  institusi,
  userId,
}: {
  institusiId: number
  institusi: { nama: string; jenis: string }
  userId: string
}) {
  const istilah = getIstilah(institusi.jenis)
  const supabase = await createClient()
  const weekStart = getWeekStart()
  const hariIni = todayStr()

  const { data: myAssignments } = await supabase
    .from('ustadz_santri')
    .select(
      `
      santri_id,
      kategori_id,
      santri(id, nama, kelas, institusi_id),
      kategori(id, nama, institusi_id)
    `
    )
    .eq('ustadz_id', userId)

  const relevantAssignments =
    myAssignments?.filter((a) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const santri = a.santri as any
      return santri?.institusi_id === institusiId
    }) ?? []

  const [{ count: progresMingguIni }, { data: myProgress }, { data: todayProgres }] =
    await Promise.all([
      supabase
        .from('progress')
        .select('*', { count: 'exact', head: true })
        .eq('ustadz_id', userId)
        .eq('institusi_id', institusiId)
        .gte('tanggal', weekStart),
      supabase
        .from('progress')
        .select('absen, lancar')
        .eq('ustadz_id', userId)
        .eq('institusi_id', institusiId),
      // Sengaja TIDAK difilter ustadz_id: aturannya 1 setoran per santri per
      // kategori per hari. Kalau kategori diampu berdua, setoran rekan juga
      // ngitung — biar cocok sama unique index di DB.
      supabase
        .from('progress')
        .select('santri_id, kategori_id')
        .eq('institusi_id', institusiId)
        .eq('tanggal', hariIni),
    ])

  const doneToday = new Set(
    (todayProgres ?? []).map((p) => `${p.santri_id}:${p.kategori_id}`)
  )

  type SantriChip = { id: string; nama: string; done: boolean }
  const kategoriMap = new Map<
    number,
    { id: number; nama: string; santri: SantriChip[] }
  >()

  for (const a of relevantAssignments) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const k = a.kategori as any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = a.santri as any
    if (!k || !s) continue
    if (!kategoriMap.has(a.kategori_id)) {
      kategoriMap.set(a.kategori_id, { id: k.id, nama: k.nama, santri: [] })
    }
    kategoriMap.get(a.kategori_id)!.santri.push({
      id: s.id,
      nama: s.nama,
      done: doneToday.has(`${a.santri_id}:${a.kategori_id}`),
    })
  }

  const kategoriList = Array.from(kategoriMap.values())
    .map((k) => ({
      ...k,
      santri: k.santri.sort((a, b) => a.nama.localeCompare(b.nama)),
      doneCount: k.santri.filter((s) => s.done).length,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama))

  // 1 pengampuan (santri × kategori) = 1 setoran wajib per hari.
  const totalTugasHarian = relevantAssignments.length
  const selesaiHariIni = relevantAssignments.filter((a) =>
    doneToday.has(`${a.santri_id}:${a.kategori_id}`)
  ).length
  const belumHariIni = totalTugasHarian - selesaiHariIni

  // Santri UNIK. Sebelumnya kartu ini pakai relevantAssignments.length, jadi
  // santri yang diampu di 2 kategori kehitung 2x.
  const santriUnik = new Set(relevantAssignments.map((a) => a.santri_id)).size

  const absenData = (myProgress ?? []).filter((p) => p.absen !== null)
  const hadirCount = absenData.filter((p) => p.absen === false).length
  const kehadiranPct =
    absenData.length > 0
      ? Math.round((hadirCount / absenData.length) * 100)
      : null

  const lancarData = (myProgress ?? []).filter((p) => p.lancar !== null)
  const lancarCount = lancarData.filter((p) => p.lancar === true).length
  const kelancaranPct =
    lancarData.length > 0
      ? Math.round((lancarCount / lancarData.length) * 100)
      : null

  const tugasClass =
    totalTugasHarian === 0
      ? 'text-forest-800'
      : belumHariIni === 0
      ? 'text-success-500'
      : 'text-copper-600'

  return (
    <div>
      <PageHeader
        eyebrow={<>{istilah.jenisLabel} · Beranda</>}
        title={<>{institusi.nama}</>}
        subtitle={<>Ringkasan {istilah.murid} dan aktivitas kamu di institusi ini.</>}
      />

      {totalTugasHarian > 0 && (
        <div
          className={`mb-8 rounded-xl border p-4 ${
            belumHariIni === 0
              ? 'border-success-500/30 bg-success-500/10'
              : 'border-copper-500/30 bg-copper-500/10'
          }`}
        >
          <div className="text-sm font-medium text-ink-900">
            {belumHariIni === 0
              ? `Semua setoran hari ini sudah diisi (${selesaiHariIni}/${totalTugasHarian})`
              : `${belumHariIni} setoran belum diisi hari ini`}
          </div>
          {belumHariIni > 0 && (
            <p className="mt-1 text-xs text-ink-500 leading-relaxed">
              Tiap {istilah.murid} wajib diisi 1× sehari di setiap kategori
              yang kamu ampu. Klik nama {istilah.murid} di bawah untuk langsung
              buka formnya.
            </p>
          )}
        </div>
      )}

      <RaporCepatInstitusi institusiId={institusiId} isAdmin={false} adaPeriode={await adaPeriodeRapor(institusiId)} />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-10">
        <StatCard label={`${istilah.Murid} ampuan`} value={santriUnik} icon={GraduationCap} urutan={1} />
        <StatCard
          label="Setoran hari ini"
          icon={ClipboardCheck}
          value={<span className={tugasClass}>{selesaiHariIni}</span>}
          suffix={`/${totalTugasHarian}`}
          progress={totalTugasHarian > 0 ? (selesaiHariIni / totalTugasHarian) * 100 : null}
          urutan={2}
        />
        <StatCard label="Progres minggu ini" value={progresMingguIni ?? 0} icon={TrendingUp} urutan={3} />
        <StatCard
          label="Kehadiran"
          icon={CalendarCheck}
          value={kehadiranPct !== null ? `${kehadiranPct}%` : '—'}
          progress={kehadiranPct}
          urutan={4}
        />
        <StatCard
          label="Kelancaran"
          icon={Sparkles}
          value={kelancaranPct !== null ? `${kelancaranPct}%` : '—'}
          progress={kelancaranPct}
          urutan={5}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2 className="font-display text-2xl text-forest-800">
            Kategori yang saya ampu
          </h2>
          <Link
            href={`/institusi/${institusiId}/kategori`}
            className="text-xs text-ink-500 hover:text-forest-800 transition shrink-0"
          >
            Lihat checklist lengkap →
          </Link>
        </div>

        {kategoriList.length === 0 ? (
          <div className="bg-cream-50 border border-line rounded-xl p-8 text-center">
            <p className="text-sm text-ink-500">
              Belum ada {istilah.murid} yang ditugaskan ke kamu di institusi
              ini. Hubungi admin institusi.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {kategoriList.map((k) => (
              <div
                key={k.id}
                className="bg-cream-50 border border-line rounded-xl p-5"
              >
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <h3 className="font-display text-xl text-forest-800">
                      {k.nama}
                    </h3>
                    <div className="text-xs text-ink-500 mt-1">
                      {k.santri.length} santri
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-medium uppercase tracking-wider px-2 py-1 rounded border shrink-0 ${
                      k.doneCount === k.santri.length
                        ? 'text-success-500 bg-success-500/10 border-success-500/30'
                        : 'text-copper-600 bg-copper-500/10 border-copper-500/30'
                    }`}
                  >
                    {k.doneCount}/{k.santri.length} hari ini
                  </span>
                </div>
                <div className="pt-3 border-t border-line/60">
                  <div className="text-[10px] uppercase tracking-widest text-ink-500 mb-2">
                    {istilah.Murid} · klik untuk input setoran
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {k.santri.map((s) => (
                      <Link
                        key={s.id}
                        href={`/institusi/${institusiId}/santri/${s.id}?kategori=${k.id}`}
                        className={`text-xs border rounded-md px-2 py-1 transition ${
                          s.done
                            ? 'bg-success-500/10 border-success-500/30 text-success-500'
                            : 'bg-cream-100 border-line text-ink-700 hover:border-forest-700 hover:text-forest-800'
                        }`}
                      >
                        {s.done ? '✓ ' : ''}
                        {s.nama}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}