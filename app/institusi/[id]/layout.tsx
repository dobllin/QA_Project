import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AppShell from '@/app/components/app-shell'
import { getIstilah } from '@/lib/istilah'
import { menuInstitusi } from '@/lib/menu'

const peranLabel: Record<string, string> = {
  ustadz: 'Ustadz',
  ustadzah: 'Ustadzah',
  admin: 'Admin institusi',
}

export default async function InstitusiLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const institusiId = Number(id)

  if (!institusiId || Number.isNaN(institusiId)) redirect('/institusi')

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('nama, is_super_admin')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/')

  const { data: institusi } = await supabase
    .from('institusi')
    .select('id, nama, jenis')
    .eq('id', institusiId)
    .single()

  if (!institusi) redirect('/institusi')

  let userPerans: string[] = []
  if (profile.is_super_admin) {
    userPerans = ['admin']
  } else {
    const { data: assignments } = await supabase
      .from('user_institusi')
      .select('peran')
      .eq('user_id', user.id)
      .eq('institusi_id', institusiId)

    if (!assignments || assignments.length === 0) {
      redirect('/institusi')
    }
    userPerans = assignments.map((a) => a.peran)
  }

  const isAdmin = userPerans.includes('admin')
  // Istilah + logo institusi ini. Dikirim ke AppShell supaya semua
  // client component di bawahnya bisa baca lewat useIstilah().
  const istilah = getIstilah(institusi.jenis)

  const { count: totalAssignments } = await supabase
    .from('user_institusi')
    .select('institusi_id', { count: 'exact', head: true })
    .eq('user_id', user.id)

  const hasMultipleInstitusi =
    (totalAssignments ?? 0) > 1 || profile.is_super_admin

  return (
    <AppShell
      istilah={istilah}
      konfigurasi={{
        // Label peran di sidebar: admin → ADMIN INSTITUSI, ustadz/ustadzah → GURU.
        peran: isAdmin ? 'Admin Institusi' : 'Guru',
        subjudul: institusi.nama,
        nama: profile.nama,
        peranDetail: userPerans.map((p) => peranLabel[p] ?? p).join(' · '),
        menu: menuInstitusi({ institusiId: institusi.id, isAdmin, istilah }),
        kembali: hasMultipleInstitusi
          ? profile.is_super_admin
            ? { label: 'Dashboard super admin', href: '/super' }
            : { label: 'Pilih institusi lain', href: '/institusi' }
          : undefined,
      }}
    >
      {children}
    </AppShell>
  )
}
