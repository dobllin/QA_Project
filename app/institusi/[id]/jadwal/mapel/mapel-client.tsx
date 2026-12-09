'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/mapel/mapel-client.tsx
// ============================================================

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { Plus, Sparkles } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import TabPil from '@/app/components/shell/tab-pil'
import {
  HARI,
  KELOMPOK,
  cekPertemuan,
  hitungTampil,
  namaHari,
  rentangJam,
  warnaDari,
  type Kelompok,
  type Pengajar,
  type Pertemuan,
} from '@/lib/jadwal/inti'
import type { BentrokTampil, IsiJadwal, Pengaturan } from '@/lib/jadwal/server'
import Pemilih, { KotakPesan, btnKedua, btnUtama, inputCls, useUbahUrl } from '../pemilih'
import {
  kosongkanPertemuan,
  simpanDaftarMapel,
  simpanPengaturan,
  simpanPertemuan,
  simpanPola,
  terapkanRotasi,
} from '../actions'

type Props = {
  institusiId: number
  bolehEdit: boolean
  isAdmin: boolean
  ta: string
  kelompok: Kelompok
  taList: string[]
  isi: IsiJadwal | null
  jenjangId: number | null
  semester: number
  posisi: { semester: 1 | 2; minggu: number } | null
  pertemuan: Pertemuan[]
  pengajar: Pengajar[]
  pengaturan: Pengaturan
  bentrok: BentrokTampil[]
}

type Pesan = { jenis: 'peringatan' | 'error' | 'info'; teks: string[] } | null

export default function MapelClient(p: Props) {
  const { ubah } = useUbahUrl()
  const [pesan, setPesan] = useState<Pesan>(null)
  const labelKel = KELOMPOK.find((k) => k.value === p.kelompok)?.label ?? ''
  const jenjang = p.isi?.jenjang.find((j) => j.id === p.jenjangId) ?? null
  const lapor = (r: { ok: boolean; error?: string; peringatan?: string[] }, sukses?: string) => {
    if (!r.ok) setPesan({ jenis: 'error', teks: [r.error ?? 'Gagal.'] })
    else if (r.peringatan?.length) setPesan({ jenis: 'peringatan', teks: r.peringatan })
    else setPesan(sukses ? { jenis: 'info', teks: [sukses] } : null)
  }

  return (
    <div>
      <PageHeader
        back={{ href: `/institusi/${p.institusiId}/jadwal?k=${p.kelompok}&ta=${encodeURIComponent(p.ta)}`, label: 'Kembali ke jadwal' }}
        eyebrow={`Jadwal · ${labelKel}`}
        title="Mapel umum"
        subtitle={`Tiap pertemuan satu mapel, bergiliran. Wajib ${p.pengaturan.pertemuanPerMinggu}× per minggu per jenjang (${
          p.pengaturan.aturan === 'blokir' ? 'diblokir bila tidak sesuai' : 'peringatan saja, tidak memblokir'
        }).`}
      />
      <Pemilih kelompok={p.kelompok} ta={p.ta} taList={p.taList} />

      {p.isAdmin && <AturanCard {...p} lapor={lapor} />}

      {!p.isi ? (
        <KotakPesan jenis="info">
          Jadwal {labelKel} {p.ta} belum dibuat.{' '}
          <Link className="underline" href={`/institusi/${p.institusiId}/jadwal?k=${p.kelompok}&ta=${encodeURIComponent(p.ta)}`}>
            Buat di halaman jadwal
          </Link>
          .
        </KotakPesan>
      ) : (
        <>
          <div className="qj-geser mb-4" role="tablist" aria-label="Jenjang">
            {p.isi.jenjang.map((j) => {
              const c = cekPertemuan(p.isi!.pola.filter((x) => x.jenjangId === j.id).length, p.pengaturan.pertemuanPerMinggu)
              return (
                <button
                  key={j.id}
                  type="button"
                  role="tab"
                  aria-selected={j.id === p.jenjangId}
                  className="qj-chip"
                  onClick={() => ubah({ j: String(j.id) })}
                >
                  {j.nama}
                  {!c.ok && (
                    <span className="ml-1.5 text-copper-600" aria-label="(perlu dicek)">
                      !
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div aria-live="polite" className="mb-4 empty:hidden">
            {pesan && (
              <KotakPesan jenis={pesan.jenis}>
                <div className="flex items-start gap-3">
                  <ul className="flex-1 space-y-1">
                    {pesan.teks.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                  <button type="button" className="text-xs underline min-h-[44px] px-2" onClick={() => setPesan(null)}>
                    Tutup
                  </button>
                </div>
              </KotakPesan>
            )}
          </div>

          {jenjang ? (
            <div className="grid gap-5 xl:grid-cols-2">
              <PolaCard key={`pola-${jenjang.id}`} {...p} isi={p.isi} jenjangId={jenjang.id} lapor={lapor} />
              <DaftarMapelCard key={`mapel-${jenjang.id}`} {...p} isi={p.isi} jenjangId={jenjang.id} lapor={lapor} />
              <div className="xl:col-span-2">
                <RotasiCard key={`rot-${jenjang.id}-${p.semester}`} {...p} isi={p.isi} jenjangId={jenjang.id} lapor={lapor} />
              </div>
            </div>
          ) : (
            <KotakPesan jenis="info">Belum ada jenjang. Tambahkan lewat “Atur jenjang” di halaman jadwal.</KotakPesan>
          )}
        </>
      )}
    </div>
  )
}

type Lapor = (r: { ok: boolean; error?: string; peringatan?: string[] }, sukses?: string) => void

// ---------- Aturan (admin) ----------
function AturanCard(p: Props & { lapor: Lapor }) {
  const [n, setN] = useState(p.pengaturan.pertemuanPerMinggu)
  const [aturan, setAturan] = useState(p.pengaturan.aturan)
  const [w, setW] = useState(p.pengaturan.mingguPerSemester)
  const [pending, start] = useTransition()
  const [buka, setBuka] = useState(false)
  return (
    <details className="qj-akordeon mb-5" open={buka} onToggle={(e) => setBuka((e.target as HTMLDetailsElement).open)}>
      <summary>Pengaturan aturan</summary>
      <div className="px-4 pb-4 grid gap-3 sm:grid-cols-3 items-end">
        <label className="text-xs text-ink-500">
          Pertemuan wajib per minggu
          <input type="number" min={1} max={14} className={`${inputCls} mt-1`} value={n} onChange={(e) => setN(Number(e.target.value))} />
        </label>
        <label className="text-xs text-ink-500">
          Bila tidak sesuai / bentrok
          <select className={`${inputCls} mt-1`} value={aturan} onChange={(e) => setAturan(e.target.value as 'peringatan' | 'blokir')}>
            <option value="peringatan">Peringatan saja (tetap tersimpan)</option>
            <option value="blokir">Blokir (tidak bisa disimpan)</option>
          </select>
        </label>
        <label className="text-xs text-ink-500">
          Minggu per semester
          <input type="number" min={1} max={30} className={`${inputCls} mt-1`} value={w} onChange={(e) => setW(Number(e.target.value))} />
        </label>
        <div className="sm:col-span-3">
          <button
            type="button"
            className={btnUtama}
            disabled={pending}
            onClick={() =>
              start(async () => p.lapor(await simpanPengaturan(p.institusiId, { pertemuanPerMinggu: n, aturan, mingguPerSemester: w }), 'Pengaturan disimpan.'))
            }
          >
            {pending ? 'Menyimpan…' : 'Simpan pengaturan'}
          </button>
        </div>
      </div>
    </details>
  )
}

// ---------- Pola hari & jam ----------
function PolaCard(p: Props & { isi: IsiJadwal; jenjangId: number; lapor: Lapor }) {
  const awal = p.isi.pola.filter((x) => x.jenjangId === p.jenjangId)
  const keDaftar = (a: typeof awal) => a.map((x) => ({ id: x.id as number | undefined, hari: x.hari, mulai: x.mulai, selesai: x.selesai }))
  const [daftar, setDaftar] = useState(() => keDaftar(awal))
  // Data server berubah (setelah simpan) → pakai data terbaru (id baris baru ikut).
  const [sumber, setSumber] = useState(p.isi.pola)
  if (sumber !== p.isi.pola) {
    setSumber(p.isi.pola)
    setDaftar(keDaftar(awal))
  }
  const [pending, start] = useTransition()
  const c = cekPertemuan(daftar.length, p.pengaturan.pertemuanPerMinggu)
  const ubah = (i: number, k: 'hari' | 'mulai' | 'selesai', v: string) =>
    setDaftar(daftar.map((d, x) => (x === i ? { ...d, [k]: k === 'hari' ? Number(v) : v } : d)))
  const ro = !p.bolehEdit
  return (
    <section className="qa-card p-5" aria-labelledby="judul-pola">
      <h2 id="judul-pola" className="font-display text-lg text-ink-900">
        Hari & jam pertemuan
      </h2>
      <p className="text-sm text-ink-500 mb-3">
        {p.kelompok === 'AKHWAT' ? 'Akhwat bawaan: Senin & Kamis 13.00–14.00.' : 'Ikhwan: hari dan jam bebas dipilih.'} Tetap{' '}
        {p.pengaturan.pertemuanPerMinggu}× seminggu.
      </p>
      <div className={`text-sm rounded-lg px-3 py-2 mb-3 ${c.ok ? 'bg-[#e1efe6] text-forest-800' : 'bg-[#fbf1d9] text-ink-900'}`} role="status">
        {c.ok ? `✓ ${daftar.length}× per minggu, sesuai aturan.` : `⚠ ${c.pesan}`}
      </div>
      <ul className="space-y-2">
        {daftar.map((d, i) => (
          <li key={d.id ?? `b${i}`} className="grid grid-cols-[1.2fr_1fr_1fr_auto] gap-2 items-end">
            <label className="text-xs text-ink-500">
              Hari
              <select className={`${inputCls} mt-1`} disabled={ro} value={d.hari} onChange={(e) => ubah(i, 'hari', e.target.value)}>
                {HARI.map((h) => (
                  <option key={h.n} value={h.n}>
                    {h.nama}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-ink-500">
              Mulai
              <input type="time" className={`${inputCls} mt-1`} disabled={ro} value={d.mulai} onChange={(e) => ubah(i, 'mulai', e.target.value)} />
            </label>
            <label className="text-xs text-ink-500">
              Selesai
              <input type="time" className={`${inputCls} mt-1`} disabled={ro} value={d.selesai} onChange={(e) => ubah(i, 'selesai', e.target.value)} />
            </label>
            {!ro && (
              <button
                type="button"
                className="w-11 h-11 rounded-lg text-error-500 hover:bg-error-50"
                aria-label={`Hapus pertemuan ${namaHari(d.hari)}`}
                onClick={() => setDaftar(daftar.filter((_, x) => x !== i))}
              >
                ×
              </button>
            )}
          </li>
        ))}
        {!daftar.length && <li className="text-sm text-ink-500">Belum ada pertemuan.</li>}
      </ul>
      {!ro && (
        <div className="flex flex-wrap gap-2 mt-4">
          <button
            type="button"
            className={btnKedua}
            onClick={() => setDaftar([...daftar, { id: undefined, hari: 1, mulai: '13:00', selesai: '14:00' }])}
          >
            <Plus size={16} aria-hidden /> Tambah pertemuan
          </button>
          <button
            type="button"
            className={btnUtama}
            disabled={pending}
            onClick={() => start(async () => p.lapor(await simpanPola(p.institusiId, p.jenjangId, daftar), 'Hari & jam disimpan.'))}
          >
            {pending ? 'Menyimpan…' : 'Simpan hari & jam'}
          </button>
        </div>
      )}
    </section>
  )
}

// ---------- Daftar mapel ----------
function DaftarMapelCard(p: Props & { isi: IsiJadwal; jenjangId: number; lapor: Lapor }) {
  const awal = p.isi.mapel.filter((m) => m.jenjangId === p.jenjangId)
  const keDaftar = (a: typeof awal) => a.map((m) => ({ id: m.id as number | undefined, nama: m.nama, grup: m.grup, pengajarId: m.pengajarId }))
  const [daftar, setDaftar] = useState(() => keDaftar(awal))
  const [sumber, setSumber] = useState(p.isi.mapel)
  if (sumber !== p.isi.mapel) {
    setSumber(p.isi.mapel)
    setDaftar(keDaftar(awal))
  }
  const [pending, start] = useTransition()
  const ro = !p.bolehEdit
  const ubah = (i: number, v: Partial<(typeof daftar)[number]>) => setDaftar(daftar.map((d, x) => (x === i ? { ...d, ...v } : d)))
  const pindah = (i: number, arah: -1 | 1) => {
    const j = i + arah
    if (j < 0 || j >= daftar.length) return
    const b = [...daftar]
    ;[b[i], b[j]] = [b[j], b[i]]
    setDaftar(b)
  }
  return (
    <section className="qa-card p-5" aria-labelledby="judul-mapel">
      <h2 id="judul-mapel" className="font-display text-lg text-ink-900">
        Daftar mapel
      </h2>
      <p className="text-sm text-ink-500 mb-3">Urutan di sini = urutan giliran. Grup opsional (mis. IPA untuk Kimia/Fisika/Biologi).</p>
      <ul className="space-y-3">
        {daftar.map((d, i) => (
          <li key={d.id ?? `b${i}`} className="grid gap-2 sm:grid-cols-[1.4fr_0.8fr_1.4fr_auto] items-end border-b border-line pb-3 sm:border-0 sm:pb-0">
            <label className="text-xs text-ink-500">
              Mapel
              <input className={`${inputCls} mt-1`} disabled={ro} value={d.nama} onChange={(e) => ubah(i, { nama: e.target.value })} />
            </label>
            <label className="text-xs text-ink-500">
              Grup
              <input className={`${inputCls} mt-1`} disabled={ro} value={d.grup} onChange={(e) => ubah(i, { grup: e.target.value })} />
            </label>
            <label className="text-xs text-ink-500">
              Pengajar bawaan
              <select
                className={`${inputCls} mt-1`}
                disabled={ro}
                value={d.pengajarId ?? ''}
                onChange={(e) => ubah(i, { pengajarId: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">— Belum ada —</option>
                {p.pengajar.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nama}
                  </option>
                ))}
              </select>
            </label>
            {!ro && (
              <div className="flex">
                <button type="button" className="w-11 h-11 rounded-lg hover:bg-cream-200" onClick={() => pindah(i, -1)} aria-label={`Naikkan ${d.nama}`}>
                  ↑
                </button>
                <button type="button" className="w-11 h-11 rounded-lg hover:bg-cream-200" onClick={() => pindah(i, 1)} aria-label={`Turunkan ${d.nama}`}>
                  ↓
                </button>
                <button
                  type="button"
                  className="w-11 h-11 rounded-lg text-error-500 hover:bg-error-50"
                  onClick={() => setDaftar(daftar.filter((_, x) => x !== i))}
                  aria-label={`Hapus ${d.nama}`}
                >
                  ×
                </button>
              </div>
            )}
          </li>
        ))}
        {!daftar.length && <li className="text-sm text-ink-500">Belum ada mapel.</li>}
      </ul>
      {!ro && (
        <div className="flex flex-wrap gap-2 mt-4">
          <button type="button" className={btnKedua} onClick={() => setDaftar([...daftar, { id: undefined, nama: '', grup: '', pengajarId: null }])}>
            <Plus size={16} aria-hidden /> Tambah mapel
          </button>
          <button
            type="button"
            className={btnUtama}
            disabled={pending}
            onClick={() => {
              const hilang = awal.filter((m) => !daftar.some((d) => d.id === m.id))
              if (hilang.length && !confirm(`Hapus ${hilang.map((m) => m.nama).join(', ')}? Giliran yang memakai mapel ini jadi kosong.`)) return
              start(async () => p.lapor(await simpanDaftarMapel(p.institusiId, p.jenjangId, daftar), 'Daftar mapel disimpan.'))
            }}
          >
            {pending ? 'Menyimpan…' : 'Simpan mapel'}
          </button>
        </div>
      )}
    </section>
  )
}

// ---------- Giliran per minggu ----------
function RotasiCard(p: Props & { isi: IsiJadwal; jenjangId: number; lapor: Lapor }) {
  const { ubah } = useUbahUrl()
  const pola = p.isi.pola.filter((x) => x.jenjangId === p.jenjangId)
  const mapel = p.isi.mapel.filter((m) => m.jenjangId === p.jenjangId)
  const mapelMap = useMemo(() => new Map(mapel.map((m) => [m.id, m])), [mapel])
  const pengajarMap = useMemo(() => new Map(p.pengajar.map((x) => [x.id, x])), [p.pengajar])
  const [isi, setIsi] = useState(() => p.pertemuan.filter((x) => x.jenjangId === p.jenjangId))
  const [sumber, setSumber] = useState(p.pertemuan)
  if (sumber !== p.pertemuan) {
    setSumber(p.pertemuan)
    setIsi(p.pertemuan.filter((x) => x.jenjangId === p.jenjangId))
  }
  const [pending, start] = useTransition()
  const W = p.pengaturan.mingguPerSemester
  const ro = !p.bolehEdit
  const mingguKini = p.posisi && p.posisi.semester === p.semester ? p.posisi.minggu : null
  const tampil = hitungTampil(isi, mapel.map((m) => m.id))
  const terisi = isi.filter((x) => x.mapelId).length
  const total = W * pola.length
  const mulaiSem = p.semester === 1 ? p.isi.info.mulai_sem1 : p.isi.info.mulai_sem2

  const ambil = (polaId: number, minggu: number) => isi.find((x) => x.polaId === polaId && x.minggu === minggu)
  const setSatu = (polaId: number, minggu: number, mapelId: number | null, pengajarId: number | null) => {
    const lama = ambil(polaId, minggu)
    const baru: Pertemuan = { id: lama?.id ?? -1, polaId, jenjangId: p.jenjangId, semester: p.semester, minggu, mapelId, pengajarId }
    setIsi([...isi.filter((x) => !(x.polaId === polaId && x.minggu === minggu)), ...(mapelId || pengajarId ? [baru] : [])])
    start(async () => p.lapor(await simpanPertemuan(p.institusiId, { polaId, semester: p.semester, minggu, mapelId, pengajarId })))
  }
  const rotasi = () => {
    if (terisi && !confirm(`Ganti semua giliran semester ${p.semester} jenjang ini dengan saran rotasi otomatis?`)) return
    start(async () => {
      const r = await terapkanRotasi(p.institusiId, p.jenjangId, p.semester)
      p.lapor(r, r.ok ? `Saran rotasi diterapkan: ${r.jumlah} pertemuan. Semua tetap bisa diubah.` : undefined)
    })
  }
  const kosongkan = () => {
    if (!confirm(`Kosongkan semua giliran semester ${p.semester} jenjang ini?`)) return
    start(async () => p.lapor(await kosongkanPertemuan(p.institusiId, p.jenjangId, p.semester), 'Giliran dikosongkan.'))
  }

  return (
    <section className="qa-card p-5" aria-labelledby="judul-rotasi">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 id="judul-rotasi" className="font-display text-lg text-ink-900">
            Giliran mapel per pertemuan
          </h2>
          <p className="text-sm text-ink-500">
            {terisi}/{total} pertemuan terisi · {W} minggu
            {mulaiSem ? ` · mulai ${new Date(mulaiSem + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}
          </p>
          {!mulaiSem && (
            <p className="text-xs text-copper-600 mt-1">
              Tanggal mulai semester belum diisi (atur di “Judul & semester” halaman jadwal), jadi “minggu ini” belum bisa ditandai.
            </p>
          )}
        </div>
        <div className="w-44">
          <TabPil
            label="Semester"
            opsi={[
              { value: 1, label: 'Semester 1' },
              { value: 2, label: 'Semester 2' },
            ]}
            value={p.semester}
            onChange={(v) => ubah({ s: String(v) })}
            kecil
          />
        </div>
      </div>

      {!ro && (
        <div className="flex flex-wrap gap-2 mb-4">
          <button type="button" className={btnUtama} disabled={pending || !mapel.length || !pola.length} onClick={rotasi}>
            <Sparkles size={16} aria-hidden /> Saran rotasi otomatis
          </button>
          {terisi > 0 && (
            <button type="button" className={btnKedua} disabled={pending} onClick={kosongkan}>
              Kosongkan
            </button>
          )}
          {pending && <span className="text-xs text-ink-500 self-center">Menyimpan…</span>}
        </div>
      )}

      <div className="mb-4">
        <h3 className="text-sm font-medium text-ink-900 mb-2">Ringkasan tampil semester ini</h3>
        <ul className="flex flex-wrap gap-2">
          {mapel.map((m) => {
            const c = tampil.get(m.id) ?? 0
            return (
              <li key={m.id} className={`text-xs rounded-full px-3 py-1.5 border ${c ? 'border-line bg-cream-100 text-ink-900' : 'border-copper-500/50 bg-[#fbf1d9] text-ink-900'}`}>
                {m.grup ? `${m.grup} · ` : ''}
                {m.nama}: <b>{c}×</b>
              </li>
            )
          })}
        </ul>
      </div>

      {p.bentrok.length > 0 && (
        <div className="mb-4">
          <KotakPesan jenis="peringatan">
            <p className="font-medium">Pengajar bentrok (tidak memblokir):</p>
            <ul className="list-disc pl-5">
              {p.bentrok.slice(0, 6).map((b, i) => (
                <li key={i}>
                  <b>{pengajarMap.get(b.pengajarId)?.nama}</b> hari {namaHari(b.hari)}: {b.a} ↔ {b.b}
                </li>
              ))}
            </ul>
          </KotakPesan>
        </div>
      )}

      {!pola.length ? (
        <p className="text-sm text-ink-500">Atur dulu hari & jam pertemuan.</p>
      ) : (
        <ol className="space-y-2">
          {Array.from({ length: W }, (_, k) => k + 1).map((w) => (
            <li
              key={w}
              className={`grid gap-2 rounded-xl border p-3 ${w === mingguKini ? 'border-forest-600 bg-[#e1efe6]/50' : 'border-line'}`}
              style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, 230px), 1fr))` }}
            >
              <div className="text-sm font-medium text-ink-900 flex items-center gap-2" style={{ gridColumn: '1 / -1' }}>
                Minggu ke-{w}
                {w === mingguKini && <span className="qj-sekarang">Minggu ini</span>}
              </div>
              {pola.map((pl) => {
                const x = ambil(pl.id, w)
                const m = x?.mapelId ? mapelMap.get(x.mapelId) : undefined
                const pjEf = x?.pengajarId ?? m?.pengajarId ?? null
                const warna = pjEf ? warnaDari(pengajarMap.get(pjEf)?.warna) : null
                return (
                  <div key={pl.id} className="rounded-lg p-2" style={warna ? { background: warna.bg, boxShadow: `inset 4px 0 0 ${warna.garis}` } : { background: 'var(--color-cream-100)' }}>
                    <div className="text-xs text-ink-500 mb-1">
                      {namaHari(pl.hari)} {rentangJam(pl.mulai, pl.selesai)}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label={`Mapel minggu ${w}, ${namaHari(pl.hari)}`}
                        className={inputCls}
                        disabled={ro}
                        value={x?.mapelId ?? ''}
                        onChange={(e) => setSatu(pl.id, w, e.target.value ? Number(e.target.value) : null, x?.pengajarId ?? null)}
                      >
                        <option value="">— Mapel —</option>
                        {mapel.map((mm) => (
                          <option key={mm.id} value={mm.id}>
                            {mm.nama}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={`Pengajar minggu ${w}, ${namaHari(pl.hari)}`}
                        className={inputCls}
                        disabled={ro}
                        value={x?.pengajarId ?? ''}
                        onChange={(e) => setSatu(pl.id, w, x?.mapelId ?? null, e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">{m?.pengajarId ? `Ikut mapel (${pengajarMap.get(m.pengajarId)?.nama ?? '—'})` : '— Pengajar —'}</option>
                        {p.pengajar.map((pj) => (
                          <option key={pj.id} value={pj.id}>
                            {pj.nama}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )
              })}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
