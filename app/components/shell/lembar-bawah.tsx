'use client'

// ============================================================
// FILE: app/components/shell/lembar-bawah.tsx
//
// Panel edit terang yang dipakai bersama:
//  - HP (≤768px): bottom sheet menempel di dasar layar, DI ATAS bottom
//    nav (z-index lebih tinggi), dengan padding safe area. Saat keyboard
//    virtual terbuka, sheet ikut naik (visualViewport) supaya isian
//    tidak tertutup keyboard.
//  - Tablet/desktop: dialog di tengah layar.
// Esc / klik latar = tutup. Fokus dipindah ke dalam panel saat dibuka
// dan dikembalikan ke elemen pemicu saat ditutup.
// Animasi hanya transform/opacity, mati di prefers-reduced-motion.
// ============================================================

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export default function LembarBawah({
  buka,
  tutup,
  judul,
  subjudul,
  children,
  aksi,
}: {
  buka: boolean
  tutup: () => void
  judul: ReactNode
  subjudul?: ReactNode
  children: ReactNode
  /** Tombol di kaki panel (menempel di bawah isi). */
  aksi?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const idJudul = useId()
  const [keyboard, setKeyboard] = useState(0)
  // tutup() sering dibuat ulang tiap render; simpan di ref supaya efek
  // di bawah hanya jalan saat panel dibuka/ditutup (fokus tidak meloncat).
  const tutupRef = useRef(tutup)
  useEffect(() => {
    tutupRef.current = tutup
  })

  useEffect(() => {
    if (!buka) return
    const sebelum = document.activeElement as HTMLElement | null
    const pertama = ref.current?.querySelector<HTMLElement>(
      'input:not([type=hidden]),textarea,select,button:not([data-tutup])'
    )
    pertama?.focus({ preventScroll: true })
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && tutupRef.current()
    window.addEventListener('keydown', esc)
    const kunciScroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Tinggi keyboard virtual = selisih layout viewport dan visual viewport.
    const vv = window.visualViewport
    const ukur = () => {
      if (!vv || window.innerWidth > 768) return setKeyboard(0)
      setKeyboard(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    }
    ukur()
    vv?.addEventListener('resize', ukur)
    vv?.addEventListener('scroll', ukur)
    return () => {
      window.removeEventListener('keydown', esc)
      vv?.removeEventListener('resize', ukur)
      vv?.removeEventListener('scroll', ukur)
      document.body.style.overflow = kunciScroll
      sebelum?.focus?.({ preventScroll: true })
    }
  }, [buka])

  if (!buka || typeof document === 'undefined') return null
  return createPortal(
    <>
      <button type="button" aria-label="Tutup" data-tutup className="qa-lembar-bg" onClick={tutup} tabIndex={-1} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idJudul}
        className="qa-lembar"
        style={keyboard > 0 ? { transform: `translateY(-${keyboard}px)` } : undefined}
      >
        <div className="qa-lembar__pegangan" aria-hidden />
        <div className="flex items-start gap-3 px-5 pt-2 pb-3 border-b border-line">
          <div className="min-w-0 flex-1">
            <h2 id={idJudul} className="font-display text-xl text-ink-900 leading-tight">
              {judul}
            </h2>
            {subjudul && <div className="text-xs text-ink-500 mt-0.5">{subjudul}</div>}
          </div>
          <button
            type="button"
            data-tutup
            onClick={tutup}
            aria-label="Tutup panel"
            className="w-11 h-11 -mr-2 grid place-items-center rounded-xl text-ink-700 hover:bg-cream-200/70"
          >
            <X size={20} />
          </button>
        </div>
        <div className="qa-lembar__isi">{children}</div>
        {aksi && <div className="qa-lembar__aksi">{aksi}</div>}
      </div>
    </>,
    document.body
  )
}
