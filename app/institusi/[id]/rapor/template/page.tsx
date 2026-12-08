// ============================================================
// FILE: app/institusi/[id]/rapor/template/page.tsx
//
// Perpustakaan template deskripsi rapor: template bersama institusi
// (dikelola admin) + template milik guru yang sedang masuk.
// ============================================================

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/utils/supabase/admin'
import { cekAkses, muatConfig, type AksesRapor } from '@/lib/rapor/server'
import PageHeader from '@/app/components/shell/page-header'
import TemplateClient, { type TemplateItem } from './template-client'

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const institusiId = Number(id)

  let akses: AksesRapor
  try {
    akses = await cekAkses(institusiId)
  } catch {
    redirect(`/institusi/${institusiId}`)
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('rapor_template')
    .select('id, pemilik_id, nama, kategori, teks, target, urutan')
    .eq('institusi_id', institusiId)
    .or(`pemilik_id.is.null,pemilik_id.eq.${akses.userId}`)
    .order('urutan')
    .order('nama')

  if (error) {
    return (
      <div className="max-w-2xl">
        <PageHeader
          back={{ href: `/institusi/${institusiId}/rapor`, label: 'Kembali ke rapor' }}
          eyebrow="Rapor"
          title="Template deskripsi"
        />
        <div className="bg-error-50 border border-error-500/30 text-ink-900 rounded-xl p-5 text-sm leading-relaxed">
          <p className="font-medium mb-2">Database template belum disiapkan.</p>
          <p>
            Jalankan isi file <code>supabase/rapor-template.sql</code> di Supabase → SQL Editor, lalu muat ulang
            halaman ini.
          </p>
          <p className="mt-2 text-ink-500">Detail: {error.message}</p>
        </div>
      </div>
    )
  }

  const rows = data ?? []
  // Jumlah sel rapor yang memakai tiap template (untuk peringatan hapus).
  const dipakai = await Promise.all(
    rows.map((t) =>
      admin
        .from('rapor_nilai')
        .select('id', { count: 'exact', head: true })
        .eq('template_id', t.id)
        .then((r) => r.count ?? 0)
    )
  )
  const templates: TemplateItem[] = rows.map((t, i) => ({
    id: t.id as number,
    bersama: t.pemilik_id === null,
    nama: t.nama as string,
    kategori: t.kategori as string,
    teks: t.teks as string,
    target: t.target as TemplateItem['target'],
    dipakai: dipakai[i],
  }))
  const config = await muatConfig(institusiId)

  return (
    <TemplateClient
      institusiId={institusiId}
      isAdmin={akses.isAdmin}
      templates={templates}
      batasSaran={config.saranTemplate}
    />
  )
}
