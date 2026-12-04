// ============================================================
// FILE: lib/istilah-server.ts
//
// Versi server-only dari lib/istilah.ts.
//
// Server action tidak bisa pakai hook useIstilah(), padahal pesan
// error yang dikembalikannya tetap dibaca user. File ini menjembatani
// itu: ambil `jenis` institusi dari DB, lalu kembalikan objek Istilah.
//
// CARA PAKAI — panggil MALAS (lazy), cuma di jalur error:
//
//   if (!santri || santri.institusi_id !== institusiId) {
//     const { Murid } = await getIstilahInstitusi(institusiId)
//     return { error: `${Murid} tidak valid` }
//   }
//
// Sengaja TIDAK dipanggil di awal action, supaya jalur sukses tidak
// kena query tambahan. Jalur error jarang kejadian, jadi satu query
// ekstra di situ tidak terasa.
//
// JANGAN import file ini dari client component — dia menarik
// utils/supabase/server yang cuma jalan di server.
// ============================================================

import { createClient } from '@/utils/supabase/server'
import { getIstilah, type Istilah } from './istilah'

/**
 * Ambil istilah satu institusi dari DB.
 * Kalau query gagal (institusi tidak ada, RLS menolak, dsb), jatuh ke
 * istilah umum — pesan error tetap keluar, tidak ikut error.
 */
export async function getIstilahInstitusi(
  institusiId: number
): Promise<Istilah> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('institusi')
      .select('jenis')
      .eq('id', institusiId)
      .single()
    return getIstilah(data?.jenis as string | undefined)
  } catch {
    return getIstilah('')
  }
}
