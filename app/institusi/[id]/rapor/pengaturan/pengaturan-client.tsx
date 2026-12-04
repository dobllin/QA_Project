'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/pengaturan/pengaturan-client.tsx
// ============================================================

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Periode } from '@/lib/rapor/server'
import {
  CONFIG_DEFAULT,
  type BarisRapor,
  type JenisDokumen,
  type RaporConfig,
  type SumberMapping,
  type TingkatPredikat,
} from '@/lib/rapor/template'
import { saranMapping, type KategoriInfo } from '@/lib/rapor/hitung'
import { hapusPeriode, simpanPengaturan, simpanPeriode } from '../actions'
import { fontArab } from '../font-arab'
import PageHeader from '@/app/components/shell/page-header'

type Props = {
  institusiId: number
  config: RaporConfig
  periode: Periode[]
  kategori: KategoriInfo[]
}

const TAB = [
  ['periode', 'Periode'],
  ['kop', 'Kop & logo'],
  ['predikat', 'Skala predikat'],
  ['baris', 'Baris & kitab'],
  ['mapping', 'Mapping kajian'],
] as const
type Tab = (typeof TAB)[number][0]

const inputCls =
  'w-full px-2.5 py-1.5 bg-white border border-line rounded-md text-sm focus:outline-none focus:border-forest-700'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-sm font-medium text-forest-800 border border-line rounded-lg hover:bg-cream-200/60 disabled:opacity-60 transition'
const kartu = 'bg-cream-50 border border-line rounded-xl p-5'
const labelKecil = 'block text-xs text-ink-500 mb-1'

const DOK: { value: JenisDokumen; label: string }[] = [
  { value: 'mahad', label: "Ma'had" },
  { value: 'formal', label: 'PKPPS (Formal)' },
  { value: 'perkembangan', label: 'Perkembangan' },
]

async function kecilkanLogo(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const maks = 320
  const skala = Math.min(1, maks / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * skala)
  c.height = Math.round(bmp.height * skala)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

export default function PengaturanClient({ institusiId, config: awal, periode, kategori }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('periode')
  const [cfg, setCfg] = useState<RaporConfig>(awal)
  const [ubah, setUbah] = useState(false)
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)

  const set = (patch: Partial<RaporConfig>) => {
    setCfg((c) => ({ ...c, ...patch }))
    setUbah(true)
  }

  const simpan = () =>
    start(async () => {
      setPesan(null)
      const r = await simpanPengaturan(institusiId, cfg)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setUbah(false)
      setPesan({ ok: true, teks: 'Pengaturan tersimpan.' })
      router.refresh()
    })

  return (
    <div className={fontArab.variable}>
      <PageHeader
        back={{ href: `/institusi/${institusiId}/rapor`, label: 'Kembali ke rapor' }}
        eyebrow="Rapor"
        title="Pengaturan rapor"
        subtitle="Periode semester, kop & logo, skala predikat, baris & kitab, dan mapping kajian ke baris rapor."
      />

      <div className="flex flex-wrap gap-2 mb-6">
        {TAB.map(([v, l]) => (
          <button
            key={v}
            onClick={() => setTab(v)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              tab === v ? 'bg-forest-700 text-cream-50' : 'bg-cream-50 border border-line text-ink-700 hover:border-forest-700'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {pesan && (
        <div
          role="status"
          className={`mb-4 rounded-lg px-4 py-3 text-sm ${pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'}`}
        >
          {pesan.teks}
        </div>
      )}

      {tab === 'periode' ? (
        <TabPeriode institusiId={institusiId} periode={periode} setPesan={setPesan} />
      ) : (
        <>
          {tab === 'kop' && <TabKop cfg={cfg} set={set} />}
          {tab === 'predikat' && <TabPredikat cfg={cfg} set={set} />}
          {tab === 'baris' && <TabBaris cfg={cfg} set={set} />}
          {tab === 'mapping' && <TabMapping cfg={cfg} set={set} kategori={kategori} />}
          <div className="sticky bottom-0 mt-6 py-3 bg-cream-100/95 border-t border-line flex items-center justify-end gap-3">
            {ubah && <span className="text-sm text-copper-600">Ada perubahan yang belum disimpan.</span>}
            <button className={btnUtama} disabled={pending || !ubah} onClick={simpan}>
              {pending ? 'Menyimpan…' : 'Simpan pengaturan'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ---------------- Periode ----------------
function TabPeriode({
  institusiId,
  periode,
  setPesan,
}: {
  institusiId: number
  periode: Periode[]
  setPesan: (p: { ok: boolean; teks: string } | null) => void
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const kosong = { id: undefined as number | undefined, tahun_ajaran: '', semester: 1, tanggal_mulai: '', tanggal_selesai: '', tanggal_uts: '' }
  const [form, setForm] = useState(kosong)

  const kirim = () =>
    start(async () => {
      setPesan(null)
      const r = await simpanPeriode(institusiId, { ...form, tanggal_uts: form.tanggal_uts || null })
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({ ok: true, teks: 'Periode tersimpan.' })
      setForm(kosong)
      router.refresh()
    })
  const hapus = (id: number) =>
    start(async () => {
      const r = await hapusPeriode(institusiId, id)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({ ok: true, teks: 'Periode dihapus.' })
      router.refresh()
    })

  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-6">
      <div className={kartu}>
        <div className="text-sm font-medium text-forest-800 mb-3">Daftar periode</div>
        {!periode.length && <p className="text-sm text-ink-500">Belum ada periode.</p>}
        <ul className="divide-y divide-line/60">
          {periode.map((p) => (
            <li key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <div className="text-ink-900 font-medium">
                  {p.tahun_ajaran} · Semester {p.semester}
                </div>
                <div className="text-xs text-ink-500">
                  {p.tanggal_mulai} s/d {p.tanggal_selesai}
                  {p.tanggal_uts ? ` · nilai UTS s/d ${p.tanggal_uts}` : ''}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  className={btnGaris}
                  onClick={() =>
                    setForm({
                      id: p.id,
                      tahun_ajaran: p.tahun_ajaran,
                      semester: p.semester,
                      tanggal_mulai: p.tanggal_mulai,
                      tanggal_selesai: p.tanggal_selesai,
                      tanggal_uts: p.tanggal_uts ?? '',
                    })
                  }
                >
                  Ubah
                </button>
                <button className={`${btnGaris} text-error-500`} disabled={pending} onClick={() => hapus(p.id)}>
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className={kartu}>
        <div className="text-sm font-medium text-forest-800 mb-3">{form.id ? 'Ubah periode' : 'Tambah periode'}</div>
        <div className="space-y-3">
          <label className={labelKecil}>
            Tahun ajaran
            <input className={inputCls} placeholder="2025/2026" value={form.tahun_ajaran} onChange={(e) => setForm({ ...form, tahun_ajaran: e.target.value })} />
          </label>
          <label className={labelKecil}>
            Semester
            <select className={inputCls} value={form.semester} onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}>
              <option value={1}>1 (Ganjil)</option>
              <option value={2}>2 (Genap)</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className={labelKecil}>
              Mulai
              <input type="date" className={inputCls} value={form.tanggal_mulai} onChange={(e) => setForm({ ...form, tanggal_mulai: e.target.value })} />
            </label>
            <label className={labelKecil}>
              Selesai
              <input type="date" className={inputCls} value={form.tanggal_selesai} onChange={(e) => setForm({ ...form, tanggal_selesai: e.target.value })} />
            </label>
          </div>
          <label className={labelKecil}>
            Batas nilai UTS (opsional)
            <input type="date" className={inputCls} value={form.tanggal_uts} onChange={(e) => setForm({ ...form, tanggal_uts: e.target.value })} />
            <span className="block mt-1 text-[11px] text-ink-400">
              Rapor UTS menarik nilai dari tanggal mulai sampai tanggal ini. Kosong = sampai akhir semester.
            </span>
          </label>
          <div className="flex gap-2">
            <button className={btnUtama} disabled={pending} onClick={kirim}>
              {form.id ? 'Simpan perubahan' : 'Tambah periode'}
            </button>
            {form.id && (
              <button className={btnGaris} onClick={() => setForm(kosong)}>
                Batal
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------- Kop ----------------
function TabKop({ cfg, set }: { cfg: RaporConfig; set: (p: Partial<RaporConfig>) => void }) {
  const kop = cfg.kop
  const setKop = (p: Partial<RaporConfig['kop']>) => set({ kop: { ...kop, ...p } })
  const [errLogo, setErrLogo] = useState('')
  const baris = (v: string[]) => v.join('\n')
  const pecah = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean)

  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-6">
      <div className={`${kartu} space-y-3`}>
        <label className={labelKecil}>
          Nama lembaga (Arab)
          <input dir="rtl" lang="ar" className={`${inputCls} ${fontArab.className} text-lg`} value={kop.arab} onChange={(e) => setKop({ arab: e.target.value })} />
        </label>
        <label className={labelKecil}>
          Judul lembaga — rapor PKPPS (satu baris per baris)
          <textarea rows={2} className={inputCls} value={baris(kop.judulFormal)} onChange={(e) => setKop({ judulFormal: pecah(e.target.value) })} />
        </label>
        <label className={labelKecil}>
          Judul lembaga — rapor Ma&apos;had & Perkembangan
          <textarea rows={2} className={inputCls} value={baris(kop.judulMahad)} onChange={(e) => setKop({ judulMahad: pecah(e.target.value) })} />
        </label>
        <label className={labelKecil}>
          NSPP / NPSN
          <input className={inputCls} value={kop.identitas} onChange={(e) => setKop({ identitas: e.target.value })} />
        </label>
        <label className={labelKecil}>
          Alamat
          <input className={inputCls} value={kop.alamat} onChange={(e) => setKop({ alamat: e.target.value })} />
        </label>
        <label className={labelKecil}>
          Telepon & email
          <input className={inputCls} value={kop.kontak} onChange={(e) => setKop({ kontak: e.target.value })} />
        </label>
        <label className={labelKecil}>
          Kota (untuk tanda tangan)
          <input className={inputCls} value={cfg.kota} onChange={(e) => set({ kota: e.target.value })} />
        </label>
      </div>
      <div className={kartu}>
        <div className="text-sm font-medium text-forest-800 mb-3">Logo</div>
        <div className="w-32 h-32 bg-white border border-line rounded-lg flex items-center justify-center mb-3">
          {kop.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={kop.logo} alt="Logo kop rapor" className="max-w-full max-h-full object-contain" />
          ) : (
            <span className="text-xs text-ink-400">Tanpa logo</span>
          )}
        </div>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="text-xs mb-2"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            setErrLogo('')
            try {
              setKop({ logo: await kecilkanLogo(f) })
            } catch {
              setErrLogo('Gambar tidak bisa dibaca.')
            }
          }}
        />
        {errLogo && <p className="text-xs text-error-500">{errLogo}</p>}
        <div className="flex gap-2 mt-2">
          <button className={btnGaris} onClick={() => setKop({ logo: CONFIG_DEFAULT.kop.logo })}>
            Logo bawaan
          </button>
          <button className={btnGaris} onClick={() => setKop({ logo: '' })}>
            Hapus
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------------- Predikat ----------------
function EditorSkala({
  judul,
  skala,
  onChange,
  pakaiCapaian,
}: {
  judul: string
  skala: TingkatPredikat[]
  onChange: (s: TingkatPredikat[]) => void
  pakaiCapaian?: boolean
}) {
  const ubah = (i: number, p: Partial<TingkatPredikat>) => onChange(skala.map((t, j) => (j === i ? { ...t, ...p } : t)))
  return (
    <div className={kartu}>
      <div className="text-sm font-medium text-forest-800 mb-1">{judul}</div>
      <p className="text-xs text-ink-500 mb-3">Nilai ≥ minimal mendapat tingkat itu. Tingkat dicek dari minimal tertinggi.</p>
      <div className="space-y-3">
        {skala.map((t, i) => (
          <div key={i} className="border-b border-line/60 pb-3 last:border-0">
            <div className="grid grid-cols-[80px_70px_1fr_auto] gap-2">
              <label className={labelKecil}>
                Minimal
                <input type="number" className={inputCls} value={t.min} onChange={(e) => ubah(i, { min: Number(e.target.value) })} />
              </label>
              <label className={labelKecil}>
                Huruf
                <input className={inputCls} value={t.huruf} onChange={(e) => ubah(i, { huruf: e.target.value })} />
              </label>
              <label className={labelKecil}>
                Predikat / keterangan
                <input className={inputCls} value={t.label} onChange={(e) => ubah(i, { label: e.target.value })} />
              </label>
              <button className="text-xs text-error-500 self-end pb-2" onClick={() => onChange(skala.filter((_, j) => j !== i))} aria-label="Hapus tingkat">
                ✕
              </button>
            </div>
            {pakaiCapaian && (
              <label className={`${labelKecil} mt-2`}>
                Template capaian kompetensi ({'{predikat}'} = predikat)
                <textarea rows={2} className={inputCls} value={t.capaian ?? ''} onChange={(e) => ubah(i, { capaian: e.target.value })} />
              </label>
            )}
          </div>
        ))}
      </div>
      <button
        className="mt-3 text-sm text-forest-700 hover:underline"
        onClick={() => onChange([...skala, { min: 0, huruf: '', label: '', capaian: pakaiCapaian ? '{predikat}' : undefined }])}
      >
        + Tambah tingkat
      </button>
    </div>
  )
}

function TabPredikat({ cfg, set }: { cfg: RaporConfig; set: (p: Partial<RaporConfig>) => void }) {
  return (
    <div>
      <p className="text-sm text-ink-500 mb-4 max-w-2xl">
        Skala awal ini tebakan dari contoh dokumen dan belum final. Sesuaikan dengan aturan lembaga.
      </p>
      <div className="grid lg:grid-cols-2 gap-6">
        <EditorSkala judul="Rapor Ma'had" skala={cfg.predikatMahad} onChange={(s) => set({ predikatMahad: s })} />
        <EditorSkala judul="Rapor PKPPS (Formal)" skala={cfg.predikatFormal} onChange={(s) => set({ predikatFormal: s })} pakaiCapaian />
      </div>
    </div>
  )
}

// ---------------- Baris ----------------
function TabBaris({ cfg, set }: { cfg: RaporConfig; set: (p: Partial<RaporConfig>) => void }) {
  const [dok, setDok] = useState<JenisDokumen>('mahad')
  const baris = cfg.baris[dok]
  const setBaris = (b: BarisRapor[]) => set({ baris: { ...cfg.baris, [dok]: b } })
  const ubah = (i: number, p: Partial<BarisRapor>) => setBaris(baris.map((b, j) => (j === i ? { ...b, ...p } : b)))
  const geser = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= baris.length) return
    const b = [...baris]
    ;[b[i], b[j]] = [b[j], b[i]]
    setBaris(b)
  }
  const arab = dok === 'mahad'

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {DOK.map((d) => (
          <button key={d.value} onClick={() => setDok(d.value)} className={dok === d.value ? btnUtama : btnGaris}>
            {d.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-500 mb-3 max-w-2xl">
        Baris dengan No & label kosong tampil sebagai lanjutan baris di atasnya (mis. sub-baris Hadits). Menghapus baris
        menyembunyikan nilainya dari rapor, tapi datanya tetap tersimpan.
      </p>
      <div className={`${kartu} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-500">
              <th className="px-1 py-1">Grup</th>
              <th className="px-1 py-1 w-14">No</th>
              <th className="px-1 py-1">Label</th>
              {arab && <th className="px-1 py-1">Label Arab</th>}
              {arab && <th className="px-1 py-1">Kitab (Arab)</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={b.key}>
                <td className="px-1 py-1">
                  <input className={inputCls} value={b.grup} onChange={(e) => ubah(i, { grup: e.target.value })} />
                </td>
                <td className="px-1 py-1">
                  <input className={inputCls} value={b.no} onChange={(e) => ubah(i, { no: e.target.value })} />
                </td>
                <td className="px-1 py-1 min-w-[200px]">
                  <input className={inputCls} value={b.label} onChange={(e) => ubah(i, { label: e.target.value })} />
                </td>
                {arab && (
                  <td className="px-1 py-1">
                    <input dir="rtl" lang="ar" className={`${inputCls} ${fontArab.className} text-base`} value={b.labelArab ?? ''} onChange={(e) => ubah(i, { labelArab: e.target.value })} />
                  </td>
                )}
                {arab && (
                  <td className="px-1 py-1">
                    <input dir="rtl" lang="ar" className={`${inputCls} ${fontArab.className} text-base`} value={b.kitab ?? ''} onChange={(e) => ubah(i, { kitab: e.target.value })} />
                  </td>
                )}
                <td className="px-1 py-1 whitespace-nowrap text-xs">
                  <button className="px-1 text-ink-500" onClick={() => geser(i, -1)} aria-label="Naik">
                    ↑
                  </button>
                  <button className="px-1 text-ink-500" onClick={() => geser(i, 1)} aria-label="Turun">
                    ↓
                  </button>
                  <button className="px-1 text-error-500" onClick={() => setBaris(baris.filter((_, j) => j !== i))} aria-label="Hapus baris">
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          className="mt-3 text-sm text-forest-700 hover:underline"
          onClick={() =>
            setBaris([
              ...baris,
              { key: `custom_${Date.now().toString(36)}`, grup: baris.at(-1)?.grup ?? '', no: '', label: '' },
            ])
          }
        >
          + Tambah baris
        </button>
      </div>
    </div>
  )
}

// ---------------- Mapping ----------------
function TabMapping({
  cfg,
  set,
  kategori,
}: {
  cfg: RaporConfig
  set: (p: Partial<RaporConfig>) => void
  kategori: KategoriInfo[]
}) {
  const [dok, setDok] = useState<'mahad' | 'formal'>('mahad')
  const [pilih, setPilih] = useState<Record<string, string>>({})
  const baris = cfg.baris[dok]
  const map = cfg.mapping[dok] ?? {}
  const denganAngka = kategori.filter((k) => k.fields.some((f) => f.type === 'number'))
  const namaKat = (id: number) => kategori.find((k) => k.id === id)?.nama ?? `#${id}`
  const namaField = (id: number, key: string) =>
    kategori.find((k) => k.id === id)?.fields.find((f) => f.key === key)?.label ?? key

  const setMap = (m: Record<string, SumberMapping[]>) => set({ mapping: { ...cfg.mapping, [dok]: m } })
  const tambah = (barisKey: string) => {
    const v = pilih[barisKey]
    if (!v) return
    const [kid, fkey] = v.split('|')
    const s: SumberMapping = { kategoriId: Number(kid), fieldKey: fkey }
    const ada = map[barisKey] ?? []
    if (ada.some((x) => x.kategoriId === s.kategoriId && x.fieldKey === s.fieldKey)) return
    setMap({ ...map, [barisKey]: [...ada, s] })
  }
  const hapus = (barisKey: string, i: number) => {
    const sisa = (map[barisKey] ?? []).filter((_, j) => j !== i)
    const n = { ...map }
    if (sisa.length) n[barisKey] = sisa
    else delete n[barisKey]
    setMap(n)
  }
  const isiSaran = () => {
    const saran = saranMapping(baris, kategori)
    const n = { ...map }
    for (const [key, s] of Object.entries(saran)) if (!n[key]?.length) n[key] = s
    setMap(n)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(['mahad', 'formal'] as const).map((d) => (
          <button key={d} onClick={() => setDok(d)} className={dok === d ? btnUtama : btnGaris}>
            {d === 'mahad' ? "Ma'had" : 'PKPPS (Formal)'}
          </button>
        ))}
        <button className={btnGaris} onClick={isiSaran} disabled={!denganAngka.length}>
          Isi saran otomatis (cocokkan nama)
        </button>
      </div>
      <p className="text-sm text-ink-500 mb-4 max-w-3xl">
        Tiap baris rapor mengambil rata-rata field <b>angka</b> dari kategori kajian yang dipilih, dalam rentang tanggal
        periode. Baris tanpa mapping tetap kosong dan diisi manual. Saran otomatis hanya mengisi baris yang belum
        di-mapping.
      </p>
      {!denganAngka.length && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm bg-copper-500/10 text-copper-600">
          Belum ada kategori yang punya field bertipe Angka. Tambahkan field angka (mis. &ldquo;Nilai&rdquo;) di menu
          Kategori agar nilai kajian bisa ditarik ke rapor.
        </div>
      )}
      <div className={`${kartu} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-500 border-b border-line">
              <th className="px-2 py-2">Baris rapor</th>
              <th className="px-2 py-2">Sumber nilai</th>
              <th className="px-2 py-2 min-w-[260px]">Tambah sumber</th>
            </tr>
          </thead>
          <tbody>
            {baris.map((b) => (
              <tr key={b.key} className="border-b border-line/60 last:border-0 align-top">
                <td className="px-2 py-2">
                  <div className="text-ink-900">
                    {b.no ? `${b.no}. ` : ''}
                    {b.label || '↳'}
                  </div>
                  {b.kitab && (
                    <div dir="rtl" lang="ar" className={`${fontArab.className} text-base text-ink-500 text-left`}>
                      {b.kitab}
                    </div>
                  )}
                </td>
                <td className="px-2 py-2">
                  {(map[b.key] ?? []).length ? (
                    <div className="flex flex-wrap gap-1">
                      {(map[b.key] ?? []).map((s, i) => (
                        <span key={i} className="inline-flex items-center gap-1 bg-forest-700/10 text-forest-800 rounded-md px-2 py-0.5 text-xs">
                          {namaKat(s.kategoriId)} · {namaField(s.kategoriId, s.fieldKey)}
                          <button onClick={() => hapus(b.key, i)} aria-label="Hapus sumber" className="text-error-500">
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-ink-400">Manual (kosong)</span>
                  )}
                </td>
                <td className="px-2 py-2">
                  <div className="flex gap-1">
                    <select
                      className={inputCls}
                      value={pilih[b.key] ?? ''}
                      onChange={(e) => setPilih({ ...pilih, [b.key]: e.target.value })}
                    >
                      <option value="">Pilih kategori · field angka</option>
                      {denganAngka.map((k) =>
                        k.fields
                          .filter((f) => f.type === 'number')
                          .map((f) => (
                            <option key={`${k.id}|${f.key}`} value={`${k.id}|${f.key}`}>
                              {k.nama} · {f.label}
                            </option>
                          ))
                      )}
                    </select>
                    <button className={btnGaris} onClick={() => tambah(b.key)} disabled={!pilih[b.key]}>
                      +
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dok === 'mahad' && (
        <div className={`${kartu} mt-6`}>
          <div className="text-sm font-medium text-forest-800 mb-1">Kategori untuk grade hafalan</div>
          <p className="text-xs text-ink-500 mb-3">
            Grade akhir dihitung dari setoran &ldquo;hafalan baru&rdquo; yang punya halaman. Tidak ada yang dicentang =
            semua kategori.
          </p>
          <div className="flex flex-wrap gap-3">
            {kategori.map((k) => (
              <label key={k.id} className="flex items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  className="accent-forest-700"
                  checked={cfg.kategoriHafalan.includes(k.id)}
                  onChange={(e) =>
                    set({
                      kategoriHafalan: e.target.checked
                        ? [...cfg.kategoriHafalan, k.id]
                        : cfg.kategoriHafalan.filter((x) => x !== k.id),
                    })
                  }
                />
                {k.nama}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
