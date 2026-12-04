import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import AppShell from '@/app/components/app-shell'
import { menuSuperAdmin } from '@/lib/menu'

export default async function SuperLayout({
  children,
}: {
  children: React.ReactNode
}) {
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

  if (!profile?.is_super_admin) redirect('/')

  return (
    <AppShell
      konfigurasi={{
        peran: 'Super Admin',
        nama: profile.nama,
        peranDetail: 'Super admin',
        menu: menuSuperAdmin(),
      }}
    >
      {children}
    </AppShell>
  )
}
