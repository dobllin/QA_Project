// ============================================================
// FILE: app/cetak/jadwal/page.tsx
//
// Cetak / unduh PDF jadwal madrasah: A4 landscape, kop + BrandLogo,
// judul & tahun ajaran dari data, tabel lengkap (semua jenjang & hari),
// keterangan pengajar, PIC, ekskul, NB. PDF dibuat lewat dialog cetak
// browser ("Simpan sebagai PDF") → teks asli & tajam.
// Di luar /institusi/[id] supaya sidebar tidak ikut tercetak.
//
// URL: /cetak/jadwal?i=<institusiId>&j=<jadwalId>
// ============================================================

import { createAdminClient } from '@/utils/supabase/admin'
import { getIstilah } from '@/lib/istilah'
import {
  cekAksesJadwal,
  jadwalMilik,
  muatIsiJadwal,
  muatPengajar,
  muatPengaturan,
  pertemuanMingguIni,
} from '@/lib/jadwal/server'
import { KELOMPOK, susunTabel } from '@/lib/jadwal/inti'
import BrandLogo from '@/app/components/shell/brand-logo'
import TombolCetak from '../rapor/tombol-cetak'
import TabelJadwal, { KeteranganPengajar } from '@/app/institusi/[id]/jadwal/tabel-jadwal'

export const metadata = { title: 'Cetak jadwal madrasah' }

// Semua !important: postcss-cascade-layers menaikkan spesifisitas CSS aplikasi
// (:not(#\#)...), jadi gaya cetak inline ini kalah tanpa !important.
const GAYA = `
@page { size: A4 landscape; margin: 8mm; }
.cj-root { background: #d9d6cc !important; min-height: 100vh !important; padding: 16px 0 !important; }
.cj-kertas { width: 297mm !important; min-height: 210mm !important; margin: 0 auto !important; background: #fff !important; padding: 10mm !important; box-shadow: 0 4px 20px rgba(0,0,0,.15) !important; }
.cj-kertas .qj-wrap { max-height: none !important; overflow: visible !important; border-radius: 6px !important; }
.cj-kertas .qj-tabel { min-width: 0 !important; font-size: 10.5px !important; }
.cj-kertas .qj-kiri, .cj-kertas .qj-tabel thead th { position: static !important; box-shadow: none !important; }
.cj-kertas .qj-sel { min-height: 34px !important; padding: 4px 6px !important; gap: 2px !important; }
.cj-kertas .qj-pengajar { font-size: 10px !important; }
.cj-kertas .qj-tabel td.qj-hari { min-width: 0 !important; }
.cj-kertas .qj-jam-btn { min-height: 0 !important; padding: 4px 6px !important; }
.cj-kertas .qj-tabel tbody th, .cj-kertas .qj-tabel .qj-isi-kiri { padding: 4px 6px !important; }
.cj-blok { display: grid !important; grid-template-columns: 1.4fr 1fr 1fr !important; gap: 10px !important; margin-top: 10px !important; font-size: 11px !important; break-inside: avoid !important; }
.cj-blok h3 { font-weight: 700 !important; margin-bottom: 4px !important; font-size: 11.5px !important; }
.cj-blok ul, .cj-blok ol { margin: 0 !important; padding-left: 16px !important; }
.cj-blok .grid { display: grid !important; gap: 4px !important; grid-template-columns: 1fr 1fr !important; }
.cj-blok .grid li { padding: 3px 6px !important; }
* { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
@media print {
  .cj-tanpa-cetak { display: none !important; }
  .cj-root { padding: 0 !important; background: #fff !important; }
  .cj-kertas { width: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; }
  .qa-logo__ring { animation: none !important; }
}
`

export default async function CetakJadwalPage({ searchParams }: { searchParams: Promise<{ i?: string; j?: string }> }) {
  const sp = await searchParams
  const institusiId = Number(sp.i)
  const jadwalId = Number(sp.j)
  let pesan = ''
  try {
    if (!institusiId || !jadwalId) throw new Error('Jadwal tidak dipilih.')
    await cekAksesJadwal(institusiId)
    await jadwalMilik(institusiId, jadwalId)
  } catch (e) {
    pesan = e instanceof Error ? e.message : String(e)
  }
  if (pesan) return <div style={{ padding: 32, fontFamily: 'sans-serif' }}>{pesan}</div>

  const [isi, pengajar, { pengaturan }, { data: inst }] = await Promise.all([
    muatIsiJadwal(jadwalId),
    muatPengajar(institusiId),
    muatPengaturan(institusiId),
    createAdminClient().from('institusi').select('nama, jenis').eq('id', institusiId).single(),
  ])
  if (!isi) return <div style={{ padding: 32, fontFamily: 'sans-serif' }}>Jadwal tidak ditemukan.</div>

  const istilah = getIstilah((inst?.jenis as string) ?? '')
  const { pertemuan, posisi } = await pertemuanMingguIni(isi.info, pengaturan.mingguPerSemester)
  const data = { slot: isi.slot, jenjang: isi.jenjang, sel: isi.sel, pola: isi.pola, mapel: isi.mapel, pertemuanMingguIni: pertemuan }
  const hariSet = new Set<number>()
  isi.slot.forEach((s) => s.hari.forEach((h) => hariSet.add(h)))
  const hariList = hariSet.size ? Array.from(hariSet).sort() : [1, 2, 3, 4, 5, 6]
  const baris = susunTabel(data, hariList, isi.jenjang)
  const pengajarMap = new Map(pengajar.map((p) => [p.id, p]))
  const dipakai = new Set<number>()
  isi.sel.forEach((s) => s.pengajarId && dipakai.add(s.pengajarId))
  isi.mapel.forEach((m) => m.pengajarId && dipakai.add(m.pengajarId))
  pertemuan.forEach((x) => x.pengajarId && dipakai.add(x.pengajarId))
  const kel = KELOMPOK.find((k) => k.value === isi.info.kelompok)?.label ?? ''

  return (
    <div className="cj-root">
      <style>{GAYA}</style>
      <div
        className="cj-tanpa-cetak"
        style={{
          maxWidth: '297mm',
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
          Di dialog cetak pilih &ldquo;Simpan sebagai PDF&rdquo;, kertas A4, orientasi <b>Lanskap</b>, dan centang &ldquo;Grafis
          latar&rdquo; supaya warna pengajar ikut.
        </span>
        <TombolCetak />
      </div>
      <div className="cj-kertas">
        <header style={{ display: 'flex', alignItems: 'center', gap: 14, borderBottom: '3px double #cdbf9f', paddingBottom: 8, marginBottom: 10 }}>
          <BrandLogo size="lg" src={istilah.logo} alt={istilah.logoAlt} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#8a6418', fontWeight: 600 }}>
              {(inst?.nama as string) ?? ''}
            </div>
            <h1 className="font-display" style={{ fontSize: 22, lineHeight: 1.15, color: '#0b2e23', margin: '2px 0' }}>
              {isi.info.judul || `Jadwal Madrasah Santri ${kel}`}
            </h1>
            <div style={{ fontSize: 12, color: '#33463e' }}>
              Tahun Ajaran {isi.info.tahun_ajaran} · {kel}
              {posisi ? ` · Mapel umum: giliran semester ${posisi.semester} minggu ke-${posisi.minggu}` : ''}
            </div>
          </div>
        </header>
        <div className="qj-wrap">
          <TabelJadwal baris={baris} hariList={hariList} pengajar={pengajarMap} caption={`${isi.info.judul} ${isi.info.tahun_ajaran}`} />
        </div>
        <div className="cj-blok">
          <section>
            <h3>Keterangan pengajar</h3>
            <KeteranganPengajar daftar={pengajar.filter((p) => dipakai.has(p.id))} />
          </section>
          <section>
            <h3>PIC Madrasah</h3>
            <ul>
              {isi.info.pic.map((p, i) => (
                <li key={i}>
                  {p.peran}: {p.nama || '—'}
                </li>
              ))}
            </ul>
            {isi.info.ekskul.length > 0 && (
              <>
                <h3 style={{ marginTop: 8 }}>Jadwal ekskul</h3>
                <ul>
                  {isi.info.ekskul.map((e, i) => (
                    <li key={i}>
                      {e.nama}
                      {[e.hari, e.jam, e.pengajar].filter(Boolean).length ? ` — ${[e.hari, e.jam, e.pengajar].filter(Boolean).join(', ')}` : ''}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section>
            <h3>NB</h3>
            <ol>
              {isi.info.catatan.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
