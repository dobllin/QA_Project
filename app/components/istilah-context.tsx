'use client'

// ============================================================
// FILE: app/components/istilah-context.tsx
//
// Menyalurkan objek Istilah ke semua client component di bawah
// AppShell tanpa prop drilling.
//
// Kenapa context, bukan prop biasa: teks "santri" tersebar di
// belasan komponen, termasuk subkomponen dalam file yang sama
// (SantriForm, SantriEditRow, SantriRow). Kalau lewat prop, tiap
// lapisan harus ikut diubah cuma buat nerusin. Context memotong itu.
//
// Server component TIDAK bisa pakai hook ini. Di server, panggil
// getIstilah(institusi.jenis) langsung dari '@/lib/istilah'.
// ============================================================

import { createContext, useContext } from 'react'
import { ISTILAH_UMUM, type Istilah } from '@/lib/istilah'

const IstilahContext = createContext<Istilah>(ISTILAH_UMUM)

export function IstilahProvider({
  value,
  children,
}: {
  value: Istilah
  children: React.ReactNode
}) {
  return (
    <IstilahContext.Provider value={value}>{children}</IstilahContext.Provider>
  )
}

/**
 * Ambil istilah institusi yang sedang dibuka.
 * Kalau dipanggil di luar provider, otomatis jatuh ke istilah umum
 * ("santri"), jadi tidak akan meledak.
 */
export function useIstilah(): Istilah {
  return useContext(IstilahContext)
}
