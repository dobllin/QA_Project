'use client'

// ============================================================
// FILE: app/components/pembaruan-otomatis.tsx
//
// Cek versi deploy secara berkala. Kalau web sudah di-deploy ulang,
// tampilkan banner + hitung mundur lalu reload otomatis, supaya semua
// orang yang sedang membuka web langsung pakai versi terbaru
// (dan tidak kena error "Server Action ... was not found").
//
// Reload DITUNDA selama ada proses penting berjalan (misal AI sedang
// membuat modul) — lihat tandaiSibuk() di bawah.
// ============================================================

import { useEffect, useRef, useState } from 'react'

const INTERVAL_CEK = 60_000 // cek tiap 1 menit
const HITUNG_MUNDUR = 10 // detik sebelum reload

// ---- Penanda "sedang sibuk" (dipakai komponen lain) ----
declare global {
  interface Window {
    __appSibuk?: number
  }
}
export function tandaiSibuk(sibuk: boolean) {
  if (typeof window === 'undefined') return
  window.__appSibuk = Math.max(0, (window.__appSibuk ?? 0) + (sibuk ? 1 : -1))
}
function sedangSibuk() {
  return (window.__appSibuk ?? 0) > 0
}

async function ambilVersi(): Promise<string | null> {
  try {
    const res = await fetch('/api/versi', { cache: 'no-store' })
    if (!res.ok) return null
    const data = (await res.json()) as { v?: string }
    return data.v ?? null
  } catch {
    return null
  }
}

export default function PembaruanOtomatis() {
  const versiAwal = useRef<string | null>(null)
  const [adaUpdate, setAdaUpdate] = useState(false)
  const [sisa, setSisa] = useState(HITUNG_MUNDUR)

  // 1) Deteksi versi baru
  useEffect(() => {
    let batal = false

    async function cek() {
      if (batal) return
      const v = await ambilVersi()
      if (!v || v === 'dev') return
      if (versiAwal.current === null) {
        versiAwal.current = v
      } else if (v !== versiAwal.current) {
        setAdaUpdate(true)
      }
    }

    cek()
    const id = setInterval(cek, INTERVAL_CEK)
    const saatKembali = () => {
      if (document.visibilityState === 'visible') cek()
    }
    document.addEventListener('visibilitychange', saatKembali)
    window.addEventListener('focus', saatKembali)
    return () => {
      batal = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', saatKembali)
      window.removeEventListener('focus', saatKembali)
    }
  }, [])

  // 2) Hitung mundur lalu reload (ditunda kalau sedang sibuk)
  useEffect(() => {
    if (!adaUpdate) return
    const id = setInterval(() => {
      if (sedangSibuk()) {
        setSisa(HITUNG_MUNDUR)
        return
      }
      setSisa((s) => {
        if (s <= 1) {
          window.location.reload()
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [adaUpdate])

  if (!adaUpdate) return null

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 9999,
        margin: '0 auto',
        maxWidth: 480,
        padding: '12px 16px',
        borderRadius: 12,
        background: '#1f2937',
        color: '#fff',
        boxShadow: '0 8px 24px rgba(0,0,0,.25)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        fontSize: 14,
      }}
    >
      <span style={{ flex: 1 }}>
        Versi baru aplikasi tersedia.{' '}
        {typeof window !== 'undefined' && sedangSibuk()
          ? 'Memuat ulang setelah proses selesai…'
          : `Memuat ulang dalam ${sisa} detik…`}
      </span>
      <button
        onClick={() => window.location.reload()}
        style={{
          background: '#fff',
          color: '#1f2937',
          border: 0,
          borderRadius: 8,
          padding: '6px 12px',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Muat ulang
      </button>
    </div>
  )
}
