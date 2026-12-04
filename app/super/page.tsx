import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { Building2, GraduationCap, TrendingUp, UserPlus, Users } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import { QuickAction, StatCard } from '@/app/components/shell/cards'
import { RaporCepatSuper } from '@/app/components/shell/rapor-cepat'

export default async function SuperOverviewPage() {
  const supabase = await createClient()

  // Ambil counts pararel
  const [
    { count: countInstitusi },
    { count: countPengguna },
    { count: countSantri },
    { count: countProgres },
    { data: institusiList },
  ] = await Promise.all([
    supabase.from('institusi').select('*', { count: 'exact', head: true }),
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('santri').select('*', { count: 'exact', head: true }),
    supabase
      .from('progress')
      .select('*', { count: 'exact', head: true })
      .gte(
        'tanggal',
        new Date(new Date().setDate(1)).toISOString().split('T')[0]
      ),
    // Daftar institusi untuk dropdown rapor. Lewat koneksi server karena
    // aturan akses (RLS) bisa menyembunyikan baris institusi dari client
    // biasa. Aman: layout /super sudah memastikan ini super admin.
    createAdminClient().from('institusi').select('id, nama, jenis').order('nama'),
  ])

  const stats = [
    { label: 'Institusi aktif', value: countInstitusi ?? 0, href: '/super/institusi', icon: Building2 },
    { label: 'Pengguna terdaftar', value: countPengguna ?? 0, href: '/super/pengguna', icon: Users },
    { label: 'Santri', value: countSantri ?? 0, href: undefined, icon: GraduationCap },
    { label: 'Progres bulan ini', value: countProgres ?? 0, href: undefined, icon: TrendingUp },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Ringkasan"
        title="Sistem sekarang"
        subtitle="Ringkasan singkat aktivitas dan data terdaftar di seluruh institusi."
      />

      <RaporCepatSuper institusi={(institusiList ?? []) as { id: number; nama: string; jenis: string }[]} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        {stats.map((s, i) => (
          <StatCard key={s.label} label={s.label} value={s.value} href={s.href} icon={s.icon} urutan={i + 1} />
        ))}
      </div>

      <section>
        <div className="qa-eyebrow mb-1">Pintasan</div>
        <h2 className="font-display text-2xl text-forest-800 mb-4">Tindakan cepat</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <QuickAction
            href="/super/pengguna"
            icon={UserPlus}
            title="Tambah pengguna baru"
            description="Buat akun ustadz atau admin institusi"
            urutan={5}
          />
          <QuickAction
            href="/super/institusi"
            icon={Building2}
            title="Kelola institusi"
            description="Lihat RA, TPQ, dan Pondok Pesantren"
            urutan={6}
          />
        </div>
      </section>
    </div>
  )
}