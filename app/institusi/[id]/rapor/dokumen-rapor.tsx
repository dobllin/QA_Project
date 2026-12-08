// ============================================================
// FILE: app/institusi/[id]/rapor/dokumen-rapor.tsx
//
// Tampilan dokumen rapor ukuran A4 — dipakai bersama oleh pratinjau
// di editor dan halaman cetak, jadi hasil cetak = yang dilihat guru.
// Komponen murni (tanpa hook), aman dipakai di server & client.
//
// Teks Arab: elemen .rp-ar memakai font Amiri (variabel --font-arab)
// dengan dir="rtl" + unicode-bidi: isolate, supaya huruf tersambung
// dan urutannya tidak terbalik walau berada di dalam teks Latin.
// ============================================================

import type { RaporLengkap, NilaiRow } from '@/lib/rapor/server'
import {
  judulDokumen,
  KETERANGAN_HURUF,
  PILIHAN_PERKEMBANGAN,
  type BarisRapor,
  type RaporConfig,
} from '@/lib/rapor/template'
import { KOLOM_ABSEN, cariPredikat, formatNilai, nilaiEfektif, ringkasanNilai, teksCapaian } from '@/lib/rapor/hitung'
import { konteksBaris, teksDeskripsi } from '@/lib/rapor/deskripsi'

export type DokumenProps = {
  item: RaporLengkap
  config: RaporConfig
  /** Peringkat hasil hitung di kelas (dokumen Ma'had). */
  peringkat?: number | null
  jumlahPeringkat?: number
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export function tanggalIndo(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return `${d} ${BULAN[m - 1]} ${y}`
}

export function selMap(nilai: NilaiRow[]) {
  return new Map(nilai.map((n) => [`${n.baris_key}|${n.kolom}`, n]))
}

const Ar = ({ children }: { children?: string }) =>
  children ? (
    <span className="rp-ar" dir="rtl" lang="ar">
      {children}
    </span>
  ) : null

function Kop({ config, judul }: { config: RaporConfig; judul: string[] }) {
  const k = config.kop
  return (
    <header className="rp-kop">
      {k.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="rp-logo" src={k.logo} alt="Logo lembaga" />
      ) : (
        <div className="rp-logo" />
      )}
      <div className="rp-kop-teks">
        {k.arab && (
          <div className="rp-kop-arab">
            <Ar>{k.arab}</Ar>
          </div>
        )}
        {judul.map((j, i) => (
          <div key={i} className="rp-kop-judul">
            {j}
          </div>
        ))}
        {k.identitas && <div className="rp-kop-kecil rp-pre">{k.identitas}</div>}
        {k.alamat && <div className="rp-kop-kecil">{k.alamat}</div>}
        {k.kontak && <div className="rp-kop-kecil">{k.kontak}</div>}
      </div>
      <div className="rp-logo rp-logo-kanan" />
    </header>
  )
}

function Identitas({ kiri, kanan }: { kiri: [string, string][]; kanan: [string, string][] }) {
  const baris = Math.max(kiri.length, kanan.length)
  return (
    <table className="rp-identitas">
      <tbody>
        {Array.from({ length: baris }).map((_, i) => (
          <tr key={i}>
            <td className="rp-id-label">{kiri[i]?.[0]}</td>
            <td className="rp-id-titik">{kiri[i] ? ':' : ''}</td>
            <td className="rp-id-isi">{kiri[i]?.[1]}</td>
            <td className="rp-id-label">{kanan[i]?.[0]}</td>
            <td className="rp-id-titik">{kanan[i] ? ':' : ''}</td>
            <td className="rp-id-isi">{kanan[i]?.[1]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TandaTangan({
  kota,
  tanggal,
  kiri,
  kanan,
  namaKanan,
}: {
  kota: string
  tanggal: string
  kiri: string
  kanan: string
  namaKanan: string
}) {
  return (
    <div className="rp-ttd">
      <div className="rp-ttd-kol">
        <div>&nbsp;</div>
        <div>{kiri}</div>
        <div className="rp-ttd-ruang" />
        <div className="rp-ttd-garis">..................................................</div>
      </div>
      <div className="rp-ttd-kol">
        <div>
          {kota}, {tanggal || '..............................'}
        </div>
        <div>{kanan}</div>
        <div className="rp-ttd-ruang" />
        <div className="rp-ttd-nama">{namaKanan || '..................................................'}</div>
      </div>
    </div>
  )
}

function Draf({ status }: { status: string }) {
  return status === 'final' ? null : <div className="rp-draf">DRAF — belum final</div>
}

function semesterTeks(s: number) {
  return `${s} (${s === 1 ? 'Ganjil' : 'Genap'})`
}

// ---------------- Lampiran: kehadiran per mapel ----------------
/**
 * Halaman tambahan rekap absen per mapel. Hanya tercetak kalau ada
 * data (otomatis/manual) di minimal satu mapel, supaya rapor tanpa
 * absen mapel tetap sama seperti sebelumnya.
 */
function LampiranAbsenMapel({
  item,
  config,
  judulKop,
  baris,
}: {
  item: RaporLengkap
  config: RaporConfig
  judulKop: string[]
  baris: BarisRapor[]
}) {
  const { rapor, santri, periode } = item
  const sel = selMap(item.nilai)
  const rekap = baris
    .filter((b) => b.label)
    .map((b) => {
      const v = Object.fromEntries(KOLOM_ABSEN.map((k) => [k, nilaiEfektif(sel.get(`${b.key}|${k}`))])) as Record<
        (typeof KOLOM_ABSEN)[number],
        number | null
      >
      const ada = KOLOM_ABSEN.some((k) => v[k] !== null)
      const total = KOLOM_ABSEN.reduce((a, k) => a + (v[k] ?? 0), 0)
      return { b, v, ada, persen: ada && total > 0 ? Math.round(((v.hadir ?? 0) / total) * 100) : null }
    })
  if (!rekap.some((r) => r.ada)) return null
  return (
    <section className="rp-page">
      <Draf status={rapor.status} />
      <Kop config={config} judul={judulKop} />
      <h1 className="rp-judul">REKAP KEHADIRAN PER MATA PELAJARAN</h1>
      <Identitas
        kiri={[
          ['Nama', santri.nama],
          ['No. Induk', santri.no_induk ?? ''],
        ]}
        kanan={[
          ['Kelas', santri.kelas ?? ''],
          ['Semester', semesterTeks(periode.semester)],
          ['Tahun Ajaran', periode.tahun_ajaran],
        ]}
      />
      <table className="rp-tabel">
        <thead>
          <tr>
            <th style={{ width: '8mm' }}>No</th>
            <th>Mata Pelajaran</th>
            <th style={{ width: '16mm' }}>Hadir</th>
            <th style={{ width: '16mm' }}>Sakit</th>
            <th style={{ width: '16mm' }}>Izin</th>
            <th style={{ width: '16mm' }}>Alpha</th>
            <th style={{ width: '18mm' }}>% Hadir</th>
          </tr>
        </thead>
        <tbody>
          {rekap.map(({ b, v, ada, persen }, i) => (
            <tr key={b.key}>
              <td className="rp-c">{i + 1}</td>
              <td>{b.label}</td>
              {KOLOM_ABSEN.map((k) => (
                <td key={k} className="rp-c">
                  {ada ? formatNilai(v[k] ?? 0) : ''}
                </td>
              ))}
              <td className="rp-c">{persen === null ? '' : `${persen}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="rp-kecil">Jumlah pertemuan per mata pelajaran selama periode penilaian.</p>
    </section>
  )
}

// ---------------- Dokumen 3: Ma'had ----------------
function DokumenMahad({ item, config, peringkat, jumlahPeringkat }: DokumenProps) {
  const { rapor, santri, periode } = item
  const sel = selMap(item.nilai)
  const data = rapor.data as Record<string, unknown>
  const baris = config.baris.mahad
  const grupUtama = baris.filter((b) => b.grup !== 'MUATAN LOKAL')
  const grupLokal = baris.filter((b) => b.grup === 'MUATAN LOKAL')

  const nilaiRaport = (b: BarisRapor) => nilaiEfektif(sel.get(`${b.key}|nilai`))
  const ringkas = ringkasanNilai(baris.map(nilaiRaport))
  const tRata = cariPredikat(ringkas.rata, config.predikatMahad)
  const peringkatTeks = data.sembunyikan_peringkat
    ? ''
    : (data.peringkat_manual as string) || (peringkat ? `${peringkat}${jumlahPeringkat ? ` dari ${jumlahPeringkat}` : ''}` : '')

  const v = (k: string) => nilaiEfektif(sel.get(`${k}|nilai`))
  const juz = v('hafalan_juz')
  const hal = v('hafalan_halaman')
  const lHal = v('lanjut_halaman')
  const lJuz = v('lanjut_juz')

  const barisTabel = (b: BarisRapor) => {
    const s = sel.get(`${b.key}|nilai`)
    const nr = nilaiRaport(b)
    const nu = nilaiEfektif(sel.get(`${b.key}|uts`))
    const t = cariPredikat(nr ?? nu, config.predikatMahad)
    const lanjutan = !b.no && !b.label
    return (
      <tr key={b.key} className={lanjutan ? 'rp-lanjutan' : ''}>
        <td className="rp-c">{b.no}</td>
        <td>
          {b.label}{' '}
          {b.labelArab ? (
            <span className="rp-ar-kecil">
              (<Ar>{b.labelArab}</Ar>)
            </span>
          ) : null}
        </td>
        <td className="rp-c">
          <Ar>{b.kitab}</Ar>
        </td>
        <td className="rp-c">{s?.predikat_manual || t?.huruf || ''}</td>
        <td className="rp-c">{formatNilai(nu)}</td>
        <td className="rp-c">{formatNilai(nr)}</td>
        {(() => {
          const ket = teksDeskripsi(
            s,
            'mahad',
            konteksBaris({ nama: item.santri.nama, periode: item.periode, label: b.label, kitab: b.kitab, nilai: nr ?? nu, predikat: t?.label }),
            t?.label ?? ''
          )
          // Kalimat panjang (template/manual) rata kiri & kecil; label predikat tetap di tengah.
          return <td className={ket.length > 24 ? 'rp-kecil' : 'rp-c'}>{ket}</td>
        })()}
      </tr>
    )
  }

  return (
    <>
    <section className="rp-page">
      <Draf status={rapor.status} />
      <Kop config={config} judul={config.kop.judulMahad} />
      <h1 className="rp-judul">{judulDokumen('mahad', rapor.jenis_penilaian)}</h1>
      <Identitas
        kiri={[
          ['No. Absen', santri.no_absen ?? ''],
          ['Nama', santri.nama],
          ['No. Induk', santri.no_induk ?? ''],
        ]}
        kanan={[
          ['Kelas', santri.kelas ?? ''],
          ['Semester', semesterTeks(periode.semester)],
          ['Tahun Ajaran', periode.tahun_ajaran],
        ]}
      />
      <table className="rp-tabel">
        <thead>
          <tr>
            <th style={{ width: '7mm' }}>No</th>
            <th>Aspek</th>
            <th style={{ width: '33mm' }}>Kitab</th>
            <th style={{ width: '16mm' }}>Prestasi</th>
            <th style={{ width: '16mm' }}>Nilai {rapor.jenis_penilaian === 'uts' ? 'UTS' : 'UAS'}</th>
            <th style={{ width: '16mm' }}>Nilai Raport</th>
            <th style={{ width: '26mm' }}>Keterangan</th>
          </tr>
        </thead>
        <tbody>
          {grupUtama.map(barisTabel)}
          {grupLokal.length > 0 && (
            <tr className="rp-grup">
              <td colSpan={7}>MUATAN LOKAL</td>
            </tr>
          )}
          {grupLokal.map(barisTabel)}
          <tr className="rp-ringkas">
            <td colSpan={5}>JUMLAH</td>
            <td className="rp-c">{formatNilai(ringkas.jumlah)}</td>
            <td />
          </tr>
          <tr className="rp-ringkas">
            <td colSpan={3}>RATA-RATA</td>
            <td className="rp-c">{tRata?.huruf ?? ''}</td>
            <td />
            <td className="rp-c">{formatNilai(ringkas.rata)}</td>
            <td className="rp-c">{tRata?.label ?? ''}</td>
          </tr>
          <tr className="rp-ringkas">
            <td colSpan={5}>PERINGKAT</td>
            <td className="rp-c" colSpan={2}>
              {peringkatTeks}
            </td>
          </tr>
        </tbody>
      </table>
      <div className="rp-hafalan">
        <div>
          Grade Akhir : {juz !== null || hal !== null ? `${formatNilai(juz ?? 0)} Juz + ${formatNilai(hal ?? 0)} Halaman` : '..........'}
        </div>
        <div>
          Lanjut ke : {lHal !== null ? `Halaman ${formatNilai(lHal)}${lJuz !== null ? ` Juz ${formatNilai(lJuz)}` : ''}` : '..........'}
        </div>
      </div>
      <TandaTangan
        kota={config.kota}
        tanggal={tanggalIndo(data.tanggal as string)}
        kiri="Orang Tua Santri"
        kanan="Pembimbing"
        namaKanan={(data.penandatangan as string) ?? ''}
      />
    </section>
    <LampiranAbsenMapel item={item} config={config} judulKop={config.kop.judulMahad} baris={baris} />
    </>
  )
}

// ---------------- Dokumen 2: Formal PKPPS ----------------
function DokumenFormal({ item, config }: DokumenProps) {
  const { rapor, santri, periode } = item
  const sel = selMap(item.nilai)
  const data = rapor.data as Record<string, unknown>
  const baris = config.baris.formal
  const grup = Array.from(new Set(baris.map((b) => b.grup)))
  const halaman1 = grup.slice(0, 1)
  const halaman2 = grup.slice(1)

  const tabelGrup = (g: string) => (
    <div key={g}>
      <div className="rp-subjudul">{g}</div>
      <table className="rp-tabel">
        <thead>
          <tr>
            <th style={{ width: '8mm' }}>No</th>
            <th style={{ width: '45mm' }}>Muatan Pelajaran</th>
            <th style={{ width: '18mm' }}>Nilai Akhir</th>
            <th>Capaian Kompetensi</th>
          </tr>
        </thead>
        <tbody>
          {baris
            .filter((b) => b.grup === g)
            .map((b) => {
              const s = sel.get(`${b.key}|nilai`)
              const n = nilaiEfektif(s)
              const t = cariPredikat(n, config.predikatFormal)
              return (
                <tr key={b.key}>
                  <td className="rp-c">{b.no}</td>
                  <td>{b.label}</td>
                  <td className="rp-c">{formatNilai(n)}</td>
                  <td className="rp-kecil">
                    {teksDeskripsi(
                      s,
                      'formal',
                      konteksBaris({ nama: item.santri.nama, periode: item.periode, label: b.label, nilai: n, predikat: t?.label }),
                      teksCapaian(t)
                    )}
                  </td>
                </tr>
              )
            })}
        </tbody>
      </table>
    </div>
  )

  const identitas = (
    <Identitas
      kiri={[
        ['Nama', santri.nama],
        ['NISN', santri.nisn ?? ''],
        ['No. Induk', santri.no_induk ?? ''],
      ]}
      kanan={[
        ['Kelas', santri.kelas ?? ''],
        ['Semester', semesterTeks(periode.semester)],
        ['Tahun Ajaran', periode.tahun_ajaran],
      ]}
    />
  )
  const ekskul = (data.ekskul as { nama: string; prestasi: string; keterangan: string }[]) ?? []
  const absen = (k: string) => {
    const n = nilaiEfektif(sel.get(`absen_${k}|nilai`))
    return n === null ? '' : `${formatNilai(n)} hari`
  }

  return (
    <>
      <section className="rp-page">
        <Draf status={rapor.status} />
        <Kop config={config} judul={config.kop.judulFormal} />
        <h1 className="rp-judul">{judulDokumen('formal', rapor.jenis_penilaian)}</h1>
        {identitas}
        {halaman1.map(tabelGrup)}
      </section>
      <section className="rp-page">
        <Draf status={rapor.status} />
        <Kop config={config} judul={config.kop.judulFormal} />
        {identitas}
        {halaman2.map(tabelGrup)}
        <div className="rp-subjudul">EKSTRAKURIKULER</div>
        <table className="rp-tabel">
          <thead>
            <tr>
              <th style={{ width: '8mm' }}>No</th>
              <th>Ekstrakurikuler</th>
              <th style={{ width: '22mm' }}>Prestasi</th>
              <th style={{ width: '50mm' }}>Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {ekskul.length ? (
              ekskul.map((e, i) => (
                <tr key={i}>
                  <td className="rp-c">{i + 1}</td>
                  <td>{e.nama}</td>
                  <td className="rp-c">{e.prestasi}</td>
                  <td className="rp-c">{e.keterangan || KETERANGAN_HURUF[e.prestasi] || ''}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="rp-c">1</td>
                <td />
                <td />
                <td />
              </tr>
            )}
          </tbody>
        </table>
        <div className="rp-subjudul">KETIDAKHADIRAN</div>
        <table className="rp-tabel rp-absen">
          <tbody>
            <tr>
              <td>Sakit</td>
              <td className="rp-c">{absen('sakit')}</td>
            </tr>
            <tr>
              <td>Izin</td>
              <td className="rp-c">{absen('izin')}</td>
            </tr>
            <tr>
              <td>Tanpa Keterangan</td>
              <td className="rp-c">{absen('alpha')}</td>
            </tr>
          </tbody>
        </table>
        <TandaTangan
          kota={config.kota}
          tanggal={tanggalIndo(data.tanggal as string)}
          kiri="Orang Tua Santri"
          kanan="Wali Kelas"
          namaKanan={(data.penandatangan as string) ?? ''}
        />
      </section>
      <LampiranAbsenMapel item={item} config={config} judulKop={config.kop.judulFormal} baris={baris} />
    </>
  )
}

// ---------------- Dokumen 1: Perkembangan ----------------
function DokumenPerkembangan({ item, config }: DokumenProps) {
  const { rapor, santri, periode } = item
  const sel = selMap(item.nilai)
  const data = rapor.data as Record<string, unknown>
  const baris = config.baris.perkembangan
  const grup = Array.from(new Set(baris.map((b) => b.grup)))
  const evaluasi = `Penilaian ${rapor.jenis_penilaian === 'uts' ? 'Tengah' : 'Akhir'} Semester ${periode.semester}`

  return (
    <section className="rp-page">
      <Draf status={rapor.status} />
      <Kop config={config} judul={config.kop.judulMahad} />
      <h1 className="rp-judul">{judulDokumen('perkembangan', rapor.jenis_penilaian)}</h1>
      <Identitas
        kiri={[
          ['Nama', santri.nama],
          ['Kelas', santri.kelas ?? ''],
          ['Jenis Evaluasi', evaluasi],
        ]}
        kanan={[]}
      />
      <table className="rp-tabel rp-perkembangan">
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: '7mm' }}>
              No
            </th>
            <th rowSpan={2} style={{ width: '24mm' }}>
              Aktivitas
            </th>
            <th rowSpan={2}>Uraian</th>
            <th colSpan={4}>Evaluasi</th>
            <th rowSpan={2} style={{ width: '26mm' }}>
              Catatan Khusus
            </th>
          </tr>
          <tr>
            {PILIHAN_PERKEMBANGAN.map((p) => (
              <th key={p.value} style={{ width: '11mm' }} className="rp-kecil">
                {p.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grup.map((g, gi) => {
            const isi = baris.filter((b) => b.grup === g)
            return isi.map((b, i) => {
              const s = sel.get(`${b.key}|nilai`)
              return (
                <tr key={b.key}>
                  {i === 0 && (
                    <>
                      <td className="rp-c" rowSpan={isi.length}>
                        {gi + 1}
                      </td>
                      <td rowSpan={isi.length}>{g}</td>
                    </>
                  )}
                  <td className="rp-kecil">{b.label}</td>
                  {PILIHAN_PERKEMBANGAN.map((p) => (
                    <td key={p.value} className="rp-c">
                      {s?.pilihan === p.value ? '✓' : ''}
                    </td>
                  ))}
                  <td className="rp-kecil">
                    {teksDeskripsi(
                      s,
                      'perkembangan',
                      konteksBaris({
                        nama: item.santri.nama,
                        periode: item.periode,
                        label: b.label,
                        predikat: PILIHAN_PERKEMBANGAN.find((p) => p.value === s?.pilihan)?.label,
                      })
                    )}
                  </td>
                </tr>
              )
            })
          })}
        </tbody>
      </table>
      <TandaTangan
        kota={config.kota}
        tanggal={tanggalIndo(data.tanggal as string)}
        kiri="Wali Santri"
        kanan="Pembimbing"
        namaKanan={(data.penandatangan as string) ?? ''}
      />
    </section>
  )
}

export default function DokumenRapor(props: DokumenProps) {
  const j = props.item.rapor.jenis_dokumen
  if (j === 'mahad') return <DokumenMahad {...props} />
  if (j === 'formal') return <DokumenFormal {...props} />
  return <DokumenPerkembangan {...props} />
}

// Gaya dokumen. Satuan mm supaya ukuran di layar = ukuran kertas A4.
export const GAYA_RAPOR = `
.rp-root{font-family:'Times New Roman',Times,serif;color:#000}
.rp-root .rp-page{position:relative;background:#fff;width:210mm;min-height:297mm;margin:0 auto 8mm;padding:10mm 13mm;box-sizing:border-box;font-size:10.5pt;line-height:1.25;box-shadow:0 1px 4px rgba(0,0,0,.15)}
.rp-root .rp-ar{font-family:var(--font-arab),'Amiri','Traditional Arabic',serif;direction:rtl;unicode-bidi:isolate;font-size:1.15em;line-height:1.5}
.rp-root .rp-kop{display:flex;align-items:center;gap:4mm;border-bottom:3px double #000;padding-bottom:2mm;margin-bottom:3mm}
.rp-root .rp-logo{width:20mm;height:20mm;object-fit:contain;flex:none}
.rp-root .rp-kop-teks{flex:1;text-align:center}
.rp-root .rp-kop-arab{font-size:15pt;font-weight:700}
.rp-root .rp-kop-judul{font-weight:700;font-size:11pt}
.rp-root .rp-kop-kecil{font-size:8.5pt}
.rp-root .rp-pre{white-space:pre-wrap}
.rp-root .rp-judul{text-align:center;font-size:12pt;font-weight:700;margin:1.5mm 0 2mm;text-decoration:underline}
.rp-root .rp-identitas{width:100%;border-collapse:collapse;margin-bottom:2mm;font-size:10pt}
.rp-root .rp-identitas td{padding:.4mm 1mm;vertical-align:top}
.rp-root .rp-id-label{width:24mm;white-space:nowrap}
.rp-root .rp-id-titik{width:3mm}
.rp-root .rp-tabel{width:100%;border-collapse:collapse;margin-bottom:3mm;font-size:10pt}
.rp-root .rp-tabel th,.rp-root .rp-tabel td{border:1px solid #000;padding:.6mm 1.3mm;vertical-align:middle}
.rp-root .rp-tabel .rp-ar{line-height:1.2}
.rp-root .rp-ar-kecil{font-size:.95em}
.rp-root .rp-tabel th{background:#eee;font-weight:700;text-align:center}
.rp-root .rp-tabel tr{break-inside:avoid;page-break-inside:avoid}
.rp-root .rp-c{text-align:center}
.rp-root .rp-kecil{font-size:9pt}
.rp-root .rp-grup td{font-weight:700;background:#f4f4f4}
.rp-root .rp-ringkas td{font-weight:700}
.rp-root .rp-lanjutan td:nth-child(1),.rp-root .rp-lanjutan td:nth-child(2){border-top:none}
.rp-root .rp-perkembangan{font-size:9pt}
.rp-root .rp-perkembangan td{padding:.35mm 1.2mm;line-height:1.15}
.rp-root .rp-perkembangan .rp-kecil{font-size:8.5pt}
.rp-root .rp-subjudul{font-weight:700;margin:2mm 0 1mm}
.rp-root .rp-absen{width:60%}
.rp-root .rp-hafalan{margin:1mm 0 3mm;font-weight:700}
.rp-root .rp-ttd{display:flex;justify-content:space-between;margin-top:4mm;break-inside:avoid;page-break-inside:avoid}
.rp-root .rp-ttd-kol{width:45%;text-align:center}
.rp-root .rp-ttd-ruang{height:15mm}
.rp-root .rp-ttd-nama{font-weight:700;text-decoration:underline}
.rp-root .rp-draf{position:absolute;top:4mm;right:14mm;font:600 8pt Arial,sans-serif;color:#a44339;border:1px solid #a44339;padding:.5mm 2mm;border-radius:2mm}
@media print{
  @page{size:A4;margin:0}
  html,body{background:#fff !important;margin:0}
  .rp-root .rp-page{margin:0;box-shadow:none;width:210mm;min-height:297mm;break-after:page;page-break-after:always}
  .rp-root .rp-page:last-child{break-after:auto;page-break-after:auto}
  .rp-root .rp-tabel th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`
