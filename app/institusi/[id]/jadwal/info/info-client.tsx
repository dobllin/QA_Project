'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/info/info-client.tsx
// ============================================================

import { useState, useTransition } from 'react'
import { Plus } from 'lucide-react'
import type { Ekskul, Pic } from '@/lib/jadwal/inti'
import { KotakPesan, btnKedua, inputCls } from '../pemilih'
import { simpanBlok } from '../actions'

const hapusBtn = 'w-11 h-11 rounded-lg text-error-500 hover:bg-error-50 flex-none'

export default function InfoClient(p: {
  institusiId: number
  jadwalId: number
  bolehEdit: boolean
  pic: Pic[]
  ekskul: Ekskul[]
  catatan: string[]
}) {
  const [pic, setPic] = useState(p.pic)
  const [ekskul, setEkskul] = useState(p.ekskul)
  const [catatan, setCatatan] = useState(p.catatan)
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [pending, start] = useTransition()
  const ro = !p.bolehEdit
  const simpan = () =>
    start(async () => {
      const r = await simpanBlok(p.institusiId, p.jadwalId, { pic, ekskul, catatan })
      setPesan(r.ok ? { ok: true, teks: 'Tersimpan.' } : { ok: false, teks: r.error })
    })

  return (
    <div className="space-y-5 max-w-4xl">
      <section className="qa-card p-5" aria-labelledby="h-pic">
        <h2 id="h-pic" className="font-display text-lg text-ink-900 mb-3">
          PIC Madrasah
        </h2>
        <ul className="space-y-2">
          {pic.map((x, i) => (
            <li key={i} className="flex gap-2 items-end">
              <label className="text-xs text-ink-500 flex-1">
                Bidang
                <input
                  className={`${inputCls} mt-1`}
                  disabled={ro}
                  value={x.peran}
                  onChange={(e) => setPic(pic.map((y, k) => (k === i ? { ...y, peran: e.target.value } : y)))}
                />
              </label>
              <label className="text-xs text-ink-500 flex-[1.4]">
                Nama
                <input
                  className={`${inputCls} mt-1`}
                  disabled={ro}
                  value={x.nama}
                  onChange={(e) => setPic(pic.map((y, k) => (k === i ? { ...y, nama: e.target.value } : y)))}
                />
              </label>
              {!ro && (
                <button type="button" className={hapusBtn} aria-label={`Hapus PIC ${x.peran}`} onClick={() => setPic(pic.filter((_, k) => k !== i))}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        {!ro && (
          <button type="button" className={`${btnKedua} mt-3`} onClick={() => setPic([...pic, { peran: '', nama: '' }])}>
            <Plus size={16} aria-hidden /> Tambah PIC
          </button>
        )}
      </section>

      <section className="qa-card p-5" aria-labelledby="h-ekskul">
        <h2 id="h-ekskul" className="font-display text-lg text-ink-900 mb-3">
          Jadwal ekskul
        </h2>
        {!ekskul.length && <p className="text-sm text-ink-500">Belum ada ekskul.</p>}
        <ul className="space-y-3">
          {ekskul.map((x, i) => {
            const set = (k: keyof Ekskul, v: string) => setEkskul(ekskul.map((y, j) => (j === i ? { ...y, [k]: v } : y)))
            return (
              <li key={i} className="grid gap-2 sm:grid-cols-[1.3fr_1fr_0.8fr_1.3fr_auto] items-end border-b border-line pb-3 sm:border-0 sm:pb-0">
                <label className="text-xs text-ink-500">
                  Ekskul
                  <input className={`${inputCls} mt-1`} disabled={ro} value={x.nama} onChange={(e) => set('nama', e.target.value)} />
                </label>
                <label className="text-xs text-ink-500">
                  Hari
                  <input className={`${inputCls} mt-1`} disabled={ro} value={x.hari} onChange={(e) => set('hari', e.target.value)} />
                </label>
                <label className="text-xs text-ink-500">
                  Jam
                  <input className={`${inputCls} mt-1`} disabled={ro} value={x.jam} onChange={(e) => set('jam', e.target.value)} placeholder="10.30–11.30" />
                </label>
                <label className="text-xs text-ink-500">
                  Pengajar
                  <input className={`${inputCls} mt-1`} disabled={ro} value={x.pengajar} onChange={(e) => set('pengajar', e.target.value)} />
                </label>
                {!ro && (
                  <button type="button" className={hapusBtn} aria-label={`Hapus ekskul ${x.nama}`} onClick={() => setEkskul(ekskul.filter((_, j) => j !== i))}>
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {!ro && (
          <button type="button" className={`${btnKedua} mt-3`} onClick={() => setEkskul([...ekskul, { nama: '', hari: '', jam: '', pengajar: '' }])}>
            <Plus size={16} aria-hidden /> Tambah ekskul
          </button>
        )}
      </section>

      <section className="qa-card p-5" aria-labelledby="h-nb">
        <h2 id="h-nb" className="font-display text-lg text-ink-900 mb-3">
          NB / Catatan
        </h2>
        <ol className="space-y-2">
          {catatan.map((c, i) => (
            <li key={i} className="flex gap-2 items-start">
              <span className="text-sm text-ink-500 w-5 pt-3 text-right flex-none">{i + 1}.</span>
              <textarea
                aria-label={`Catatan ${i + 1}`}
                className={`${inputCls} min-h-[64px]`}
                disabled={ro}
                rows={2}
                value={c}
                onChange={(e) => setCatatan(catatan.map((y, k) => (k === i ? e.target.value : y)))}
              />
              {!ro && (
                <button type="button" className={hapusBtn} aria-label={`Hapus catatan ${i + 1}`} onClick={() => setCatatan(catatan.filter((_, k) => k !== i))}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ol>
        {!ro && (
          <button type="button" className={`${btnKedua} mt-3`} onClick={() => setCatatan([...catatan, ''])}>
            <Plus size={16} aria-hidden /> Tambah catatan
          </button>
        )}
      </section>

      {!ro && (
        <div className="qa-aksi-massal justify-between">
          <span className="text-sm" aria-live="polite">
            {pesan ? pesan.teks : 'Perubahan belum disimpan sampai tombol Simpan ditekan.'}
          </span>
          <button type="button" className="inline-flex items-center justify-center min-h-[44px] px-5 text-sm font-semibold rounded-lg bg-cream-50 text-forest-800 hover:bg-cream-100 disabled:opacity-60" disabled={pending} onClick={simpan}>
            {pending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      )}
      {pesan && !pesan.ok && <KotakPesan jenis="error">{pesan.teks}</KotakPesan>}
    </div>
  )
}
