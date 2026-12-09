'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/pengajar/pengajar-client.tsx
// ============================================================

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { UserPlus } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import LembarBawah from '@/app/components/shell/lembar-bawah'
import { WARNA, warnaBerikut, warnaDari, type Pengajar } from '@/lib/jadwal/inti'
import { KotakPesan, btnBahaya, btnKedua, btnUtama, inputCls } from '../pemilih'
import { hapusPengajar, setHakEdit, simpanPengajar } from '../actions'

type Item = Pengajar & { peran: string[]; bolehEdit: boolean }

export default function PengajarClient({ institusiId, pengajar }: { institusiId: number; pengajar: Item[] }) {
  const [edit, setEdit] = useState<Item | 'baru' | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const akun = pengajar.filter((x) => x.userId)
  const lain = pengajar.filter((x) => !x.userId)

  const toggleHak = (x: Item) =>
    start(async () => {
      setError('')
      const r = await setHakEdit(institusiId, x.userId!, !x.bolehEdit)
      if (!r.ok) setError(r.error)
    })

  const kartu = (x: Item, i: number) => {
    const w = warnaDari(x.warna)
    const admin = x.peran.includes('admin')
    return (
      <li key={x.id} className="qa-card p-4 qa-rise flex flex-col gap-3" style={{ ['--i' as string]: Math.min(i, 8) }}>
        <div className="flex items-start gap-3">
          <span
            className="w-10 h-10 rounded-full grid place-items-center flex-none text-sm font-semibold"
            style={{ background: w.bg, color: w.titik, boxShadow: `inset 0 0 0 2px ${w.garis}` }}
            aria-hidden
          >
            {x.nama.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-medium text-ink-900 truncate">{x.nama}</div>
            <div className="text-xs text-ink-500">
              {x.userId ? (x.peran.length ? x.peran.join(' · ') : 'Akun guru') : 'Pengajar lain (tanpa akun)'} · warna {w.nama.toLowerCase()}
            </div>
            <div className="text-sm text-ink-700 mt-1">{x.mapel || <span className="text-ink-400">Mapel belum diisi</span>}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" className={btnKedua} onClick={() => setEdit(x)}>
            Ubah
          </button>
          {x.userId && !admin && (
            <label className="inline-flex items-center gap-2 min-h-[44px] text-sm text-ink-700 cursor-pointer">
              <input type="checkbox" className="w-5 h-5 accent-forest-700" checked={x.bolehEdit} disabled={pending} onChange={() => toggleHak(x)} />
              Boleh edit jadwal
            </label>
          )}
          {admin && <span className="text-xs text-ink-500">Admin: otomatis boleh edit</span>}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${institusiId}/jadwal`, label: 'Kembali ke jadwal' }}
        eyebrow="Jadwal"
        title="Pengajar"
        subtitle="Pengajar diambil otomatis dari akun ustadz/ustadzah. Beri warna & mapel yang diampu; warna dipakai di sel jadwal dan selalu disertai nama."
        actions={
          <button type="button" className={btnUtama} onClick={() => setEdit('baru')}>
            <UserPlus size={16} aria-hidden /> Tambah pengajar lain
          </button>
        }
      />
      {error && (
        <div className="mb-4">
          <KotakPesan jenis="error">{error}</KotakPesan>
        </div>
      )}
      <h2 className="font-display text-lg text-ink-900 mb-3">Akun guru ({akun.length})</h2>
      {akun.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 mb-8">{akun.map(kartu)}</ul>
      ) : (
        <p className="text-sm text-ink-500 mb-8">
          Belum ada akun ustadz/ustadzah di institusi ini. Tambahkan lewat menu Pengguna (super admin), atau pakai pengajar lain.
        </p>
      )}
      <h2 className="font-display text-lg text-ink-900 mb-3">Pengajar lain ({lain.length})</h2>
      {lain.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{lain.map(kartu)}</ul>
      ) : (
        <p className="text-sm text-ink-500">
          Untuk pengajar tamu / tanpa akun. <button type="button" className="underline min-h-[44px]" onClick={() => setEdit('baru')}>Tambah</button>
        </p>
      )}
      <p className="text-xs text-ink-500 mt-8">
        Guru yang diberi “Boleh edit jadwal” bisa mengubah isi jadwal, mapel umum, dan keterangan. Data pengajar & pengaturan tetap
        khusus admin. <Link className="underline" href={`/institusi/${institusiId}/jadwal/mapel`}>Pengaturan aturan mapel umum</Link>
      </p>

      {edit && (
        <EditPengajar
          key={edit === 'baru' ? 'baru' : edit.id}
          institusiId={institusiId}
          item={edit === 'baru' ? null : edit}
          warnaAwal={warnaBerikut(pengajar.map((x) => x.warna))}
          tutup={() => setEdit(null)}
        />
      )}
    </div>
  )
}

function EditPengajar({
  institusiId,
  item,
  warnaAwal,
  tutup,
}: {
  institusiId: number
  item: Item | null
  warnaAwal: string
  tutup: () => void
}) {
  const [nama, setNama] = useState(item?.nama ?? '')
  const [warna, setWarna] = useState(item?.warna ?? warnaAwal)
  const [mapel, setMapel] = useState(item?.mapel ?? '')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const akun = !!item?.userId
  const simpan = () =>
    start(async () => {
      setError('')
      const r = await simpanPengajar(institusiId, { id: item?.id, nama, warna, mapel })
      if (!r.ok) return setError(r.error)
      tutup()
    })
  const hapus = () => {
    if (!item || !confirm(`Hapus ${item.nama}? Sel jadwal yang memakai pengajar ini jadi tanpa pengajar.`)) return
    start(async () => {
      const r = await hapusPengajar(institusiId, item.id)
      if (!r.ok) return setError(r.error)
      tutup()
    })
  }
  return (
    <LembarBawah
      buka
      tutup={tutup}
      judul={item ? item.nama : 'Pengajar lain'}
      subjudul={akun ? 'Akun guru — nama mengikuti profil akun' : 'Pengajar tanpa akun'}
      aksi={
        <>
          {item && !akun && (
            <button type="button" className={btnBahaya} disabled={pending} onClick={hapus}>
              Hapus
            </button>
          )}
          <button type="button" className={btnUtama} disabled={pending} onClick={simpan}>
            {pending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!akun && (
          <label className="block text-xs text-ink-500">
            Nama
            <input className={`${inputCls} mt-1`} value={nama} onChange={(e) => setNama(e.target.value)} maxLength={120} />
          </label>
        )}
        <label className="block text-xs text-ink-500">
          Mapel diampu
          <input
            className={`${inputCls} mt-1`}
            value={mapel}
            onChange={(e) => setMapel(e.target.value)}
            placeholder="Contoh: Nahwu, Shorof"
            maxLength={200}
          />
        </label>
        <fieldset>
          <legend className="text-xs text-ink-500 mb-1.5">Warna</legend>
          <div className="grid grid-cols-5 gap-2">
            {WARNA.map((w) => (
              <label
                key={w.key}
                className={`flex flex-col items-center gap-1 py-2 rounded-xl border cursor-pointer text-[11px] text-ink-700 ${
                  warna === w.key ? 'border-forest-700 ring-2 ring-forest-700/30' : 'border-line'
                }`}
                style={{ background: w.bg }}
              >
                <input type="radio" name="warna" className="sr-only" checked={warna === w.key} onChange={() => setWarna(w.key)} />
                <i className="w-5 h-5 rounded-full" style={{ background: w.titik }} aria-hidden />
                {w.nama}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rounded-xl px-3 py-2 text-sm" style={{ background: warnaDari(warna).bg, boxShadow: `inset 4px 0 0 ${warnaDari(warna).garis}` }}>
          <span className="block text-ink-900">Contoh sel: {mapel || 'Mapel'}</span>
          <span className="qj-pengajar">
            <i className="qj-titik" style={{ background: warnaDari(warna).titik }} aria-hidden />
            {nama || 'Nama pengajar'}
          </span>
        </div>
        {error && <KotakPesan jenis="error">{error}</KotakPesan>}
      </div>
    </LembarBawah>
  )
}

