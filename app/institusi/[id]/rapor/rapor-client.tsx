'use client'

// ============================================================
// FILE: app/institusi/[id]/rapor/rapor-client.tsx
// ============================================================

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useIstilah } from '@/app/components/istilah-context'
import { formatNilai } from '@/lib/rapor/hitung'
import { JENIS_DOKUMEN, JENIS_PENILAIAN, type JenisDokumen, type JenisPenilaian } from '@/lib/rapor/template'
import { bukaRapor, bukaRaporKelas, tarikNilaiBanyak } from './actions'
import PageHeader from '@/app/components/shell/page-header'

type Props = {
  institusiId: number
  isAdmin: boolean
  periodeList: { id: number; label: string }[]
  periodeId: number | null
  jenis: JenisDokumen
  penilaian: JenisPenilaian
  kelasList: string[]
  kelas: string | null
  santriList: { id: string; nama: string; kelas: string }[]
  statusMap: Record<string, { id: string; status: string; ditarik_pada: string | null }>
  /** raporId -> rata-rata nilai sementara (null = belum ada nilai). */
  rataMap: Record<string, number | null>
}

const selectCls =
  'w-full px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700'
const btnUtama =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-cream-50 bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-60 transition'
const btnGaris =
  'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-sm font-medium text-forest-800 border border-line rounded-lg hover:bg-cream-200/60 disabled:opacity-60 transition'

export default function RaporClient(p: Props) {
  const istilah = useIstilah()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [cari, setCari] = useState('')

  const ganti = (key: string, value: string) => {
    const q = new URLSearchParams()
    const cur = {
      periode: p.periodeId ? String(p.periodeId) : '',
      jenis: p.jenis,
      penilaian: p.penilaian,
      kelas: p.kelas ?? '',
      [key]: value,
    }
    for (const [k, v] of Object.entries(cur)) if (v) q.set(k, v)
    if (key === 'kelas' && value === '__semua') q.delete('kelas')
    router.push(`/institusi/${p.institusiId}/rapor?${q.toString()}`)
  }

  const buka = (santriId: string) =>
    start(async () => {
      if (!p.periodeId) return
      const r = await bukaRapor(p.institusiId, {
        santriId,
        periodeId: p.periodeId,
        jenis: p.jenis,
        penilaian: p.penilaian,
      })
      if (!r.ok) return setPesan({ ok: false, teks: r.error })
      router.push(`/institusi/${p.institusiId}/rapor/${r.id}`)
    })

  const daftar = p.santriList.filter((s) => s.nama.toLowerCase().includes(cari.trim().toLowerCase()))

  const prosesSemua = () =>
    start(async () => {
      if (!p.periodeId || !daftar.length) return
      setPesan(null)
      const b = await bukaRaporKelas(p.institusiId, {
        santriIds: daftar.map((s) => s.id),
        periodeId: p.periodeId,
        jenis: p.jenis,
        penilaian: p.penilaian,
      })
      if (!b.ok) return setPesan({ ok: false, teks: b.error })
      if (p.jenis === 'perkembangan') {
        setPesan({ ok: true, teks: `${b.ids.length} laporan siap diisi.` })
        return router.refresh()
      }
      const t = await tarikNilaiBanyak(p.institusiId, b.ids)
      if (!t.ok) return setPesan({ ok: false, teks: t.error })
      const gagal = t.gagal.length ? ` ${t.gagal.length} dilewati (${t.gagal[0]}).` : ''
      setPesan({ ok: !t.gagal.length, teks: `Nilai ditarik untuk ${t.berhasil} rapor.${gagal}` })
      router.refresh()
    })

  const idsAda = daftar.map((s) => p.statusMap[s.id]?.id).filter(Boolean) as string[]
  const urlCetakMassal = `/cetak/rapor?i=${p.institusiId}&ids=${idsAda.join(',')}`

  return (
    <div>
      <PageHeader
        eyebrow="Laporan hasil belajar"
        title="Rapor"
        subtitle={
          <>
            Rapor tersambung ke data guru (nilai kajian, absen mapel, kehadiran, hafalan). Tiap rapor draf dibuka, nilainya
            diperbarui jadi proyeksi sampai hari ini. Nilai tetap bisa diubah manual sampai finalisasi.
          </>
        }
        actions={
          <>
            <Link href={`/institusi/${p.institusiId}/rapor/absen`} className={btnGaris}>
              Absen mapel
            </Link>
            <Link
              href={`/institusi/${p.institusiId}/rapor/deskripsi?${new URLSearchParams({
                ...(p.periodeId ? { periode: String(p.periodeId) } : {}),
                jenis: p.jenis,
                penilaian: p.penilaian,
                ...(p.kelas !== null ? { kelas: p.kelas } : {}),
              }).toString()}`}
              className={btnGaris}
            >
              Deskripsi kelas
            </Link>
            {p.isAdmin && (
              <Link href={`/institusi/${p.institusiId}/rapor/pengaturan`} className={btnGaris}>
                Pengaturan rapor
              </Link>
            )}
          </>
        }
      />

      {!p.periodeList.length ? (
        <div className="bg-cream-50 border border-line rounded-xl p-6 text-sm text-ink-700">
          Belum ada periode semester.{' '}
          {p.isAdmin ? (
            <Link href={`/institusi/${p.institusiId}/rapor/pengaturan`} className="text-forest-700 underline">
              Buat periode di Pengaturan rapor
            </Link>
          ) : (
            'Minta admin institusi membuat periode semester terlebih dahulu.'
          )}
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <label className="text-xs text-ink-500">
              Periode
              <select className={selectCls} value={p.periodeId ?? ''} onChange={(e) => ganti('periode', e.target.value)}>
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
              <select className={selectCls} value={p.kelas ?? '__semua'} onChange={(e) => ganti('kelas', e.target.value)}>
                <option value="__semua">Semua kelas</option>
                {p.kelasList.map((k) => (
                  <option key={k} value={k}>
                    {k || '(tanpa kelas)'}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            <input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder={`Cari ${istilah.murid}...`}
              className="flex-1 min-w-[180px] px-3 py-2 bg-cream-50 border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700"
            />
            <button className={btnUtama} disabled={pending || !daftar.length} onClick={prosesSemua}>
              {pending ? 'Memproses…' : p.jenis === 'perkembangan' ? 'Siapkan semua' : 'Siapkan & perbarui nilai semua'}
            </button>
            <a
              className={`${btnGaris} ${idsAda.length ? '' : 'pointer-events-none opacity-50'}`}
              href={idsAda.length ? urlCetakMassal : undefined}
              target="_blank"
              rel="noreferrer"
            >
              Cetak massal ({idsAda.length})
            </a>
          </div>

          {pesan && (
            <div
              className={`mb-4 rounded-lg px-4 py-3 text-sm ${
                pesan.ok ? 'bg-success-500/10 text-success-500' : 'bg-error-50 text-error-500'
              }`}
            >
              {pesan.teks}
            </div>
          )}

          <div className="bg-cream-50 border border-line rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-500 border-b border-line">
                  <th className="px-4 py-3 font-medium">{istilah.Murid}</th>
                  <th className="px-4 py-3 font-medium">Kelas</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {p.jenis !== 'perkembangan' && <th className="px-4 py-3 font-medium">Rata-rata</th>}
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {daftar.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-ink-500">
                      Tidak ada {istilah.murid} {p.kelas !== null ? 'di kelas ini' : 'yang bisa Anda akses'}.
                    </td>
                  </tr>
                )}
                {daftar.map((s) => {
                  const st = p.statusMap[s.id]
                  return (
                    <tr key={s.id} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 text-ink-900">{s.nama}</td>
                      <td className="px-4 py-3 text-ink-500">{s.kelas || '—'}</td>
                      <td className="px-4 py-3">
                        {!st ? (
                          <span className="text-ink-400">Belum dibuat</span>
                        ) : st.status === 'final' ? (
                          <span className="text-success-500 font-medium">Final</span>
                        ) : (
                          <span className="text-copper-600">
                            Draf{st.ditarik_pada ? '' : ' · belum diperbarui'}
                          </span>
                        )}
                      </td>
                      {p.jenis !== 'perkembangan' && (
                        <td className="px-4 py-3 text-ink-700 font-medium">
                          {st ? formatNilai(p.rataMap[st.id] ?? null) || '—' : '—'}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        <button className={btnGaris} disabled={pending} onClick={() => buka(s.id)}>
                          {st ? 'Buka' : 'Buat'}
                        </button>
                        {st && (
                          <a
                            className={btnGaris}
                            href={`/cetak/rapor?i=${p.institusiId}&ids=${st.id}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Cetak
                          </a>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {p.jenis !== 'perkembangan' && (
            <p className="text-[11px] text-ink-400 mt-2">
              Rata-rata = proyeksi per terakhir rapor diperbarui. Tekan &ldquo;Siapkan &amp; perbarui nilai semua&rdquo;
              untuk menyegarkan satu kelas dengan data guru terbaru.
            </p>
          )}
        </>
      )}
    </div>
  )
}
