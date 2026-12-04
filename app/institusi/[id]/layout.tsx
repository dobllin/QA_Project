import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { logout } from '../../login/actions'
import AppShell from '@/app/components/app-shell'
import { getIstilah } from '@/lib/istilah'
import GantiPassword from '@/app/components/ganti-password'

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
  const isPondok = istilah.isPondok

  const { count: totalAssignments } = await supabase
    .from('user_institusi')
    .select('institusi_id', { count: 'exact', head: true })
    .eq('user_id', user.id)

  const hasMultipleInstitusi =
    (totalAssignments ?? 0) > 1 || profile.is_super_admin

  return (
    <AppShell
      istilah={istilah}
      brand={
        <Link href={`/institusi/${institusi.id}`} className="block min-w-0">
          <div className="text-[9px] font-medium uppercase tracking-[0.16em] text-copper-600 truncate">
            {istilah.jenisLabel}
          </div>
          <div className="font-display text-base text-forest-800 leading-tight truncate">
            {institusi.nama}
          </div>
        </Link>
      }
      sidebar={
        <>
          <div className="p-6 border-b border-line">
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-copper-600 mb-1">
              {istilah.jenisLabel}
            </div>
            <Link href={`/institusi/${institusi.id}`}>
              <div className="font-display text-lg text-forest-800 leading-tight">
                {institusi.nama}
              </div>
            </Link>
            <div className="mt-3 pt-3 border-t border-line/60">
              <div className="text-xs text-ink-500 mb-0.5">{profile.nama}</div>
              <div className="text-[10px] uppercase tracking-widest text-ink-400">
                {userPerans.map((p) => peranLabel[p] ?? p).join(' · ')}
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-0.5">
            <NavItem href={`/institusi/${institusi.id}`}>Ringkasan</NavItem>
            <NavItem href={`/institusi/${institusi.id}/santri`}>
              {isAdmin ? `Semua ${istilah.murid}` : `${istilah.Murid} saya`}
            </NavItem>

            {isAdmin && (
              <>
                <NavItem href={`/institusi/${institusi.id}/kategori`}>
                  Kategori
                </NavItem>
                <NavItem href={`/institusi/${institusi.id}/kehadiran`}>
                  Kehadiran
                </NavItem>
              </>
            )}

            <NavItem href={`/institusi/${institusi.id}/laporan`}>
              {isAdmin ? 'Laporan' : 'Laporan & absensi'}
            </NavItem>

            <NavItem href={`/institusi/${institusi.id}/rapor`}>
              Rapor
            </NavItem>

            <NavItem href={`/institusi/${institusi.id}/target`}>
              Target
            </NavItem>

            {isPondok && (
              <NavItem href={`/institusi/${institusi.id}/recap`}>
                Recap poin
              </NavItem>
            )}
          </nav>

          <div className="p-4 border-t border-line space-y-2">
            {hasMultipleInstitusi && (
              <Link
                href={profile.is_super_admin ? '/super' : '/institusi'}
                className="block text-xs text-ink-500 hover:text-ink-900 transition"
              >
                ←{' '}
                {profile.is_super_admin
                  ? 'Dashboard super admin'
                  : 'Pilih institusi lain'}
              </Link>
            )}
            <GantiPassword />
            <form action={logout}>
              <button
                type="submit"
                className="text-xs text-ink-500 hover:text-ink-900 transition"
              >
                Keluar dari sistem
              </button>
            </form>
          </div>
        </>
      }
    >
      {children}
    </AppShell>
  )
}

function NavItem({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className="block px-3 py-2 rounded-md text-sm text-ink-700 hover:bg-cream-200/60 transition"
    >
      {children}
    </Link>
  )
}