'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/deskripsi/deskripsi-client.tsx
//
// Desktop/tablet: tabel Nama | Nilai | Template (chip) | Deskripsi.
// HP: kartu per santri; ketuk kartu → bottom sheet. Mode pilih lewat
// tombol "Pilih" atau tekan-lama kartu; bar aksi massal menempel di
// atas bottom nav.
// ============================================================

import { useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckSquare, RotateCcw, Sparkles, X } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import LembarBawah from '@/app/components/shell/lembar-bawah'
import { useIstilah } from '@/app/components/istilah-context'
import { JENIS_DOKUMEN, JENIS_PENILAIAN, type JenisDokumen, type JenisPenilaian } from '@/lib/rapor/template'
import {
  isiPlaceholder,
  kategoriRendah,
  kategoriSaran,
  ringkasKategori,
  type BatasSaran,
  type KonteksDeskripsi,
} from '@/lib/rapor/deskripsi'
import { formatNilai } from '@/lib/rapor/hitung'
import { tarikNilaiBanyak } from '../actions'
import { simpanTeksDeskripsi, terapkanTemplate } from './actions'

export const SEMUA_BARIS = '__semua'

export type TemplatePilihan = { id: number; nama: string; kategori: string; teks: string; bersama: boolean }
export type BarisSantri = {
  nilai: number | null
  templateId: number | null
  /** Teks manual guru ('' = tidak ada). */
  manual: string
  /** Teks otomatis lama dari predikat (formal/mahad). */
  otomatis: string
  ctx: KonteksDeskripsi
}
export type SantriDeskripsi = {
  id: string
  nama: string
  kelas: string
  raporId: string | null
  status: string | null
  baris: Record<string, BarisSantri>
}

type Props = {
  institusiId: number
  periodeList: { id: number; label: string }[]
  periodeId: number | null
  jenis: JenisDokumen
  penilaian: JenisPenilaian
  kelasList: string[]
  kelas: string | null
  barisList: { key: string; label: string; grup: string }[]
  mode: 'satu' | 'semua'
  barisKey: string | null
  barisKeys: string[]
  santri: SantriDeskripsi[]
  templates: TemplatePilihan[]
  batasSaran: BatasSaran[]
}

const selectCls =
  'w-full min-h-[44px] px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-sm font-medium text-forest-800 border border-line rounded-lg bg-cream-50 hover:bg-cream-200/60 disabled:opacity-60 transition'
const KOLOM: Record<JenisDokumen, string> = {
  formal: 'Capaian kompetensi',
  mahad: 'Keterangan',
  perkembangan: 'Catatan khusus',
}

/** Ringkasan satu santri untuk tampilan (mode satu baris atau semua baris). */
type Ringkas = {
  nilai: number | null
  kategori: string | null
  label: string | null
  templateId: number | null | 'campuran'
  teks: string
  teksTemplate: string
  manual: string
  override: boolean
  jumlahManual: number
  saranKategori: string | null
  saranTemplate: TemplatePilihan | null
  kandidat: boolean
}

function TemplateSelect({
  templates,
  value,
  onChange,
  kosong,
  label,
  className = selectCls,
  disabled,
}: {
  templates: TemplatePilihan[]
  value: string
  onChange: (v: string) => void
  kosong: string
  label: string
  className?: string
  disabled?: boolean
}) {
  const grup = Array.from(new Set(templates.map((t) => t.kategori)))
  return (
    <select aria-label={label} className={className} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{kosong}</option>
      {grup.map((g) => (
        <optgroup key={g} label={g}>
          {templates
            .filter((t) => t.kategori === g)
            .map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.nama}
                {t.bersama ? '' : ' (saya)'}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  )
}

function Chip({ teks, nada = 'hijau' }: { teks: string; nada?: 'hijau' | 'tembaga' | 'abu' }) {
  const warna =
    nada === 'hijau'
      ? 'bg-forest-700/10 text-forest-800'
      : nada === 'tembaga'
        ? 'bg-copper-500/15 text-copper-600'
        : 'bg-cream-200 text-ink-500'
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${warna}`}>{teks}</span>
}

export default function DeskripsiClient(p: Props) {
  const istilah = useIstilah()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [cari, setCari] = useState('')
  const [tplSemua, setTplSemua] = useState('')
  const [timpa, setTimpa] = useState(false)
  const [dipilih, setDipilih] = useState<Set<string>>(new Set())
  const [modePilih, setModePilih] = useState(false)
  const [tplDipilih, setTplDipilih] = useState('')
  const [lembar, setLembar] = useState<string | null>(null)
  const [draf, setDraf] = useState<Record<string, string>>({})
  const tekanLama = useRef<ReturnType<typeof setTimeout> | null>(null)
  const habisTekanLama = useRef(false)

  const tplMap = useMemo(() => new Map(p.templates.map((t) => [t.id, t])), [p.templates])
  const satuMode = p.mode === 'satu' && p.barisKey !== null

  const ringkas = (s: SantriDeskripsi): Ringkas => {
    if (satuMode) {
      const b = s.baris[p.barisKey!]
      const tpl = b?.templateId ? tplMap.get(b.templateId) ?? null : null
      const teksTemplate = tpl && b ? isiPlaceholder(tpl.teks, b.ctx) : ''
      const manual = b?.manual ?? ''
      const saranKategori = kategoriSaran(b?.nilai ?? null, p.batasSaran)
      const saranTemplate = saranKategori ? p.templates.find((t) => t.kategori === saranKategori) ?? null : null
      return {
        nilai: b?.nilai ?? null,
        kategori: tpl?.kategori ?? null,
        label: tpl?.nama ?? null,
        templateId: tpl?.id ?? null,
        teks: manual || teksTemplate || b?.otomatis || '',
        teksTemplate,
        manual,
        override: !!manual && !!tpl,
        jumlahManual: manual ? 1 : 0,
        saranKategori,
        saranTemplate,
        kandidat: !!saranTemplate && saranTemplate.id !== tpl?.id && kategoriRendah(saranKategori, p.batasSaran),
      }
    }
    // Mode cepat: semua baris
    const list = p.barisKeys.map((k) => s.baris[k]).filter(Boolean)
    const ids = new Set(list.map((b) => b.templateId))
    const nilaiAda = list.map((b) => b.nilai).filter((n): n is number => n !== null)
    const rata = nilaiAda.length ? nilaiAda.reduce((a, b) => a + b, 0) / nilaiAda.length : null
    const satuId = ids.size === 1 ? [...ids][0] : undefined
    const tpl = satuId ? tplMap.get(satuId) ?? null : null
    const campuran = ids.size > 1
    const saranKategori = kategoriSaran(rata, p.batasSaran)
    const saranTemplate = saranKategori ? p.templates.find((t) => t.kategori === saranKategori) ?? null : null
    const jumlahManual = list.filter((b) => b.manual).length
    return {
      nilai: rata,
      kategori: campuran ? 'Campuran' : tpl?.kategori ?? null,
      label: campuran ? 'Campuran' : tpl?.nama ?? null,
      templateId: campuran ? 'campuran' : tpl?.id ?? null,
      teks: '',
      teksTemplate: '',
      manual: '',
      override: jumlahManual > 0 && (campuran || !!tpl),
      jumlahManual,
      saranKategori,
      saranTemplate,
      kandidat: !!saranTemplate && saranTemplate.id !== tpl?.id && kategoriRendah(saranKategori, p.batasSaran),
    }
  }

  const data = p.santri.map((s) => ({ s, r: ringkas(s) }))
  const daftar = data.filter(({ s }) => s.nama.toLowerCase().includes(cari.trim().toLowerCase()))
  const bisaUbah = (s: SantriDeskripsi) => s.status !== 'final'

  // ---------- navigasi filter ----------
  const ganti = (key: string, value: string) => {
    const cur: Record<string, string> = {
      periode: p.periodeId ? String(p.periodeId) : '',
      jenis: p.jenis,
      penilaian: p.penilaian,
      kelas: p.kelas ?? '',
      baris: p.mode === 'semua' ? SEMUA_BARIS : p.barisKey ?? '',
      [key]: value,
    }
    if (key === 'jenis') cur.baris = ''
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(cur)) if (v) q.set(k, v)
    setDipilih(new Set())
    router.push(`/institusi/${p.institusiId}/rapor/deskripsi?${q.toString()}`)
  }

  // ---------- aksi ----------
  const terapkan = (pasangan: { santriId: string; templateId: number | null }[], timpaManual: boolean, sukses?: string) =>
    start(async () => {
      setPesan(null)
      if (!p.periodeId) return setPesan({ ok: false, teks: 'Belum ada periode rapor. Minta admin membuat periode.' })
      const r = await terapkanTemplate(p.institusiId, {
        periodeId: p.periodeId,
        jenis: p.jenis,
        penilaian: p.penilaian,
        barisKeys: p.barisKeys,
        pasangan,
        timpa: timpaManual,
      })
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      const bagian = [sukses ?? `Template diterapkan ke ${r.santri} ${istilah.murid}.`]
      if (r.dilewatiManual) {
        bagian.push(`${r.dilewatiManual} sel dilewati karena sudah diedit manual.`)
      }
      if (r.dilewatiFinal) bagian.push(`${r.dilewatiFinal} rapor final dilewati.`)
      if (r.raporBaru) bagian.push(`${r.raporBaru} rapor draf baru dibuat.`)
      setPesan({ ok: true, teks: bagian.join(' ') })
      router.refresh()
    })

  const terapkanSemua = () => {
    const id = Number(tplSemua)
    if (!id) return
    const sasaran = p.santri.filter(bisaUbah)
    terapkan(
      sasaran.map((s) => ({ santriId: s.id, templateId: id })),
      timpa
    )
  }

  const terapkanDipilih = () => {
    const id = tplDipilih === 'none' ? null : Number(tplDipilih)
    if (tplDipilih === '') return
    terapkan(
      [...dipilih].map((santriId) => ({ santriId, templateId: id })),
      timpa
    )
    setDipilih(new Set())
  }

  const terapkanSaranDipilih = () => {
    const pasangan = data
      .filter(({ s, r }) => dipilih.has(s.id) && r.saranTemplate)
      .map(({ s, r }) => ({ santriId: s.id, templateId: r.saranTemplate!.id }))
    if (!pasangan.length) return setPesan({ ok: false, teks: 'Tidak ada saran untuk yang dipilih (nilai belum ada).' })
    terapkan(pasangan, timpa, `Saran diterapkan ke ${pasangan.length} ${istilah.murid}.`)
    setDipilih(new Set())
  }

  const gantiSatu = (s: SantriDeskripsi, v: string) => {
    if (v === '') return
    terapkan([{ santriId: s.id, templateId: v === 'none' ? null : Number(v) }], false, `Template ${s.nama} diperbarui.`)
  }

  const simpanTeks = (s: SantriDeskripsi, teks: string | null) =>
    start(async () => {
      if (!s.raporId || !p.barisKey) return
      setPesan(null)
      const r = await simpanTeksDeskripsi(p.institusiId, { raporId: s.raporId, barisKey: p.barisKey, teks })
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setDraf((d) => {
        const n = { ...d }
        delete n[s.id]
        return n
      })
      setPesan({ ok: true, teks: teks ? `Deskripsi ${s.nama} disimpan.` : `Deskripsi ${s.nama} kembali ke template.` })
      router.refresh()
    })

  /** Simpan isi textarea saat selesai mengetik (blur). Sama dengan teks template = tidak dianggap edit. */
  const selesaiEdit = (s: SantriDeskripsi, r: Ringkas) => {
    const v = draf[s.id]
    if (v === undefined) return
    const bersih = v.trim()
    if (bersih === r.teks.trim()) {
      setDraf((d) => {
        const n = { ...d }
        delete n[s.id]
        return n
      })
      return
    }
    // Dikosongkan atau sama persis dengan teks template = kembali ke template.
    simpanTeks(s, !bersih || bersih === r.teksTemplate ? null : bersih)
  }

  const perbaruiNilai = () =>
    start(async () => {
      setPesan(null)
      const ids = p.santri.filter((s) => s.raporId && s.status !== 'final').map((s) => s.raporId!)
      if (!ids.length) return setPesan({ ok: false, teks: 'Belum ada rapor draf di kelas ini.' })
      const r = await tarikNilaiBanyak(p.institusiId, ids)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      setPesan({ ok: true, teks: `Nilai ${r.berhasil} rapor diperbarui dari data guru (nilai kajian dll).` })
      router.refresh()
    })

  const togglePilih = (id: string) =>
    setDipilih((d) => {
      const n = new Set(d)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const pilihKandidat = () => {
    setModePilih(true)
    setDipilih(new Set(data.filter(({ s, r }) => r.kandidat && bisaUbah(s)).map(({ s }) => s.id)))
  }

  const mulaiTekan = (id: string) => {
    habisTekanLama.current = false
    tekanLama.current = setTimeout(() => {
      habisTekanLama.current = true
      setModePilih(true)
      togglePilih(id)
    }, 500)
  }
  const batalTekan = () => {
    if (tekanLama.current) clearTimeout(tekanLama.current)
  }
  const ketukKartu = (s: SantriDeskripsi) => {
    // Klik yang menyusul tekan-lama jangan men-toggle lagi.
    if (habisTekanLama.current) {
      habisTekanLama.current = false
      return
    }
    if (modePilih) togglePilih(s.id)
    else setLembar(s.id)
  }

  const ringkasan = ringkasKategori(
    data.map(({ r }) => r.kategori),
    istilah.murid
  )
  const jumlahKandidat = data.filter(({ s, r }) => r.kandidat && bisaUbah(s)).length
  const jumlahFinal = p.santri.filter((s) => s.status === 'final').length
  const santriLembar = lembar ? data.find(({ s }) => s.id === lembar) ?? null : null
  const grupBaris = Array.from(new Set(p.barisList.map((b) => b.grup)))
  const labelBaris = satuMode ? p.barisList.find((b) => b.key === p.barisKey)?.label ?? '' : 'semua baris'

  const nilaiTeks = (n: number | null) => (n === null ? '—' : formatNilai(Math.round(n * 100) / 100))

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/rapor`, label: 'Kembali ke rapor' }}
        eyebrow="Rapor"
        title="Deskripsi kelas"
        subtitle={
          <>
            Pilih template sekali, terapkan ke seluruh {istilah.murid} di kelas, lalu ubah yang berbeda saja. Teks yang
            diedit manual tidak tertimpa. Kelola template di{' '}
            <Link href={`/institusi/${p.institusiId}/rapor/template`} className="text-forest-700 underline">
              Template deskripsi
            </Link>
            .
          </>
        }
      />

      {/* ---------- Filter ---------- */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        <label className="text-xs text-ink-500">
          Periode
          <select className={selectCls} value={p.periodeId ?? ''} onChange={(e) => ganti('periode', e.target.value)}>
            {p.periodeList.length === 0 && <option value="">Belum ada periode</option>}
            {p.periodeList.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Jenis rapor
          <select className={selectCls} value={p.jenis} onChange={(e) => ganti('jenis', e.target.value)}>
            {JENIS_DOKUMEN.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Penilaian
          <select className={selectCls} value={p.penilaian} onChange={(e) => ganti('penilaian', e.target.value)}>
            {JENIS_PENILAIAN.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Kelas
          <select className={selectCls} value={p.kelas ?? ''} onChange={(e) => ganti('kelas', e.target.value)}>
            {p.kelasList.map((k) => (
              <option key={k} value={k}>
                {k || '(tanpa kelas)'}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-500">
          {p.jenis === 'mahad' ? 'Aspek / kitab' : p.jenis === 'formal' ? 'Mata pelajaran' : 'Uraian'}
          <select
            className={selectCls}
            value={p.mode === 'semua' ? SEMUA_BARIS : p.barisKey ?? ''}
            onChange={(e) => ganti('baris', e.target.value)}
          >
            <option value={SEMUA_BARIS}>Semua baris (mode cepat)</option>
            {grupBaris.map((g) => (
              <optgroup key={g} label={g}>
                {p.barisList
                  .filter((b) => b.grup === g)
                  .map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      {/* ---------- Terapkan ke semua ---------- */}
      <section className="bg-cream-50 border border-line rounded-xl p-4 mb-4">
        <h2 className="text-sm font-medium text-ink-900 mb-2">
          Terapkan ke semua {istilah.murid} di kelas · <span className="text-ink-500 font-normal">{labelBaris}</span>
        </h2>
        {p.templates.length === 0 ? (
          <p className="text-sm text-ink-700">
            Belum ada template untuk kolom {KOLOM[p.jenis].toLowerCase()}.{' '}
            <Link href={`/institusi/${p.institusiId}/rapor/template`} className="text-forest-700 underline">
              Buat template
            </Link>
          </p>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex-1 min-w-0">
              <TemplateSelect
                templates={p.templates}
                value={tplSemua}
                onChange={setTplSemua}
                kosong="— Pilih template —"
                label="Template untuk seluruh kelas"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-ink-700 min-h-[44px]">
              <input
                type="checkbox"
                className="w-5 h-5 accent-forest-700"
                checked={timpa}
                onChange={(e) => setTimpa(e.target.checked)}
              />
              Timpa juga yang sudah diedit manual?
            </label>
            <button className={btnUtama} disabled={pending || !tplSemua || !p.santri.length} onClick={terapkanSemua}>
              Terapkan ke semua {istilah.murid} ({p.santri.filter(bisaUbah).length})
            </button>
          </div>
        )}
        {p.mode === 'semua' && (
          <p className="text-[11px] text-ink-500 mt-2">
            Mode cepat: satu template dipakai untuk semua baris rapor tiap {istilah.murid}. Untuk mengedit teks, pilih
            satu baris.
          </p>
        )}
      </section>

      {/* ---------- Ringkasan & alat ---------- */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p className="text-sm text-ink-900 font-medium mr-auto" aria-live="polite">
          {ringkasan}
          {jumlahFinal > 0 && <span className="text-ink-500 font-normal"> · {jumlahFinal} rapor final (terkunci)</span>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder={`Cari ${istilah.murid}...`}
          aria-label={`Cari ${istilah.murid}`}
          className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700"
        />
        <button
          className={btnGaris}
          onClick={() => {
            setModePilih((m) => !m)
            setDipilih(new Set())
          }}
          aria-pressed={modePilih}
        >
          <CheckSquare size={16} /> {modePilih ? 'Selesai memilih' : 'Pilih'}
        </button>
        {jumlahKandidat > 0 && (
          <button className={btnGaris} onClick={pilihKandidat}>
            <Sparkles size={16} /> Pilih kandidat saran ({jumlahKandidat})
          </button>
        )}
        {p.jenis !== 'perkembangan' && (
          <button className={btnGaris} onClick={perbaruiNilai} disabled={pending}>
            <RotateCcw size={16} /> Perbarui nilai dari data guru
          </button>
        )}
      </div>

      {pesan && (
        <div
          role="status"
          className={`mb-4 rounded-lg px-4 py-3 text-sm ${pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'}`}
        >
          {pesan.teks}
        </div>
      )}

      {p.santri.length === 0 && (
        <div className="bg-cream-50 border border-line rounded-xl p-6 text-sm text-ink-700">
          Tidak ada {istilah.murid} di kelas ini yang bisa Anda akses.
        </div>
      )}

      {/* ---------- Tabel (tablet & desktop) ---------- */}
      {daftar.length > 0 && (
        <div className="hidden md:block bg-cream-50 border border-line rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-500 border-b border-line">
                <th scope="col" className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua"
                    className="w-5 h-5 accent-forest-700"
                    checked={daftar.length > 0 && daftar.filter(({ s }) => bisaUbah(s)).every(({ s }) => dipilih.has(s.id))}
                    onChange={(e) =>
                      setDipilih(e.target.checked ? new Set(daftar.filter(({ s }) => bisaUbah(s)).map(({ s }) => s.id)) : new Set())
                    }
                  />
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  {istilah.Murid}
                </th>
                <th scope="col" className="px-3 py-3 font-medium w-16">
                  {p.jenis === 'perkembangan' ? 'Evaluasi' : 'Nilai'}
                </th>
                <th scope="col" className="px-3 py-3 font-medium w-56">
                  Template
                </th>
                <th scope="col" className="px-3 py-3 font-medium min-w-[260px]">
                  {KOLOM[p.jenis]}
                </th>
              </tr>
            </thead>
            <tbody>
              {daftar.map(({ s, r }) => {
                const kunci = bisaUbah(s) === false
                return (
                  <tr key={s.id} className={`border-b border-line/60 last:border-0 align-top ${dipilih.has(s.id) ? 'bg-forest-700/5' : ''}`}>
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${s.nama}`}
                        className="w-5 h-5 accent-forest-700"
                        disabled={kunci}
                        checked={dipilih.has(s.id)}
                        onChange={() => togglePilih(s.id)}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-ink-900 font-medium">{s.nama}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {kunci && <Chip teks="Final" nada="abu" />}
                        {!s.raporId && <Chip teks="Rapor belum dibuat" nada="abu" />}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-ink-700 tabular-nums">
                      {p.jenis === 'perkembangan'
                        ? (satuMode && s.baris[p.barisKey!]?.ctx.predikat) || '—'
                        : nilaiTeks(r.nilai)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {r.label ? <Chip teks={r.kategori ?? r.label} /> : <Chip teks="Tanpa template" nada="abu" />}
                        {r.override && <Chip teks={satuMode ? 'Diedit manual' : `${r.jumlahManual} baris manual`} nada="tembaga" />}
                      </div>
                      <TemplateSelect
                        templates={p.templates}
                        value=""
                        disabled={kunci || pending}
                        onChange={(v) => gantiSatu(s, v)}
                        kosong="Ganti template…"
                        label={`Ganti template ${s.nama}`}
                        className="w-full min-h-[44px] px-2 py-1.5 bg-white border border-line rounded-md text-xs"
                      />
                      {r.kandidat && r.saranTemplate && (
                        <button
                          className="mt-1.5 inline-flex items-center gap-1 min-h-[36px] text-xs text-copper-600 hover:underline"
                          disabled={kunci || pending}
                          onClick={() =>
                            terapkan([{ santriId: s.id, templateId: r.saranTemplate!.id }], false, `Saran diterapkan ke ${s.nama}.`)
                          }
                        >
                          <Sparkles size={13} /> Saran: {r.saranKategori} — terapkan
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {satuMode ? (
                        <>
                          <textarea
                            aria-label={`${KOLOM[p.jenis]} ${s.nama}`}
                            rows={2}
                            disabled={kunci || !s.raporId}
                            className={`w-full px-2 py-1.5 bg-white border rounded-md text-sm resize-y focus:outline-none focus:border-forest-700 disabled:bg-cream-100 ${
                              r.manual ? 'border-copper-500' : 'border-line'
                            }`}
                            value={draf[s.id] ?? r.teks}
                            placeholder={s.raporId ? 'Kosong — pilih template atau ketik' : 'Terapkan template dulu'}
                            onChange={(e) => setDraf((d) => ({ ...d, [s.id]: e.target.value }))}
                            onBlur={() => selesaiEdit(s, r)}
                          />
                          {r.override && (
                            <button
                              className="mt-1 inline-flex items-center gap-1 min-h-[36px] text-xs text-forest-700 hover:underline"
                              disabled={kunci || pending}
                              onClick={() => simpanTeks(s, null)}
                            >
                              <RotateCcw size={13} /> Kembalikan ke template
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-ink-500">
                          {r.label ? `Template “${r.label}” di semua baris.` : 'Belum ada template.'}
                          {r.jumlahManual > 0 && ` ${r.jumlahManual} baris diedit manual.`}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- Kartu (HP) ---------- */}
      <ul className="md:hidden space-y-2.5">
        {daftar.map(({ s, r }) => {
          const kunci = !bisaUbah(s)
          const aktif = dipilih.has(s.id)
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={kunci && modePilih}
                aria-pressed={modePilih ? aktif : undefined}
                onPointerDown={() => !kunci && mulaiTekan(s.id)}
                onPointerUp={batalTekan}
                onPointerLeave={batalTekan}
                onPointerCancel={batalTekan}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => ketukKartu(s)}
                className={`w-full text-left bg-cream-50 border rounded-xl p-4 min-h-[44px] transition ${
                  aktif ? 'border-forest-700 ring-2 ring-forest-700/30' : 'border-line'
                }`}
              >
                <div className="flex items-start gap-3">
                  {modePilih && (
                    <span
                      aria-hidden
                      className={`mt-0.5 w-5 h-5 rounded border grid place-items-center flex-none ${
                        aktif ? 'bg-forest-700 border-forest-700 text-white' : 'border-line-strong bg-white'
                      }`}
                    >
                      {aktif ? '✓' : ''}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-ink-900">{s.nama}</span>
                      <span className="text-sm text-ink-700 tabular-nums">
                        {p.jenis === 'perkembangan'
                          ? (satuMode && s.baris[p.barisKey!]?.ctx.predikat) || ''
                          : nilaiTeks(r.nilai)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {r.label ? <Chip teks={r.kategori ?? r.label} /> : <Chip teks="Tanpa template" nada="abu" />}
                      {r.override && <Chip teks={satuMode ? 'Diedit manual' : `${r.jumlahManual} manual`} nada="tembaga" />}
                      {r.kandidat && <Chip teks={`Saran: ${r.saranKategori}`} nada="tembaga" />}
                      {kunci && <Chip teks="Final" nada="abu" />}
                    </div>
                    {satuMode && r.teks && <p className="text-xs text-ink-500 mt-2 line-clamp-2">{r.teks}</p>}
                  </div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>

      {/* Ruang agar bar aksi tidak menutup kartu terakhir */}
      {dipilih.size > 0 && <div className="h-28 md:h-4" aria-hidden />}

      {/* ---------- Bar aksi massal ---------- */}
      {dipilih.size > 0 && (
        <div className="qa-aksi-massal" role="region" aria-label="Aksi untuk yang dipilih">
          <span className="text-sm font-medium px-1">{dipilih.size} dipilih</span>
          <div className="flex-1 min-w-[160px]">
            <TemplateSelect
              templates={p.templates}
              value={tplDipilih}
              onChange={setTplDipilih}
              kosong="Pilih template…"
              label="Template untuk yang dipilih"
              className="w-full min-h-[44px] px-2 py-1.5 bg-white text-ink-900 border-0 rounded-lg text-sm"
            />
          </div>
          <button
            className="inline-flex items-center min-h-[44px] px-3 rounded-lg bg-cream-50 text-forest-800 text-sm font-medium disabled:opacity-60"
            disabled={pending || !tplDipilih}
            onClick={terapkanDipilih}
          >
            Terapkan ke yang dipilih
          </button>
          <button
            className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-lg border border-white/30 text-sm disabled:opacity-60"
            disabled={pending}
            onClick={terapkanSaranDipilih}
          >
            <Sparkles size={15} /> Terapkan saran
          </button>
          <button
            className="inline-grid place-items-center w-11 h-11 rounded-lg hover:bg-white/10"
            aria-label="Batalkan pilihan"
            onClick={() => setDipilih(new Set())}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* ---------- Bottom sheet per santri (HP) ---------- */}
      <LembarBawah
        buka={santriLembar !== null}
        tutup={() => setLembar(null)}
        judul={santriLembar?.s.nama ?? ''}
        subjudul={
          santriLembar
            ? `${KOLOM[p.jenis]} · ${labelBaris}${santriLembar.r.nilai !== null ? ` · nilai ${nilaiTeks(santriLembar.r.nilai)}` : ''}`
            : ''
        }
        aksi={
          <button className={btnGaris} onClick={() => setLembar(null)}>
            Tutup
          </button>
        }
      >
        {santriLembar &&
          (() => {
            const { s, r } = santriLembar
            const kunci = !bisaUbah(s)
            return (
              <div className="space-y-4">
                {kunci && <p className="text-sm text-ink-500">Rapor ini sudah final, tidak bisa diubah.</p>}
                <div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {r.label ? <Chip teks={`Template: ${r.label}`} /> : <Chip teks="Tanpa template" nada="abu" />}
                    {r.override && <Chip teks="Diedit manual" nada="tembaga" />}
                  </div>
                  <TemplateSelect
                    templates={p.templates}
                    value=""
                    disabled={kunci || pending}
                    onChange={(v) => gantiSatu(s, v)}
                    kosong="Ganti template…"
                    label={`Ganti template ${s.nama}`}
                  />
                  {r.saranTemplate && r.saranTemplate.id !== r.templateId && (
                    <button
                      className={`${btnGaris} mt-2 w-full`}
                      disabled={kunci || pending}
                      onClick={() =>
                        terapkan([{ santriId: s.id, templateId: r.saranTemplate!.id }], false, `Saran diterapkan ke ${s.nama}.`)
                      }
                    >
                      <Sparkles size={15} /> Terapkan saran: {r.saranKategori}
                    </button>
                  )}
                </div>
                {satuMode ? (
                  <div>
                    <label htmlFor="teks-lembar" className="block text-xs text-ink-500 mb-1">
                      {KOLOM[p.jenis]}
                    </label>
                    <textarea
                      id="teks-lembar"
                      rows={5}
                      disabled={kunci || !s.raporId}
                      className="w-full px-3 py-2 bg-white border border-line rounded-lg text-base resize-y focus:outline-none focus:border-forest-700 disabled:bg-cream-100"
                      value={draf[s.id] ?? r.teks}
                      placeholder={s.raporId ? 'Kosong — pilih template atau ketik' : 'Terapkan template dulu'}
                      onChange={(e) => setDraf((d) => ({ ...d, [s.id]: e.target.value }))}
                    />
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button
                        className={btnUtama}
                        disabled={kunci || pending || draf[s.id] === undefined}
                        onClick={() => selesaiEdit(s, r)}
                      >
                        Simpan teks
                      </button>
                      {r.override && (
                        <button className={btnGaris} disabled={kunci || pending} onClick={() => simpanTeks(s, null)}>
                          <RotateCcw size={15} /> Kembalikan ke template
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-ink-500">
                    Mode cepat: template berlaku untuk semua baris. Pilih satu baris di filter untuk mengedit teks.
                  </p>
                )}
              </div>
            )
          })()}
      </LembarBawah>
    </div>
  )
}
