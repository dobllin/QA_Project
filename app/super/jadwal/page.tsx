// ============================================================
// FILE: app/super/jadwal/page.tsx
//
// Super admin: lihat jadwal madrasah semua institusi.
// ============================================================

import Link from 'next/link'
import { createAdminClient } from '@/utils/supabase/admin'
import PageHeader from '@/app/components/shell/page-header'
import { KELOMPOK } from '@/lib/jadwal/inti'

export default async function SuperJadwalPage() {
  // Layout /super sudah memastikan hanya super admin yang sampai di sini.
  const admin = createAdminClient()
  const [{ data: inst }, jadwal] = await Promise.all([
    admin.from('institusi').select('id, nama, jenis').order('nama'),
    admin.from('jadwal').select('institusi_id, tahun_ajaran, kelompok').order('tahun_ajaran', { ascending: false }),
  ])
  const belumSiap = !!jadwal.error
  const per = new Map<number, { tahun_ajaran: string; kelompok: string }[]>()
  for (const j of jadwal.data ?? []) {
    const arr = per.get(j.institusi_id as number) ?? []
    arr.push({ tahun_ajaran: j.tahun_ajaran as string, kelompok: j.kelompok as string })
    per.set(j.institusi_id as number, arr)
  }
  return (
    <div>
      <PageHeader eyebrow="Super admin" title="Jadwal madrasah" subtitle="Buka jadwal tiap institusi. Super admin bisa melihat dan mengedit semuanya." />
      {belumSiap && (
        <p className="text-sm text-error-500 mb-4">
          Database jadwal belum disiapkan. Jalankan <code>supabase/jadwal.sql</code> di Supabase → SQL Editor.
        </p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(inst ?? []).map((i, n) => {
          const daftar = per.get(i.id as number) ?? []
          return (
            <li key={i.id as number}>
              <Link
                href={`/institusi/${i.id}/jadwal`}
                className="qa-card qa-card--hover qa-rise block p-5"
                style={{ ['--i' as string]: n }}
              >
                <div className="font-medium text-ink-900">{i.nama as string}</div>
                <div className="text-xs text-ink-500 mt-1">
                  {daftar.length
                    ? daftar
                        .slice(0, 4)
                        .map((d) => `${d.tahun_ajaran} ${KELOMPOK.find((k) => k.value === d.kelompok)?.label ?? d.kelompok}`)
                        .join(' · ')
                    : 'Belum ada jadwal'}
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
