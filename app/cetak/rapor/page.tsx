// ============================================================
// FILE: app/cetak/rapor/page.tsx
//
// Halaman cetak rapor A4 (satu atau banyak / satu kelas).
// Sengaja di luar /institusi/[id] supaya sidebar aplikasi tidak ikut
// tercetak. PDF dibuat lewat dialog cetak browser ("Simpan sebagai
// PDF"): teks asli, tajam, dan huruf Arab tersambung dengan benar.
//
// URL: /cetak/rapor?i=<institusiId>&ids=<raporId,raporId,...>
// ============================================================

import { bolehSantri, cekAkses, muatConfig, muatRapor, peringkatMahad } from '@/lib/rapor/server'
import DokumenRapor, { GAYA_RAPOR } from '@/app/institusi/[id]/rapor/dokumen-rapor'
import { fontArab } from '@/app/institusi/[id]/rapor/font-arab'
import TombolCetak from './tombol-cetak'

export const metadata = { title: 'Cetak rapor' }

export default async function CetakRaporPage({
  searchParams,
}: {
  searchParams: Promise<{ i?: string; ids?: string }>
}) {
  const sp = await searchParams
  const institusiId = Number(sp.i)
  const ids = (sp.ids ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s))
    .slice(0, 300)

  let pesan = ''
  let items: Awaited<ReturnType<typeof muatRapor>> = []
  try {
    if (!institusiId || !ids.length) throw new Error('Tidak ada rapor yang dipilih.')
    const akses = await cekAkses(institusiId)
    items = (await muatRapor(ids)).filter(
      (it) => it.rapor.institusi_id === institusiId && bolehSantri(akses, it.santri.id)
    )
    if (!items.length) throw new Error('Rapor tidak ditemukan atau bukan binaan Anda.')
  } catch (e) {
    pesan = e instanceof Error ? e.message : String(e)
  }

  if (pesan) {
    return <div style={{ padding: 32, fontFamily: 'sans-serif' }}>{pesan}</div>
  }

  const config = await muatConfig(institusiId)
  // Peringkat Ma'had per (periode, penilaian).
  const peringkat = new Map<string, { peringkat: number; dari: number }>()
  const grupMahad = new Set(
    items.filter((i) => i.rapor.jenis_dokumen === 'mahad').map((i) => `${i.periode.id}|${i.rapor.jenis_penilaian}`)
  )
  for (const g of grupMahad) {
    const [pid, pen] = g.split('|')
    const m = await peringkatMahad(institusiId, Number(pid), pen as 'uts' | 'uas', config)
    m.forEach((v, k) => peringkat.set(k, v))
  }
  const draf = items.filter((i) => i.rapor.status !== 'final').length

  return (
    <div className={`rp-root ${fontArab.variable}`} style={{ background: '#d9d6cc', minHeight: '100vh', padding: '16px 0' }}>
      <style>{GAYA_RAPOR}</style>
      <style>{`@media print{.rp-tanpa-cetak,[role=status]{display:none !important}.rp-root{padding:0 !important;background:#fff !important}}`}</style>
      <div
        className="rp-tanpa-cetak"
        style={{
          maxWidth: '210mm',
          margin: '0 auto 12px',
          padding: '0 12px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          justifyContent: 'space-between',
          fontFamily: 'Arial, sans-serif',
          fontSize: 14,
        }}
      >
        <span>
          {items.length} rapor{draf ? ` · ${draf} masih draf (ditandai "DRAF")` : ''}. Di dialog cetak pilih
          &ldquo;Simpan sebagai PDF&rdquo;, kertas A4, margin &ldquo;Tidak ada&rdquo;.
        </span>
        <TombolCetak />
      </div>
      {items.map((it) => {
        const p = peringkat.get(it.rapor.id)
        return (
          <DokumenRapor
            key={it.rapor.id}
            item={it}
            config={config}
            peringkat={p?.peringkat ?? null}
            jumlahPeringkat={p?.dari}
          />
        )
      })}
    </div>
  )
}
