'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/pemilih.tsx
//
// Pemilih kelompok (tab pil Akhwat/Ikhwan) + tahun ajaran. Pilihan
// disimpan di URL (?k=&ta=) supaya bisa dibagikan & dipakai semua
// sub-halaman jadwal. Juga gaya tombol/isian bersama.
// ============================================================

import { useSyncExternalStore, useTransition, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import TabPil from '@/app/components/shell/tab-pil'
import { KELOMPOK, type Kelompok } from '@/lib/jadwal/inti'

export const inputCls =
  'w-full min-h-[44px] px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm text-ink-900 focus:outline-none focus:border-forest-700 focus-visible:ring-2 focus-visible:ring-copper-500/40'
export const btnUtama =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper-500'
export const btnKedua =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-ink-900 bg-cream-50 border border-line rounded-lg hover:border-forest-700 disabled:opacity-60 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper-500'
export const btnBahaya =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-error-500 bg-cream-50 border border-error-500/40 rounded-lg hover:bg-error-50 disabled:opacity-60 transition'

export function useUbahUrl() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const [pending, start] = useTransition()
  const ubah = (kv: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(kv)) {
      if (v === null || v === '') q.delete(k)
      else q.set(k, v)
    }
    start(() => router.push(`${pathname}?${q.toString()}`, { scroll: false }))
  }
  return { ubah, pending }
}

export default function Pemilih({
  kelompok,
  ta,
  taList,
  children,
}: {
  kelompok: Kelompok
  ta: string
  taList: string[]
  children?: ReactNode
}) {
  const { ubah, pending } = useUbahUrl()
  return (
    <div className="flex flex-wrap items-end gap-3 mb-5" aria-busy={pending}>
      <div className="w-full sm:w-64">
        <TabPil
          label="Kelompok"
          opsi={KELOMPOK.map((k) => ({ value: k.value, label: k.label }))}
          value={kelompok}
          onChange={(v) => ubah({ k: v, j: null })}
        />
      </div>
      <label className="text-xs text-ink-500 w-[calc(50%-6px)] sm:w-44">
        Tahun ajaran
        <select className={`${inputCls} mt-1`} value={ta} onChange={(e) => ubah({ ta: e.target.value, j: null })}>
          {taList.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {children}
      {pending && <span className="text-xs text-ink-500 self-center">Memuat…</span>}
    </div>
  )
}

export function KotakPesan({ jenis, children }: { jenis: 'peringatan' | 'error' | 'info'; children: ReactNode }) {
  const cls =
    jenis === 'error'
      ? 'bg-error-50 border-error-500/30'
      : jenis === 'peringatan'
        ? 'bg-[#fbf1d9] border-copper-500/40'
        : 'bg-cream-50 border-line'
  return (
    <div role={jenis === 'info' ? 'status' : 'alert'} className={`border rounded-xl px-4 py-3 text-sm text-ink-900 leading-relaxed ${cls}`}>
      {children}
    </div>
  )
}

export function BelumSiap({ error }: { error?: string }) {
  return (
    <KotakPesan jenis="error">
      <p className="font-medium mb-1">Database jadwal belum disiapkan.</p>
      <p>
        Jalankan isi file <code>supabase/jadwal.sql</code> di Supabase → SQL Editor, lalu muat ulang halaman ini.
      </p>
      {error && <p className="mt-1 text-ink-500">Detail: {error}</p>}
    </KotakPesan>
  )
}

// Waktu sekarang tanpa efek: berdetak tiap 30 detik, null saat render server
// (penanda "Sekarang" / "berikutnya" baru muncul setelah halaman hidup).
const detak = (cb: () => void) => {
  const t = window.setInterval(cb, 30000)
  return () => window.clearInterval(t)
}
export function useSekarang(): Date | null {
  const t = useSyncExternalStore(
    detak,
    () => Math.floor(Date.now() / 30000),
    () => 0
  )
  return t ? new Date(t * 30000) : null
}
