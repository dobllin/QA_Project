import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { logout } from './login/actions'
import BrandLogo from '@/app/components/shell/brand-logo'

export default async function HomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Ambil profile & daftar institusi SEKALIGUS (paralel), bukan satu-satu.
  // Sebelumnya berurutan sehingga total waktunya = jumlah semua query.
  const [{ data: profile }, { data: userInst }] = await Promise.all([
    supabase
      .from('profiles')
      .select('nama, is_super_admin')
      .eq('id', user.id)
      .single(),
    supabase
      .from('user_institusi')
      .select('institusi_id')
      .eq('user_id', user.id),
  ])

  if (!profile) {
    return (
      <StatusPage
        title="Akun belum lengkap"
        message="Akun kamu belum terdaftar di sistem. Hubungi super admin untuk diaktifkan."
      />
    )
  }

  // Super admin → dashboard master
  if (profile.is_super_admin) {
    redirect('/super')
  }

  if (!userInst || userInst.length === 0) {
    return (
      <StatusPage
        title="Belum ada tugas mengajar"
        message="Kamu belum ditugaskan ke institusi manapun. Hubungi admin untuk mengaktifkan akses."
      />
    )
  }

  // Non-super admin dengan assignment → institusi picker
  redirect('/institusi')
}

function StatusPage({
  title,
  message,
}: {
  title: string
  message: string
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-3 mb-4">
          <BrandLogo size="lg" />
          <div className="qa-eyebrow">Sistem Pesantren</div>
        </div>
        <div className="bg-cream-50 rounded-2xl border border-line p-8 text-center">
          <h1 className="qa-page-title mb-3" style={{ fontSize: 26 }}>
            {title}
          </h1>
          <p className="text-sm text-ink-500 mb-6 leading-relaxed">{message}</p>
          <form action={logout}>
            <button
              type="submit"
              className="text-xs text-ink-500 hover:text-ink-900 border border-line rounded-lg px-4 py-2 transition"
            >
              Keluar
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}