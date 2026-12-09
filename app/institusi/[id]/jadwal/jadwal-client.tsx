'use client'

// ============================================================
// FILE: app/institusi/[id]/jadwal/jadwal-client.tsx
//
// Tampilan jadwal madrasah:
//  - ≥769px : tabel (kolom kiri & header hari sticky, sel berwarna pengajar)
//  - ≤768px : agenda per hari (pil hari, geser kiri/kanan pindah hari,
//             kartu sesi dengan rel waktu + penanda "Sekarang")
// Edit (bila punya hak) lewat LembarBawah: sel, baris jam, jenjang, info.
// ============================================================

import { useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarPlus, Copy, Layers, Pencil, Plus, Printer, UserRoundCheck } from 'lucide-react'
import PageHeader from '@/app/components/shell/page-header'
import LembarBawah from '@/app/components/shell/lembar-bawah'
import TabPil from '@/app/components/shell/tab-pil'
import {
  HARI,
  KELOMPOK,
  TIPE_SLOT,
  agendaHari,
  cekPertemuan,
  hariDariTanggal,
  keMenit,
  labelDurasi,
  labelJam,
  labelTanggal,
  namaHari,
  rentangJam,
  hariIso,
  susunTabel,
  tambahHari,
  tanggalHariDiMinggu,
  warnaBerikut,
  warnaDari,
  type Badal,
  type Kelompok,
  type Pengajar,
  type Pertemuan,
  type SelTabel,
  type Slot,
  type TipeSlot,
} from '@/lib/jadwal/inti'
import type { IsiJadwal, BentrokTampil, RingkasJadwal } from '@/lib/jadwal/server'
import Pemilih, { KotakPesan, btnBahaya, btnKedua, btnUtama, inputCls, useSekarang } from './pemilih'
import TabelJadwal, { KeteranganPengajar, NamaPengajar, TandaBadal } from './tabel-jadwal'
import {
  buatJadwal,
  hapusBadal,
  hapusJadwal,
  hapusSlot,
  simpanBadal,
  simpanInfoJadwal,
  simpanJenjang,
  simpanPengajar,
  simpanSel,
  simpanSlot,
} from './actions'

type Props = {
  institusiId: number
  bolehEdit: boolean
  isAdmin: boolean
  ta: string
  kelompok: Kelompok
  taList: string[]
  isi: IsiJadwal | null
  pengajar: Pengajar[]
  pertemuanIni: Pertemuan[]
  posisi: { semester: 1 | 2; minggu: number } | null
  bentrok: BentrokTampil[]
  sumberSalin: RingkasJadwal[]
  pertemuanPerMinggu: number
  /** Hari ini (WIB), YYYY-MM-DD. */
  hariIni: string
  /** Badal minggu berjalan untuk jadwal ini. */
  badal: Badal[]
  /** false = tabel badal belum dibuat di database. */
  badalSiap: boolean
}

type TargetSel = Pick<
  SelTabel,
  'slotId' | 'hari' | 'jenjangId' | 'jenis' | 'teks' | 'pengajarId' | 'manual' | 'selId' | 'pertemuanId' | 'badal'
>

type Edit =
  | { jenis: 'sel'; sel: TargetSel }
  | { jenis: 'slot'; slot: Slot | null }
  | { jenis: 'badal'; sel: TargetSel }
  | { jenis: 'jenjang' }
  | { jenis: 'info' }
  | null

export default function JadwalClient(p: Props) {
  const labelKel = KELOMPOK.find((k) => k.value === p.kelompok)?.label ?? ''
  const [pesan, setPesan] = useState<{ jenis: 'peringatan' | 'error' | 'info'; teks: string[] } | null>(null)
  const [edit, setEdit] = useState<Edit>(null)

  if (!p.isi) {
    return (
      <div>
        <PageHeader eyebrow="Jadwal" title="Jadwal madrasah" subtitle={`Tahun ajaran ${p.ta} · ${labelKel}`} />
        <Pemilih kelompok={p.kelompok} ta={p.ta} taList={p.taList} />
        <JadwalKosong {...p} labelKel={labelKel} />
      </div>
    )
  }
  return <JadwalAda {...p} isi={p.isi} labelKel={labelKel} pesan={pesan} setPesan={setPesan} edit={edit} setEdit={setEdit} />
}

// ============================================================
// Belum ada jadwal → buat dari isian awal / salin
// ============================================================
function JadwalKosong(p: Props & { labelKel: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  const [sumber, setSumber] = useState<number | ''>(p.sumberSalin[0]?.id ?? '')
  const jalankan = (salinDariId: number | null) =>
    start(async () => {
      setError('')
      const r = await buatJadwal(p.institusiId, { tahunAjaran: p.ta, kelompok: p.kelompok, salinDariId })
      if (!r.ok) setError(r.error)
      else router.refresh()
    })
  return (
    <div className="qa-card p-6 max-w-2xl qa-rise">
      <h2 className="font-display text-xl text-ink-900 mb-1">
        Belum ada jadwal {p.labelKel} {p.ta}
      </h2>
      {p.bolehEdit ? (
        <>
          <p className="text-sm text-ink-500 mb-5 leading-relaxed">
            Mulai dari isian awal (baris jam, jenjang Wustha 1, Wustha 2, Ulya, dan daftar mapel umum). Semuanya bisa
            diubah. Sel per jenjang dibiarkan kosong untuk diisi admin.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnUtama} disabled={pending} onClick={() => jalankan(null)}>
              <CalendarPlus size={16} aria-hidden /> Buat dari isian awal
            </button>
          </div>
          {p.sumberSalin.length > 0 && (
            <div className="mt-6 pt-5 border-t border-line">
              <div className="text-sm font-medium text-ink-900 mb-2">Atau salin dari jadwal lain</div>
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  aria-label="Jadwal sumber"
                  className={`${inputCls} sm:w-64`}
                  value={sumber}
                  onChange={(e) => setSumber(e.target.value ? Number(e.target.value) : '')}
                >
                  {p.sumberSalin.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tahun_ajaran} · {KELOMPOK.find((k) => k.value === s.kelompok)?.label}
                    </option>
                  ))}
                </select>
                <button type="button" className={btnKedua} disabled={pending || !sumber} onClick={() => jalankan(Number(sumber))}>
                  <Copy size={16} aria-hidden /> Salin dari tahun lalu
                </button>
              </div>
              <p className="text-xs text-ink-500 mt-2">
                Yang disalin: jam, jenjang, isi sel, pengajar, mapel, pola mapel umum, PIC, ekskul & catatan. Giliran mapel
                per minggu tidak ikut.
              </p>
            </div>
          )}
          {pending && <p className="text-sm text-ink-500 mt-4">Menyiapkan jadwal…</p>}
          {error && (
            <div className="mt-4">
              <KotakPesan jenis="error">{error}</KotakPesan>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-500">Jadwal belum dibuat.</p>
      )}
    </div>
  )
}

// ============================================================
// Jadwal ada
// ============================================================
function JadwalAda(
  p: Props & {
    isi: IsiJadwal
    labelKel: string
    pesan: { jenis: 'peringatan' | 'error' | 'info'; teks: string[] } | null
    setPesan: (x: { jenis: 'peringatan' | 'error' | 'info'; teks: string[] } | null) => void
    edit: Edit
    setEdit: (e: Edit) => void
  }
) {
  const { isi } = p
  const sekarang = useSekarang()
  const pengajarMap = useMemo(() => new Map(p.pengajar.map((x) => [x.id, x])), [p.pengajar])
  const hariList = useMemo(() => {
    const s = new Set<number>()
    for (const sl of isi.slot) sl.hari.forEach((h) => s.add(h))
    const arr = Array.from(s).sort()
    return arr.length ? arr : [1, 2, 3, 4, 5, 6]
  }, [isi.slot])
  const data = useMemo(
    () => ({
      slot: isi.slot,
      jenjang: isi.jenjang,
      sel: isi.sel,
      pola: isi.pola,
      mapel: isi.mapel,
      pertemuanMingguIni: p.pertemuanIni,
      badal: p.badal,
    }),
    [isi, p.pertemuanIni, p.badal]
  )

  // Filter jenjang (desktop). 'semua' = semua jenjang.
  const [filterJenjang, setFilterJenjang] = useState<number | 'semua'>('semua')
  const jenjangTampil = filterJenjang === 'semua' ? isi.jenjang : isi.jenjang.filter((j) => j.id === filterJenjang)
  const baris = useMemo(() => susunTabel(data, hariList, jenjangTampil), [data, hariList, jenjangTampil])

  // Pengajar yang muncul di jadwal ini (untuk keterangan).
  const pengajarDipakai = useMemo(() => {
    const ids = new Set<number>()
    for (const s of isi.sel) if (s.pengajarId) ids.add(s.pengajarId)
    for (const m of isi.mapel) if (m.pengajarId) ids.add(m.pengajarId)
    for (const x of p.pertemuanIni) if (x.pengajarId) ids.add(x.pengajarId)
    return p.pengajar.filter((x) => ids.has(x.id))
  }, [isi, p.pengajar, p.pertemuanIni])

  const peringatanPertemuan = isi.jenjang
    .map((j) => ({ j, c: cekPertemuan(isi.pola.filter((x) => x.jenjangId === j.id).length, p.pertemuanPerMinggu) }))
    .filter((x) => !x.c.ok)
  const bentrokIni = p.bentrok.filter((b) => b.a.includes(p.labelKel) || b.b.includes(p.labelKel))

  const bukaSel = (s: TargetSel) =>
    p.bolehEdit && p.setEdit({ jenis: 'sel', sel: s })
  const slotEdit = p.edit?.jenis === 'slot' ? p.edit.slot : null

  return (
    <div>
      <PageHeader
        eyebrow={`Jadwal · ${p.labelKel}`}
        title={isi.info.judul || 'Jadwal madrasah'}
        subtitle={
          <>
            Tahun ajaran {isi.info.tahun_ajaran}
            {p.posisi ? ` · Semester ${p.posisi.semester}, minggu ke-${p.posisi.minggu}` : ''}
          </>
        }
        actions={
          <>
            <a
              href={`/cetak/jadwal?i=${p.institusiId}&j=${isi.info.id}`}
              target="_blank"
              rel="noopener"
              className={btnKedua}
            >
              <Printer size={16} aria-hidden /> Cetak / Unduh PDF
            </a>
            {p.bolehEdit && (
              <>
                <button type="button" className={btnKedua} onClick={() => p.setEdit({ jenis: 'slot', slot: null })}>
                  <Plus size={16} aria-hidden /> Tambah jam
                </button>
                <button type="button" className={btnKedua} onClick={() => p.setEdit({ jenis: 'jenjang' })}>
                  <Layers size={16} aria-hidden /> Atur jenjang
                </button>
                <button type="button" className={btnKedua} onClick={() => p.setEdit({ jenis: 'info' })}>
                  <Pencil size={16} aria-hidden /> Judul & semester
                </button>
              </>
            )}
          </>
        }
      />

      <Pemilih kelompok={p.kelompok} ta={p.ta} taList={p.taList}>
        <label className="text-xs text-ink-500 w-[calc(50%-6px)] sm:w-44 qj-lebar">
          Jenjang
          <select
            className={`${inputCls} mt-1`}
            value={filterJenjang}
            onChange={(e) => setFilterJenjang(e.target.value === 'semua' ? 'semua' : Number(e.target.value))}
          >
            <option value="semua">Semua jenjang</option>
            {isi.jenjang.map((j) => (
              <option key={j.id} value={j.id}>
                {j.nama}
              </option>
            ))}
          </select>
        </label>
      </Pemilih>

      <div aria-live="polite" className="space-y-2 mb-4 empty:hidden">
        {p.pesan && (
          <KotakPesan jenis={p.pesan.jenis}>
            <div className="flex items-start gap-3">
              <ul className="flex-1 space-y-1">
                {p.pesan.teks.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
              <button type="button" className="text-xs underline min-h-[44px] px-2" onClick={() => p.setPesan(null)}>
                Tutup
              </button>
            </div>
          </KotakPesan>
        )}
      </div>

      {(peringatanPertemuan.length > 0 || bentrokIni.length > 0) && (
        <div className="mb-5">
          <KotakPesan jenis="peringatan">
            <p className="font-medium mb-1">Perlu dicek (tidak memblokir):</p>
            <ul className="list-disc pl-5 space-y-0.5">
              {peringatanPertemuan.map(({ j, c }) => (
                <li key={j.id}>
                  Mapel umum {j.nama}: {c.pesan}{' '}
                  <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/mapel?k=${p.kelompok}&ta=${encodeURIComponent(p.ta)}&j=${j.id}`}>
                    Atur
                  </Link>
                </li>
              ))}
              {bentrokIni.slice(0, 8).map((b, i) => (
                <li key={i}>
                  <b>{pengajarMap.get(b.pengajarId)?.nama ?? 'Pengajar'}</b> bentrok hari {namaHari(b.hari)}: {b.a} ↔ {b.b}
                </li>
              ))}
              {bentrokIni.length > 8 && <li>…dan {bentrokIni.length - 8} bentrok lain.</li>}
            </ul>
          </KotakPesan>
        </div>
      )}

      {p.badal.length > 0 && (
        <p className="text-sm text-ink-700 mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="qj-badal">
            <b>Badal</b> {p.badal.length} sesi minggu ini
          </span>
          <span className="text-ink-500">
            Sel bertanda badal hanya berlaku di tanggalnya; jadwal tetap tidak berubah.
          </span>
          <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/badal`}>
            Riwayat badal
          </Link>
        </p>
      )}

      {/* Tablet & desktop */}
      <div className="qj-lebar">
        <div className="qj-wrap" tabIndex={0} aria-label="Tabel jadwal, geser untuk melihat hari lain">
          <TabelJadwal
            baris={baris}
            hariList={hariList}
            pengajar={pengajarMap}
            caption={`${isi.info.judul} — ${p.labelKel} ${isi.info.tahun_ajaran}`}
            onSel={p.bolehEdit ? bukaSel : undefined}
            onSlot={p.bolehEdit ? (slot) => p.setEdit({ jenis: 'slot', slot }) : undefined}
          />
        </div>
      </div>

      {/* HP */}
      <div className="qj-hp">
        <AgendaHP
          data={data}
          hariList={hariList}
          jenjang={isi.jenjang}
          pengajar={pengajarMap}
          sekarang={sekarang}
          bolehEdit={p.bolehEdit}
          onSel={bukaSel}
          onSlot={(slot) => p.setEdit({ jenis: 'slot', slot })}
        />
      </div>

      <BlokPendukung isi={isi} pengajar={pengajarDipakai} institusiId={p.institusiId} bolehEdit={p.bolehEdit} kelompok={p.kelompok} ta={p.ta} />

      {/* ---------- Lembar edit ---------- */}
      {p.edit?.jenis === 'sel' && (
        <EditSel
          key={`${p.edit.sel.slotId}-${p.edit.sel.hari}-${p.edit.sel.jenjangId}`}
          {...p}
          target={p.edit.sel}
          tutup={() => p.setEdit(null)}
        />
      )}
      {p.edit?.jenis === 'slot' && (
        <EditSlot key={slotEdit?.id ?? 'baru'} {...p} slot={slotEdit} hariList={hariList} tutup={() => p.setEdit(null)} />
      )}
      {p.edit?.jenis === 'badal' && (
        <EditBadal key={`badal-${p.edit.sel.selId ?? 'x'}-${p.edit.sel.pertemuanId ?? 'x'}`} {...p} target={p.edit.sel} tutup={() => p.setEdit(null)} />
      )}
      {p.edit?.jenis === 'jenjang' && <EditJenjang {...p} tutup={() => p.setEdit(null)} />}
      {p.edit?.jenis === 'info' && <EditInfo {...p} tutup={() => p.setEdit(null)} />}
    </div>
  )
}

// ============================================================
// Agenda per hari (HP)
// ============================================================
function AgendaHP({
  data,
  hariList,
  jenjang,
  pengajar,
  sekarang,
  bolehEdit,
  onSel,
  onSlot,
}: {
  data: Parameters<typeof agendaHari>[0]
  hariList: number[]
  jenjang: IsiJadwal['jenjang']
  pengajar: Map<number, Pengajar>
  sekarang: Date | null
  bolehEdit: boolean
  onSel: (s: TargetSel) => void
  onSlot: (s: Slot) => void
}) {
  const hariIni = sekarang ? hariDariTanggal(sekarang) : null
  const [pilihHari, setPilihHari] = useState<number | null>(null)
  const hari = pilihHari ?? (hariIni && hariList.includes(hariIni) ? hariIni : hariList[0])
  const [jenjangId, setJenjangId] = useState<number | null>(jenjang[0]?.id ?? null)
  const jId = jenjang.some((j) => j.id === jenjangId) ? jenjangId : jenjang[0]?.id ?? null
  const items = agendaHari(data, hari, jId)
  const menitKini = sekarang ? sekarang.getHours() * 60 + sekarang.getMinutes() : -1
  const sentuh = useRef<{ x: number; y: number } | null>(null)
  const geser = (arah: 1 | -1) => {
    const i = hariList.indexOf(hari)
    const n = hariList[i + arah]
    if (n) setPilihHari(n)
  }

  return (
    <div>
      <TabPil
        label="Hari"
        kecil
        opsi={hariList.map((h) => ({
          value: h,
          label: HARI.find((x) => x.n === h)?.pendek ?? h,
          labelSr: `${namaHari(h)}${h === hariIni ? ' (hari ini)' : ''}`,
          tanda: h === hariIni,
        }))}
        value={hari}
        onChange={(v) => setPilihHari(v)}
        className="mb-3"
      />
      {jenjang.length > 1 && (
        <div className="qj-geser mb-2" role="tablist" aria-label="Jenjang">
          {jenjang.map((j) => (
            <button
              key={j.id}
              type="button"
              role="tab"
              aria-selected={j.id === jId}
              className="qj-chip"
              onClick={() => setJenjangId(j.id)}
            >
              {j.nama}
            </button>
          ))}
        </div>
      )}
      <h2 className="font-display text-lg text-ink-900 mb-1" aria-live="polite">
        {namaHari(hari)}
        {hari === hariIni && <span className="text-sm text-ink-500 font-sans"> · hari ini</span>}
      </h2>
      <p className="text-xs text-ink-500 mb-2">Geser kiri/kanan untuk pindah hari.</p>
      <ol
        key={`${hari}-${jId}`}
        className="qj-agenda qj-masuk"
        onTouchStart={(e) => (sentuh.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          const s = sentuh.current
          sentuh.current = null
          if (!s) return
          const dx = e.changedTouches[0].clientX - s.x
          const dy = e.changedTouches[0].clientY - s.y
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) geser(dx < 0 ? 1 : -1)
        }}
      >
        {items.length === 0 && <li className="text-sm text-ink-500 py-6 text-center">Tidak ada kegiatan di hari ini.</li>}
        {items.map((it) => {
          const pj = it.isi.pengajarId ? pengajar.get(it.isi.pengajarId) : undefined
          const w = pj ? warnaDari(pj.warna) : null
          const kini = hari === hariIni && menitKini >= it.mulai && menitKini < it.selesai
          const ist = it.isi.jenis === 'istirahat'
          const bersama = it.isi.jenis === 'bersama' || ist
          const judul =
            it.isi.teks ||
            (it.isi.jenis === 'kosong' ? 'Belum diisi' : TIPE_SLOT.find((t) => t.value === it.slot.tipe)?.label ?? '')
          const isiKartu = (
            <>
              <span className="flex items-start justify-between gap-2">
                <span className={`font-medium ${it.isi.jenis === 'kosong' ? 'text-ink-400' : ''}`}>{judul}</span>
                {kini && (
                  <span className="qj-sekarang">
                    <span aria-hidden>●</span> Sekarang
                  </span>
                )}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                {pj && (it.isi.badal ? <s className="qj-dicoret"><NamaPengajar p={pj} /></s> : <NamaPengajar p={pj} />)}
                {it.isi.badal && <TandaBadal pengganti={pengajar.get(it.isi.badal.penggantiId)} />}
                <span>{labelDurasi(it.slot.mulai, it.slot.selesai)}</span>
                {bersama && !ist && <span>Semua jenjang</span>}
              </span>
            </>
          )
          const gaya = {
            borderLeftColor: w?.garis ?? (ist ? 'var(--color-line-strong)' : 'var(--color-line)'),
            background: w && !ist ? w.bg : undefined,
          }
          const kelas = `qj-kartu ${kini ? 'qj-kartu--sekarang' : ''} ${ist ? 'qj-kartu--istirahat' : ''}`
          const target = {
            slotId: it.slot.id,
            hari,
            jenjangId: bersama || it.slot.tipe !== 'per_jenjang' ? null : jId,
            jenis: it.isi.jenis,
            teks: it.isi.teks,
            pengajarId: it.isi.pengajarId,
            manual: it.isi.manual,
            selId: it.isi.selId,
            pertemuanId: it.isi.pertemuanId,
            badal: it.isi.badal,
          }
          return (
            <li key={it.slot.id} className="qj-agenda__item">
              <div className="qj-agenda__jam">
                {bolehEdit ? (
                  <button
                    type="button"
                    className="min-h-[44px] -mt-3 pt-3 text-right"
                    onClick={() => onSlot(it.slot)}
                    aria-label={`Ubah baris jam ${rentangJam(it.slot.mulai, it.slot.selesai)}`}
                  >
                    {labelJam(it.mulai)}
                    <small>{labelJam(it.selesai)}</small>
                  </button>
                ) : (
                  <>
                    {labelJam(it.mulai)}
                    <small>{labelJam(it.selesai)}</small>
                  </>
                )}
              </div>
              <div className="qj-agenda__rel" aria-hidden>
                <span className="qj-agenda__dot" style={{ background: w?.titik ?? (kini ? 'var(--color-qa-green)' : 'var(--color-line-strong)') }} />
              </div>
              {bolehEdit ? (
                <button
                  type="button"
                  className={kelas}
                  style={gaya}
                  onClick={() => onSel(target)}
                  aria-label={`Ubah ${rentangJam(it.slot.mulai, it.slot.selesai)}: ${judul}${pj ? `, ${pj.nama}` : ''}`}
                >
                  {isiKartu}
                </button>
              ) : (
                <div className={kelas} style={gaya} tabIndex={0}>
                  <span className="sr-only">{rentangJam(it.slot.mulai, it.slot.selesai)}: </span>
                  {isiKartu}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// ============================================================
// Blok pendukung (baca)
// ============================================================
function BlokPendukung({
  isi,
  pengajar,
  institusiId,
  bolehEdit,
  kelompok,
  ta,
}: {
  isi: IsiJadwal
  pengajar: Pengajar[]
  institusiId: number
  bolehEdit: boolean
  kelompok: Kelompok
  ta: string
}) {
  const linkInfo = `/institusi/${institusiId}/jadwal/info?k=${kelompok}&ta=${encodeURIComponent(ta)}`
  const blok = [
    { key: 'pengajar', judul: 'Keterangan pengajar', isi: <KeteranganPengajar daftar={pengajar} /> },
    {
      key: 'pic',
      judul: 'PIC Madrasah',
      isi: isi.info.pic.length ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {isi.info.pic.map((x, i) => (
            <div key={i} className="contents">
              <dt className="text-ink-500">{x.peran}</dt>
              <dd className="text-ink-900">{x.nama || '—'}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-ink-500">Belum diisi.</p>
      ),
    },
    {
      key: 'ekskul',
      judul: 'Jadwal ekskul',
      isi: isi.info.ekskul.length ? (
        <ul className="space-y-2 text-sm">
          {isi.info.ekskul.map((e, i) => (
            <li key={i}>
              <span className="font-medium text-ink-900">{e.nama}</span>
              <span className="block text-xs text-ink-500">
                {[e.hari, e.jam, e.pengajar].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-500">Belum diisi.</p>
      ),
    },
    {
      key: 'nb',
      judul: 'NB / Catatan',
      isi: isi.info.catatan.length ? (
        <ol className="list-decimal pl-5 space-y-1 text-sm text-ink-900">
          {isi.info.catatan.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-ink-500">Belum ada catatan.</p>
      ),
    },
  ]
  return (
    <section className="mt-8" aria-label="Keterangan jadwal">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-display text-xl text-ink-900">Keterangan</h2>
        {bolehEdit && (
          <Link href={linkInfo} className="text-sm text-forest-700 underline min-h-[44px] inline-flex items-center">
            Ubah PIC, ekskul & catatan
          </Link>
        )}
      </div>
      <div className="qj-lebar grid gap-4 lg:grid-cols-2">
        {blok.map((b, i) => (
          <div key={b.key} className={`qa-card p-5 qa-rise ${b.key === 'pengajar' ? 'lg:col-span-2' : ''}`} style={{ ['--i' as string]: i }}>
            <h3 className="font-medium text-ink-900 mb-3">{b.judul}</h3>
            {b.isi}
          </div>
        ))}
      </div>
      <div className="qj-hp space-y-2">
        {blok.map((b) => (
          <details key={b.key} className="qj-akordeon">
            <summary>{b.judul}</summary>
            <div className="px-4 pb-4">{b.isi}</div>
          </details>
        ))}
      </div>
    </section>
  )
}

// ============================================================
// Lembar: edit sel
// ============================================================
type PropsLembar = Props & {
  isi: IsiJadwal
  labelKel: string
  setPesan: (x: { jenis: 'peringatan' | 'error' | 'info'; teks: string[] } | null) => void
  setEdit: (e: Edit) => void
  tutup: () => void
}

const PENGAJAR_LAIN = -1

export function PilihPengajar({
  value,
  onChange,
  pengajar,
  bolehTambah,
  namaLain,
  setNamaLain,
  id,
}: {
  value: number | null
  onChange: (v: number | null) => void
  pengajar: Pengajar[]
  bolehTambah: boolean
  namaLain: string
  setNamaLain: (s: string) => void
  id?: string
}) {
  const w = value && value > 0 ? warnaDari(pengajar.find((x) => x.id === value)?.warna) : null
  return (
    <div>
      <div className="relative">
        {w && <i className="qj-titik absolute left-3 top-1/2 -translate-y-1/2" style={{ background: w.titik }} aria-hidden />}
        <select
          id={id}
          className={`${inputCls} ${w ? 'pl-8' : ''}`}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">— Tanpa pengajar —</option>
          {pengajar.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nama}
              {x.mapel ? ` (${x.mapel})` : ''}
              {x.userId ? '' : ' · pengajar lain'}
            </option>
          ))}
          {bolehTambah && <option value={PENGAJAR_LAIN}>+ Pengajar lain (tulis nama)…</option>}
        </select>
      </div>
      {value === PENGAJAR_LAIN && (
        <input
          className={`${inputCls} mt-2`}
          placeholder="Nama pengajar lain"
          value={namaLain}
          onChange={(e) => setNamaLain(e.target.value)}
          aria-label="Nama pengajar lain"
        />
      )}
    </div>
  )
}

/** Simpan "pengajar lain" baru bila dipilih; kembalikan id pengajar final. */
export async function pastikanPengajar(institusiId: number, value: number | null, namaLain: string, pengajar: Pengajar[]) {
  if (value !== PENGAJAR_LAIN) return { ok: true as const, id: value }
  if (!namaLain.trim()) return { ok: false as const, error: 'Tulis nama pengajar lain.' }
  const r = await simpanPengajar(institusiId, { nama: namaLain, warna: warnaBerikut(pengajar.map((x) => x.warna)), mapel: '' })
  if (!r.ok) return { ok: false as const, error: r.error }
  return { ok: true as const, id: r.id ?? null }
}

function EditSel(p: PropsLembar & { target: TargetSel }) {
  const t = p.target
  const slot = p.isi.slot.find((s) => s.id === t.slotId)!
  const jenjang = t.jenjangId ? p.isi.jenjang.find((j) => j.id === t.jenjangId) : null
  const perJenjang = slot.tipe === 'per_jenjang'
  const dariPola = t.jenis === 'mapel_umum'
  const [kegiatan, setKegiatan] = useState(dariPola ? '' : t.teks)
  const [pengajarId, setPengajarId] = useState<number | null>(dariPola ? null : t.pengajarId)
  const [namaLain, setNamaLain] = useState('')
  const [lingkup, setLingkup] = useState<'jenjang' | 'semua'>(t.jenjangId ? 'jenjang' : 'semua')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const simpan = (kosongkan = false) =>
    start(async () => {
      setError('')
      const pj = kosongkan ? { ok: true as const, id: null } : await pastikanPengajar(p.institusiId, pengajarId, namaLain, p.pengajar)
      if (!pj.ok) return setError(pj.error)
      let keg = kosongkan ? '' : kegiatan.trim()
      // Isi sama dengan bawaan slot & tanpa pengajar → hapus timpaan.
      if (!perJenjang && keg === slot.judul && !pj.id) keg = ''
      const jenjangId = perJenjang && lingkup === 'jenjang' ? t.jenjangId : null
      const r = await simpanSel(p.institusiId, { slotId: slot.id, hari: t.hari, jenjangId, kegiatan: keg, pengajarId: pj.id })
      if (!r.ok) return setError(r.error)
      // Pindah dari "per jenjang" ke "semua": hapus isi jenjang lama supaya tidak tersisa.
      if (perJenjang && lingkup === 'semua' && t.jenjangId && t.manual) {
        await simpanSel(p.institusiId, { slotId: slot.id, hari: t.hari, jenjangId: t.jenjangId, kegiatan: '', pengajarId: null })
      }
      p.setPesan(r.peringatan?.length ? { jenis: 'peringatan', teks: r.peringatan } : null)
      p.tutup()
    })

  return (
    <LembarBawah
      buka
      tutup={p.tutup}
      judul={`${namaHari(t.hari)}, ${rentangJam(slot.mulai, slot.selesai)}`}
      subjudul={
        perJenjang
          ? lingkup === 'jenjang' && jenjang
            ? `${jenjang.nama}${jenjang.kelas ? ` · ${jenjang.kelas}` : ''}`
            : 'Semua jenjang (sel digabung)'
          : `${TIPE_SLOT.find((x) => x.value === slot.tipe)?.label} · semua jenjang`
      }
      aksi={
        <>
          {(t.manual || dariPola) && (
            <button type="button" className={btnKedua} disabled={pending} onClick={() => simpan(true)}>
              {perJenjang ? 'Kosongkan' : 'Kembali ke bawaan'}
            </button>
          )}
          <button type="button" className={btnUtama} disabled={pending} onClick={() => simpan()}>
            {pending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {dariPola && (
          <KotakPesan jenis="info">
            Sel ini terisi otomatis dari <b>Mapel umum</b> ({t.teks}). Giliran mapel per minggu diatur di{' '}
            <Link className="underline" href={`/institusi/${p.institusiId}/jadwal/mapel?k=${p.kelompok}&ta=${encodeURIComponent(p.ta)}`}>
              menu Mapel umum
            </Link>
            . Mengisi di bawah akan menimpanya untuk hari ini.
          </KotakPesan>
        )}
        {perJenjang && t.jenjangId && (
          <fieldset>
            <legend className="text-xs text-ink-500 mb-1.5">Berlaku untuk</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['jenjang', 'semua'] as const).map((v) => (
                <label
                  key={v}
                  className={`flex items-center gap-2 min-h-[44px] px-3 rounded-lg border cursor-pointer text-sm ${
                    lingkup === v ? 'border-forest-700 bg-cream-100' : 'border-line'
                  }`}
                >
                  <input type="radio" name="lingkup" checked={lingkup === v} onChange={() => setLingkup(v)} />
                  {v === 'jenjang' ? `Hanya ${jenjang?.nama ?? 'jenjang ini'}` : 'Semua jenjang'}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="block text-xs text-ink-500">
          Kegiatan / mapel
          <input
            className={`${inputCls} mt-1`}
            value={kegiatan}
            onChange={(e) => setKegiatan(e.target.value)}
            placeholder={perJenjang ? 'Contoh: Tahsin' : slot.judul || 'Nama kegiatan'}
            maxLength={160}
          />
          {!perJenjang && slot.judul && (
            <span className="block mt-1">Bawaan baris ini: “{slot.judul}”. Ubah hanya bila hari ini berbeda.</span>
          )}
        </label>
        <label className="block text-xs text-ink-500" htmlFor="sel-pengajar">
          Pengajar
        </label>
        <div className="-mt-3">
          <PilihPengajar
            id="sel-pengajar"
            value={pengajarId}
            onChange={setPengajarId}
            pengajar={p.pengajar}
            bolehTambah={p.bolehEdit}
            namaLain={namaLain}
            setNamaLain={setNamaLain}
          />
        </div>
        {error && <KotakPesan jenis="error">{error}</KotakPesan>}
        {p.badalSiap && t.pengajarId && (t.selId || t.pertemuanId) && (
          <div className="rounded-xl border border-line bg-cream-100 px-4 py-3">
            <p className="text-sm font-medium text-ink-900">Pengajar berhalangan?</p>
            <p className="text-xs text-ink-500 mt-0.5">
              Catat <b>badal</b> (guru pengganti) untuk satu tanggal saja. Jadwal tetap di atas tidak berubah.
            </p>
            {t.badal && (
              <p className="text-xs text-ink-700 mt-1.5">
                Minggu ini ({labelTanggal(t.badal.tanggal)}) dibadal oleh{' '}
                <b>{p.pengajar.find((x) => x.id === t.badal!.penggantiId)?.nama ?? 'pengganti'}</b>.
              </p>
            )}
            <button
              type="button"
              className={`${btnKedua} mt-2`}
              onClick={() => p.setEdit({ jenis: 'badal', sel: t })}
            >
              <UserRoundCheck size={16} aria-hidden /> {t.badal ? 'Ubah / batalkan badal' : 'Catat badal'}
            </button>
          </div>
        )}
      </div>
    </LembarBawah>
  )
}

// ============================================================
// Lembar: badal (guru pengganti sementara)
// ============================================================
function EditBadal(p: PropsLembar & { target: TargetSel }) {
  const t = p.target
  const mapelUmum = !t.selId && !!t.pertemuanId
  const slot = p.isi.slot.find((s) => s.id === t.slotId)
  const jenjang = t.jenjangId ? p.isi.jenjang.find((j) => j.id === t.jenjangId) : null
  const asli = p.pengajar.find((x) => x.id === t.pengajarId)
  // Tanggal bawaan: badal yang ada, atau hari ini/berikutnya yang jatuh di hari sel ini.
  const diMingguIni = tanggalHariDiMinggu(p.hariIni, t.hari)
  const bawaan = t.badal?.tanggal ?? (mapelUmum || diMingguIni >= p.hariIni ? diMingguIni : tambahHari(diMingguIni, 7))
  const [tanggal, setTanggal] = useState(bawaan)
  const [penggantiId, setPenggantiId] = useState<number | null>(t.badal?.penggantiId ?? null)
  const [namaLain, setNamaLain] = useState('')
  const [alasan, setAlasan] = useState(t.badal?.alasan ?? '')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const hariCocok = !!tanggal && hariIso(tanggal) === t.hari
  const pilihan = p.pengajar.filter((x) => x.id !== t.pengajarId)

  const simpan = () =>
    start(async () => {
      setError('')
      if (!hariCocok) return setError(`Pilih tanggal yang jatuh di hari ${namaHari(t.hari)}.`)
      const pj = await pastikanPengajar(p.institusiId, penggantiId, namaLain, p.pengajar)
      if (!pj.ok) return setError(pj.error)
      if (!pj.id) return setError('Pilih guru pengganti.')
      const r = await simpanBadal(p.institusiId, {
        selId: t.selId ?? null,
        pertemuanId: t.selId ? null : t.pertemuanId ?? null,
        tanggal,
        penggantiId: pj.id,
        alasan,
      })
      if (!r.ok) return setError(r.error)
      p.setPesan({
        jenis: r.peringatan?.length ? 'peringatan' : 'info',
        teks: [`Badal dicatat untuk ${labelTanggal(tanggal)}.`, ...(r.peringatan ?? [])],
      })
      p.tutup()
    })
  const batalkan = () => {
    if (!t.badal || !confirm(`Batalkan badal ${labelTanggal(t.badal.tanggal)}?`)) return
    start(async () => {
      const r = await hapusBadal(p.institusiId, t.badal!.id)
      if (!r.ok) return setError(r.error)
      p.setPesan({ jenis: 'info', teks: ['Badal dibatalkan.'] })
      p.tutup()
    })
  }

  return (
    <LembarBawah
      buka
      tutup={p.tutup}
      judul="Badal (guru pengganti)"
      subjudul={`${t.teks || 'Sesi'} · ${namaHari(t.hari)} ${slot ? rentangJam(slot.mulai, slot.selesai) : ''}${jenjang ? ` · ${jenjang.nama}` : ''}`}
      aksi={
        <>
          {t.badal && (
            <button type="button" className={btnBahaya} disabled={pending} onClick={batalkan}>
              Batalkan badal
            </button>
          )}
          <button type="button" className={btnUtama} disabled={pending} onClick={simpan}>
            {pending ? 'Menyimpan…' : 'Simpan badal'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="text-sm text-ink-700">
          Pengajar asli: {asli ? <NamaPengajar p={asli} /> : '—'}
        </div>
        {mapelUmum ? (
          <div className="text-sm">
            <span className="block text-xs text-ink-500">Tanggal</span>
            <span className="text-ink-900">{labelTanggal(tanggal)}</span>
            <span className="block text-xs text-ink-500 mt-1">
              Mapel umum bergiliran per minggu, jadi badal di sini untuk pertemuan minggu ini. Minggu lain: ganti pengajar di menu Mapel umum.
            </span>
          </div>
        ) : (
          <label className="block text-xs text-ink-500">
            Tanggal ({namaHari(t.hari)})
            <input
              type="date"
              className={`${inputCls} mt-1`}
              value={tanggal}
              min={tambahHari(p.hariIni, -60)}
              onChange={(e) => setTanggal(e.target.value)}
            />
            {tanggal && !hariCocok && (
              <span className="block mt-1 text-copper-600">
                {labelTanggal(tanggal)} bukan hari {namaHari(t.hari)}.
              </span>
            )}
          </label>
        )}
        <label className="block text-xs text-ink-500" htmlFor="badal-pengganti">
          Guru pengganti
        </label>
        <div className="-mt-3">
          <PilihPengajar
            id="badal-pengganti"
            value={penggantiId}
            onChange={setPenggantiId}
            pengajar={pilihan}
            bolehTambah={p.bolehEdit}
            namaLain={namaLain}
            setNamaLain={setNamaLain}
          />
        </div>
        <label className="block text-xs text-ink-500">
          Alasan (opsional)
          <input
            className={`${inputCls} mt-1`}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: sakit, acara keluarga, tugas luar"
            maxLength={200}
          />
        </label>
        {error && <KotakPesan jenis="error">{error}</KotakPesan>}
      </div>
    </LembarBawah>
  )
}

// ============================================================
// Lembar: baris jam (slot)
// ============================================================
function EditSlot(p: PropsLembar & { slot: Slot | null; hariList: number[] }) {
  const s = p.slot
  const [tipe, setTipe] = useState<TipeSlot>(s?.tipe ?? 'per_jenjang')
  const [mulai, setMulai] = useState(s?.mulai ?? '')
  const [selesai, setSelesai] = useState(s?.selesai ?? '')
  const [judul, setJudul] = useState(s?.judul ?? '')
  const [hari, setHari] = useState<number[]>(s?.hari ?? [1, 2, 3, 4, 5, 6])
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const durasi = !Number.isNaN(keMenit(mulai)) && !Number.isNaN(keMenit(selesai)) ? labelDurasi(mulai, selesai) : ''

  const simpan = () =>
    start(async () => {
      setError('')
      const r = await simpanSlot(p.institusiId, p.isi.info.id, { id: s?.id, tipe, mulai, selesai, judul, hari })
      if (!r.ok) return setError(r.error)
      p.tutup()
    })
  const hapus = () => {
    if (!s || !confirm(`Hapus baris ${rentangJam(s.mulai, s.selesai)} beserta semua isinya?`)) return
    start(async () => {
      const r = await hapusSlot(p.institusiId, s.id)
      if (!r.ok) return setError(r.error)
      p.tutup()
    })
  }
  return (
    <LembarBawah
      buka
      tutup={p.tutup}
      judul={s ? 'Ubah baris jam' : 'Tambah baris jam'}
      subjudul={s ? rentangJam(s.mulai, s.selesai) : 'Baris baru di tabel jadwal'}
      aksi={
        <>
          {s && (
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
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-ink-500">
            Mulai
            <input type="time" className={`${inputCls} mt-1`} value={mulai} onChange={(e) => setMulai(e.target.value)} />
          </label>
          <label className="text-xs text-ink-500">
            Selesai
            <input type="time" className={`${inputCls} mt-1`} value={selesai} onChange={(e) => setSelesai(e.target.value)} />
          </label>
        </div>
        {durasi && <p className="text-xs text-ink-500 -mt-2">Durasi: {durasi}</p>}
        <fieldset>
          <legend className="text-xs text-ink-500 mb-1.5">Tipe</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TIPE_SLOT.map((x) => (
              <label
                key={x.value}
                className={`flex items-center gap-2 min-h-[44px] px-3 rounded-lg border cursor-pointer text-sm ${
                  tipe === x.value ? 'border-forest-700 bg-cream-100' : 'border-line'
                }`}
              >
                <input type="radio" name="tipe" checked={tipe === x.value} onChange={() => setTipe(x.value)} />
                {x.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-ink-500 mt-1.5">
            {tipe === 'per_jenjang'
              ? 'Tiap jenjang punya isi sendiri (diisi per sel).'
              : 'Satu isi untuk semua jenjang, sel digabung.'}
          </p>
        </fieldset>
        <label className="block text-xs text-ink-500">
          {tipe === 'per_jenjang' ? 'Keterangan (opsional)' : 'Nama kegiatan'}
          <input className={`${inputCls} mt-1`} value={judul} onChange={(e) => setJudul(e.target.value)} maxLength={160} />
        </label>
        <fieldset>
          <legend className="text-xs text-ink-500 mb-1.5">Hari</legend>
          <div className="flex flex-wrap gap-2">
            {HARI.map((h) => {
              const on = hari.includes(h.n)
              return (
                <button
                  key={h.n}
                  type="button"
                  aria-pressed={on}
                  className="qj-chip"
                  onClick={() => setHari(on ? hari.filter((x) => x !== h.n) : [...hari, h.n])}
                >
                  {h.pendek}
                </button>
              )
            })}
          </div>
        </fieldset>
        {error && <KotakPesan jenis="error">{error}</KotakPesan>}
      </div>
    </LembarBawah>
  )
}

// ============================================================
// Lembar: jenjang
// ============================================================
function EditJenjang(p: PropsLembar) {
  const [daftar, setDaftar] = useState(p.isi.jenjang.map((j) => ({ id: j.id as number | undefined, nama: j.nama, kelas: j.kelas })))
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const ubah = (i: number, k: 'nama' | 'kelas', v: string) => setDaftar(daftar.map((d, x) => (x === i ? { ...d, [k]: v } : d)))
  const pindah = (i: number, arah: -1 | 1) => {
    const j = i + arah
    if (j < 0 || j >= daftar.length) return
    const b = [...daftar]
    ;[b[i], b[j]] = [b[j], b[i]]
    setDaftar(b)
  }
  const simpan = () => {
    const dihapus = p.isi.jenjang.filter((j) => !daftar.some((d) => d.id === j.id))
    if (dihapus.length && !confirm(`Hapus jenjang ${dihapus.map((d) => d.nama).join(', ')}? Isi sel & mapelnya ikut terhapus.`)) return
    start(async () => {
      setError('')
      const r = await simpanJenjang(p.institusiId, p.isi.info.id, daftar)
      if (!r.ok) return setError(r.error)
      p.tutup()
    })
  }
  return (
    <LembarBawah
      buka
      tutup={p.tutup}
      judul="Atur jenjang"
      subjudul="Urutan di sini = urutan baris di tabel"
      aksi={
        <button type="button" className={btnUtama} disabled={pending} onClick={simpan}>
          {pending ? 'Menyimpan…' : 'Simpan'}
        </button>
      }
    >
      <ul className="space-y-3">
        {daftar.map((d, i) => (
          <li key={d.id ?? `baru-${i}`} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
            <label className="text-xs text-ink-500">
              Jenjang
              <input className={`${inputCls} mt-1`} value={d.nama} onChange={(e) => ubah(i, 'nama', e.target.value)} />
            </label>
            <label className="text-xs text-ink-500">
              Kelas
              <input className={`${inputCls} mt-1`} value={d.kelas} onChange={(e) => ubah(i, 'kelas', e.target.value)} />
            </label>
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
          </li>
        ))}
      </ul>
      <button type="button" className={`${btnKedua} mt-4`} onClick={() => setDaftar([...daftar, { id: undefined, nama: '', kelas: '' }])}>
        <Plus size={16} aria-hidden /> Tambah jenjang
      </button>
      {error && (
        <div className="mt-3">
          <KotakPesan jenis="error">{error}</KotakPesan>
        </div>
      )}
    </LembarBawah>
  )
}

// ============================================================
// Lembar: judul & tanggal semester
// ============================================================
function EditInfo(p: PropsLembar) {
  const router = useRouter()
  const [judul, setJudul] = useState(p.isi.info.judul)
  const [sem1, setSem1] = useState(p.isi.info.mulai_sem1 ?? '')
  const [sem2, setSem2] = useState(p.isi.info.mulai_sem2 ?? '')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const simpan = () =>
    start(async () => {
      setError('')
      const r = await simpanInfoJadwal(p.institusiId, p.isi.info.id, { judul, mulaiSem1: sem1 || null, mulaiSem2: sem2 || null })
      if (!r.ok) return setError(r.error)
      p.tutup()
    })
  const hapus = () => {
    if (!confirm(`Hapus seluruh jadwal ${p.labelKel} ${p.ta}? Semua isi, mapel, dan giliran mingguan ikut terhapus.`)) return
    start(async () => {
      const r = await hapusJadwal(p.institusiId, p.isi.info.id)
      if (!r.ok) return setError(r.error)
      p.tutup()
      router.refresh()
    })
  }
  return (
    <LembarBawah
      buka
      tutup={p.tutup}
      judul="Judul & semester"
      subjudul={`${p.labelKel} · ${p.ta}`}
      aksi={
        <>
          {p.isAdmin && (
            <button type="button" className={btnBahaya} disabled={pending} onClick={hapus}>
              Hapus jadwal
            </button>
          )}
          <button type="button" className={btnUtama} disabled={pending} onClick={simpan}>
            {pending ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block text-xs text-ink-500">
          Judul (tampil di layar & PDF)
          <input className={`${inputCls} mt-1`} value={judul} onChange={(e) => setJudul(e.target.value)} maxLength={160} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-ink-500">
            Mulai semester 1
            <input type="date" className={`${inputCls} mt-1`} value={sem1} onChange={(e) => setSem1(e.target.value)} />
          </label>
          <label className="text-xs text-ink-500">
            Mulai semester 2
            <input type="date" className={`${inputCls} mt-1`} value={sem2} onChange={(e) => setSem2(e.target.value)} />
          </label>
        </div>
        <p className="text-xs text-ink-500">
          Tanggal mulai semester dipakai untuk menentukan “minggu ke-” giliran mapel umum dan isi “Jadwal saya”.
        </p>
        {error && <KotakPesan jenis="error">{error}</KotakPesan>}
      </div>
    </LembarBawah>
  )
}

