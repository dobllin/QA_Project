'use client'

// ============================================================
// FILE: app/components/ganti-password.tsx
// Tombol + form kecil buat user ganti password akunnya sendiri.
// Dipasang di sidebar (dekat tombol Keluar). Bisa dipakai admin,
// ustadz, ustadzah, maupun super admin — semua akun sendiri.
// ============================================================

import { useState, useTransition } from 'react'
import { ubahPasswordSendiri } from '@/app/account/actions'

export default function GantiPassword({
  className,
  children,
  onBuka,
}: {
  /** Kelas tombol pemicu (shell memakai gaya item sidebar). */
  className?: string
  /** Isi tombol pemicu (ikon + label). Default: teks "Ganti password". */
  children?: React.ReactNode
  onBuka?: () => void
} = {}) {
  const [buka, setBuka] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null)
  const [isPending, startTransition] = useTransition()

  const simpan = () => {
    setPesan(null)
    if (pw.length < 6) {
      setPesan({ ok: false, teks: 'Password minimal 6 karakter.' })
      return
    }
    if (pw !== pw2) {
      setPesan({ ok: false, teks: 'Konfirmasi password tidak sama.' })
      return
    }
    startTransition(async () => {
      const res = await ubahPasswordSendiri(pw)
      if (res?.error) {
        setPesan({ ok: false, teks: res.error })
      } else {
        setPesan({ ok: true, teks: 'Password berhasil diganti.' })
        setPw('')
        setPw2('')
      }
    })
  }

  const tutup = () => setBuka(false)

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setBuka(true)
          setPesan(null)
          setPw('')
          setPw2('')
          onBuka?.()
        }}
        className={className ?? 'text-xs text-ink-500 hover:text-ink-900 transition'}
      >
        {children ?? 'Ganti password'}
      </button>

      {buka && (
        <>
          <button type="button" aria-label="Tutup" className="qa-sheet-bg" onClick={tutup} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-ganti-password"
            className="qa-dialog space-y-3"
            onKeyDown={(e) => e.key === 'Escape' && tutup()}
          >
          <div className="flex items-center justify-between">
            <div id="judul-ganti-password" className="font-display text-xl text-forest-800">
              Ganti password
            </div>
            <button type="button" onClick={tutup} className="text-sm text-ink-500 hover:text-ink-900 px-2 py-1">
              Tutup
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Password baru
            </label>
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3 py-2 bg-white border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Ulangi password baru
            </label>
            <input
              type="password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              placeholder="Ketik ulang"
              className="w-full px-3 py-2 bg-white border border-line rounded-lg text-sm focus:outline-none focus:border-forest-700"
            />
          </div>

          <button
            type="button"
            onClick={simpan}
            disabled={isPending}
            className="w-full bg-forest-700 hover:bg-forest-800 disabled:opacity-50 text-cream-50 text-sm font-medium px-3 py-2.5 rounded-lg transition"
          >
            {isPending ? 'Menyimpan...' : 'Simpan password baru'}
          </button>

          {pesan && (
            <div
              className={`text-[11px] px-2 py-1.5 rounded-md border ${
                pesan.ok
                  ? 'text-success-500 bg-success-500/10 border-success-500/30'
                  : 'text-error-500 bg-error-50 border-error-500/30'
              }`}
            >
              {pesan.teks}
            </div>
          )}
          </div>
        </>
      )}
    </>
  )
}