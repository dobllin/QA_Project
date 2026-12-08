'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/template/template-client.tsx
// ============================================================

import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import LembarBawah from '@/app/components/shell/lembar-bawah'
import { useIstilah } from '@/app/components/istilah-context'
import {
  KATEGORI_AWAL,
  PLACEHOLDER,
  TARGET_TEMPLATE,
  isiPlaceholder,
  placeholderAsing,
  type BatasSaran,
  type TargetTemplate,
} from '@/lib/rapor/deskripsi'
import { buatTemplateContoh, hapusTemplate, simpanBatasSaran, simpanTemplate, type InputTemplate } from './actions'

export type TemplateItem = {
  id: number
  bersama: boolean
  nama: string
  kategori: string
  teks: string
  target: TargetTemplate
  dipakai: number
}

const inputCls =
  'w-full min-h-[44px] px-3 py-2 bg-white border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-sm font-medium text-forest-800 border border-line rounded-lg bg-cream-50 hover:bg-cream-200/60 disabled:opacity-60 transition'
const btnBahaya =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-medium text-white bg-error-500 rounded-lg hover:opacity-90 disabled:opacity-60 transition'

const LABEL_TARGET: Record<string, string> = Object.fromEntries(TARGET_TEMPLATE.map((t) => [t.value, t.label]))

const CONTOH = {
  nama: 'Aisyah',
  mapel: 'Tajwid',
  kitab: 'تحفة الأطفال',
  nilai: '86',
  predikat: 'Baik',
  semester: 'Semester 1 (Ganjil) 2025/2026',
}

const kosong: InputTemplate = { nama: '', kategori: '', teks: '', target: 'semua', bersama: false }

export default function TemplateClient(p: {
  institusiId: number
  isAdmin: boolean
  templates: TemplateItem[]
  batasSaran: BatasSaran[]
}) {
  const istilah = useIstilah()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [form, setForm] = useState<InputTemplate | null>(null)
  const [galatForm, setGalatForm] = useState<string | null>(null)
  const [konfirmHapus, setKonfirmHapus] = useState<TemplateItem | null>(null)
  const teksRef = useRef<HTMLTextAreaElement>(null)

  const contoh = CONTOH
  const kategoriAda = Array.from(new Set([...KATEGORI_AWAL, ...p.templates.map((t) => t.kategori)]))
  const grup = Array.from(new Set(p.templates.map((t) => t.kategori)))

  const bukaBaru = () => {
    setGalatForm(null)
    setForm({ ...kosong, bersama: p.isAdmin })
  }
  const bukaEdit = (t: TemplateItem) => {
    setGalatForm(null)
    setForm({ id: t.id, nama: t.nama, kategori: t.kategori, teks: t.teks, target: t.target, bersama: t.bersama })
  }
  const salin = (t: TemplateItem) => {
    setGalatForm(null)
    setForm({ nama: `${t.nama} (saya)`, kategori: t.kategori, teks: t.teks, target: t.target, bersama: false })
  }
  const bolehUbah = (t: TemplateItem) => p.isAdmin || !t.bersama

  const sisip = (ph: string) => {
    if (!form) return
    const el = teksRef.current
    const token = `{${ph}}`
    if (!el) return setForm({ ...form, teks: form.teks + token })
    const a = el.selectionStart ?? form.teks.length
    const b = el.selectionEnd ?? a
    const baru = form.teks.slice(0, a) + token + form.teks.slice(b)
    setForm({ ...form, teks: baru })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + token.length, a + token.length)
    })
  }

  const simpan = () =>
    start(async () => {
      if (!form) return
      setGalatForm(null)
      const r = await simpanTemplate(p.institusiId, form)
      if (!r.ok) return setGalatForm(r.error)
      setForm(null)
      setPesan({ ok: true, teks: 'Template tersimpan.' })
      router.refresh()
    })

  const hapus = (t: TemplateItem, yakin: boolean) =>
    start(async () => {
      setPesan(null)
      const r = await hapusTemplate(p.institusiId, t.id, yakin)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      if (!r.dihapus) return setKonfirmHapus({ ...t, dipakai: r.dipakai })
      setKonfirmHapus(null)
      setPesan({ ok: true, teks: `Template "${t.nama}" dihapus.` })
      router.refresh()
    })

  const buatContoh = () =>
    start(async () => {
      const r = await buatTemplateContoh(p.institusiId)
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      router.refresh()
    })

  const asing = form ? placeholderAsing(form.teks) : []

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/rapor`, label: 'Kembali ke rapor' }}
        eyebrow="Rapor"
        title="Template deskripsi"
        subtitle={
          <>
            Siapkan kalimat deskripsi sekali, lalu terapkan ke satu kelas di{' '}
            <Link href={`/institusi/${p.institusiId}/rapor/deskripsi`} className="text-forest-700 underline">
              Deskripsi kelas
            </Link>
            . Placeholder seperti <code>{'{nama}'}</code> otomatis diganti per {istilah.murid}.
          </>
        }
        actions={
          <button className={btnUtama} onClick={bukaBaru}>
            <Plus size={16} /> Template baru
          </button>
        }
      />

      {pesan && (
        <div
          role="status"
          className={`mb-4 rounded-lg px-4 py-3 text-sm ${pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'}`}
        >
          {pesan.teks}
        </div>
      )}

      {p.templates.length === 0 && (
        <div className="bg-cream-50 border border-line rounded-xl p-6 text-sm text-ink-700 mb-6">
          Belum ada template.{' '}
          {p.isAdmin ? (
            <button className="text-forest-700 underline min-h-[44px]" onClick={buatContoh} disabled={pending}>
              Buat 5 template contoh (Lancar, Cukup lancar, Kurang lancar, Perlu mengulang, Perlu pendampingan)
            </button>
          ) : (
            'Buat template sendiri dengan tombol "Template baru", atau minta admin menyiapkan template bersama.'
          )}
        </div>
      )}

      {grup.map((g) => (
        <section key={g} className="mb-6">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.16em] text-copper-600 mb-2">{g}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {p.templates
              .filter((t) => t.kategori === g)
              .map((t) => (
                <article key={t.id} className="bg-cream-50 border border-line rounded-xl p-4 flex flex-col">
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <h3 className="font-medium text-ink-900 mr-1">{t.nama}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] ${
                        t.bersama ? 'bg-forest-700/10 text-forest-800' : 'bg-copper-500/15 text-copper-600'
                      }`}
                    >
                      {t.bersama ? 'Bersama' : 'Milik saya'}
                    </span>
                    {t.dipakai > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-cream-200 text-ink-700">
                        dipakai {t.dipakai} sel
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-500 mb-2">{LABEL_TARGET[t.target]}</p>
                  <p className="text-sm text-ink-700 leading-relaxed flex-1">{isiPlaceholder(t.teks, contoh)}</p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {bolehUbah(t) ? (
                      <>
                        <button className={btnGaris} onClick={() => bukaEdit(t)}>
                          <Pencil size={15} /> Edit
                        </button>
                        <button className={btnGaris} onClick={() => hapus(t, false)} disabled={pending}>
                          <Trash2 size={15} /> Hapus
                        </button>
                      </>
                    ) : (
                      <button className={btnGaris} onClick={() => salin(t)}>
                        <Copy size={15} /> Salin jadi milik saya
                      </button>
                    )}
                  </div>
                </article>
              ))}
          </div>
        </section>
      ))}

      {p.isAdmin && <BatasSaranEditor institusiId={p.institusiId} awal={p.batasSaran} kategori={kategoriAda} />}

      {/* ---------- Form template ---------- */}
      <LembarBawah
        buka={form !== null}
        tutup={() => setForm(null)}
        judul={form?.id ? 'Edit template' : 'Template baru'}
        subjudul="Pratinjau di bawah memakai data contoh."
        aksi={
          <>
            <button className={btnGaris} onClick={() => setForm(null)}>
              Batal
            </button>
            <button className={btnUtama} onClick={simpan} disabled={pending || asing.length > 0}>
              {pending ? 'Menyimpan…' : 'Simpan template'}
            </button>
          </>
        }
      >
        {form && (
          <div className="space-y-3">
            <label className="block text-xs text-ink-500">
              Nama template
              <input
                className={inputCls}
                value={form.nama}
                maxLength={80}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                placeholder="mis. Lancar — tahfidz"
              />
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block text-xs text-ink-500">
                Kategori
                <input
                  className={inputCls}
                  list="daftar-kategori"
                  value={form.kategori}
                  maxLength={60}
                  onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                  placeholder="Pilih atau ketik baru"
                />
                <datalist id="daftar-kategori">
                  {kategoriAda.map((k) => (
                    <option key={k} value={k} />
                  ))}
                </datalist>
              </label>
              <label className="block text-xs text-ink-500">
                Dipakai untuk kolom
                <select
                  className={inputCls}
                  value={form.target}
                  onChange={(e) => setForm({ ...form, target: e.target.value as TargetTemplate })}
                >
                  {TARGET_TEMPLATE.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {p.isAdmin && (
              <label className="flex items-center gap-2 text-sm text-ink-700 min-h-[44px]">
                <input
                  type="checkbox"
                  className="w-5 h-5 accent-forest-700"
                  checked={form.bersama}
                  onChange={(e) => setForm({ ...form, bersama: e.target.checked })}
                />
                Template bersama (terlihat oleh semua guru di institusi ini)
              </label>
            )}
            <div>
              <label className="block text-xs text-ink-500" htmlFor="teks-template">
                Teks
              </label>
              <textarea
                id="teks-template"
                ref={teksRef}
                rows={4}
                maxLength={2000}
                className={`${inputCls} resize-y`}
                value={form.teks}
                onChange={(e) => setForm({ ...form, teks: e.target.value })}
              />
              <div className="flex flex-wrap gap-1.5 mt-2" aria-label="Sisipkan placeholder">
                {PLACEHOLDER.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => sisip(ph)}
                    className="min-h-[36px] px-2.5 rounded-full border border-line bg-white text-xs text-forest-800 hover:bg-cream-200/60"
                  >
                    {`{${ph}}`}
                  </button>
                ))}
              </div>
              {asing.length > 0 && (
                <p className="text-xs text-error-500 mt-2">
                  Placeholder tidak dikenal: {asing.join(', ')}. Perbaiki dulu sebelum menyimpan.
                </p>
              )}
            </div>
            <div className="rounded-lg border border-dashed border-line-strong bg-white p-3">
              <div className="text-[11px] uppercase tracking-[0.14em] text-copper-600 mb-1">Pratinjau</div>
              <p className="text-sm text-ink-900 leading-relaxed">
                {form.teks.trim() ? isiPlaceholder(form.teks, contoh) : <span className="text-ink-400">—</span>}
              </p>
              <p className="text-[11px] text-ink-400 mt-1">
                Contoh: {contoh.nama}, {contoh.mapel}, nilai {contoh.nilai}, predikat {contoh.predikat}.
              </p>
            </div>
            {galatForm && (
              <p role="alert" className="text-sm text-error-500">
                {galatForm}
              </p>
            )}
          </div>
        )}
      </LembarBawah>

      {/* ---------- Konfirmasi hapus template yang dipakai ---------- */}
      <LembarBawah
        buka={konfirmHapus !== null}
        tutup={() => setKonfirmHapus(null)}
        judul="Hapus template yang sedang dipakai?"
        aksi={
          <>
            <button className={btnGaris} onClick={() => setKonfirmHapus(null)}>
              Batal
            </button>
            <button className={btnBahaya} disabled={pending} onClick={() => konfirmHapus && hapus(konfirmHapus, true)}>
              Hapus tetap
            </button>
          </>
        }
      >
        {konfirmHapus && (
          <p className="text-sm text-ink-700 leading-relaxed">
            Template <b>{konfirmHapus.nama}</b> sedang dipakai di <b>{konfirmHapus.dipakai}</b> sel rapor. Kalau dihapus,
            deskripsi di sel-sel itu menjadi kosong (atau kembali ke teks otomatis dari predikat). Teks yang sudah diedit
            manual oleh guru tidak ikut terhapus.
          </p>
        )}
      </LembarBawah>
    </div>
  )
}

function BatasSaranEditor({ institusiId, awal, kategori }: { institusiId: number; awal: BatasSaran[]; kategori: string[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [batas, setBatas] = useState<BatasSaran[]>(awal)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const ubah = (i: number, patch: Partial<BatasSaran>) => setBatas((b) => b.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const simpan = () =>
    start(async () => {
      const r = await simpanBatasSaran(institusiId, batas)
      setPesan(r.ok ? { ok: true, teks: 'Batas saran tersimpan.' } : { ok: false, teks: r.error })
      if (r.ok) router.refresh()
    })

  return (
    <section className="mt-10 bg-cream-50 border border-line rounded-xl p-4 sm:p-5">
      <h2 className="font-display text-lg text-ink-900">Saran template dari nilai</h2>
      <p className="text-xs text-ink-500 mt-1 mb-4">
        Dipakai di Deskripsi kelas untuk <b>menyarankan</b> kategori (mis. nilai rendah → Kurang lancar). Saran tidak
        pernah diterapkan tanpa konfirmasi guru.
      </p>
      <div className="space-y-2">
        {batas.map((b, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-700">Nilai ≥</span>
            <input
              inputMode="decimal"
              aria-label={`Batas minimal ke-${i + 1}`}
              className={`${inputCls} w-20`}
              value={String(b.min)}
              onChange={(e) => ubah(i, { min: Number(e.target.value.replace(',', '.')) || 0 })}
            />
            <span className="text-sm text-ink-700">→</span>
            <input
              aria-label={`Kategori untuk batas ke-${i + 1}`}
              className={`${inputCls} flex-1 min-w-[160px]`}
              list="daftar-kategori-saran"
              value={b.kategori}
              onChange={(e) => ubah(i, { kategori: e.target.value })}
            />
            <button
              className={btnGaris}
              aria-label="Hapus batas"
              onClick={() => setBatas((x) => x.filter((_, j) => j !== i))}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <datalist id="daftar-kategori-saran">
          {kategori.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        <button className={btnGaris} onClick={() => setBatas((x) => [...x, { min: 0, kategori: '' }])}>
          <Plus size={15} /> Tambah batas
        </button>
        <button className={btnUtama} onClick={simpan} disabled={pending}>
          Simpan batas
        </button>
      </div>
      {pesan && (
        <p role="status" className={`text-sm mt-3 ${pesan.ok ? 'text-success-500' : 'text-error-500'}`}>
          {pesan.teks}
        </p>
      )}
    </section>
  )
}
