'use client'

// ============================================================
// FILE: app/components/app-shell.tsx
//
// SATU kerangka halaman untuk semua peran (super admin, admin
// institusi, guru). Layout tiap peran hanya mengirim konfigurasi
// (lib/menu.ts → KonfigurasiShell); menu tidak ditulis di sini.
//
//  - Desktop (>1024px)    : sidebar penuh 232px.
//  - Tablet (769–1024px)  : sidebar mode ikon + tooltip.
//  - Mobile (≤768px)      : header hijau + bottom nav kapsul melayang,
//                           maks 5 slot; sisanya di sheet "Lainnya".
//
// PIL AKTIF: posisinya dihitung dari urutan menu (tinggi item tetap
// 44px + jarak 6px + sub-menu 36px), jadi sudah benar sejak render
// pertama di server — tanpa lompat dari atas saat refresh. Setelah
// mount posisinya juga diukur ulang dari DOM (tahan perubahan
// ukuran / font / jumlah menu) dan diperbarui saat resize.
// Gaya: app/qais-shell.css.
// ============================================================

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, KeyRound, LogOut, MoreHorizontal, UserRound, X, ArrowLeft } from 'lucide-react'
import { IstilahProvider } from './istilah-context'
import { ISTILAH_UMUM, type Istilah } from '@/lib/istilah'
import { anakAktif, indeksAktif, type KonfigurasiShell, type MenuItem } from '@/lib/menu'
import { logout } from '@/app/login/actions'
import BrandLogo from './shell/brand-logo'
import GantiPassword from './ganti-password'
import { IKON } from './shell/ikon'

const ITEM_H = 44
const GAP = 6
const SUB_H = 36

// useLayoutEffect memberi warning di server; pakai useEffect di sana.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export default function AppShell({
  konfigurasi,
  istilah = ISTILAH_UMUM,
  children,
}: {
  konfigurasi: KonfigurasiShell
  istilah?: Istilah
  children: React.ReactNode
}) {
  const pathname = usePathname() ?? ''
  const { menu } = konfigurasi
  const aktif = indeksAktif(menu, pathname)
  const [sheet, setSheet] = useState<null | 'lainnya' | 'akun'>(null)
  const keyboardTerbuka = useKeyboardHp()

  // Tutup sheet saat pindah halaman (pola "sesuaikan state saat render").
  const [pathSebelum, setPathSebelum] = useState(pathname)
  if (pathSebelum !== pathname) {
    setPathSebelum(pathname)
    setSheet(null)
  }

  return (
    <IstilahProvider value={istilah}>
      <div className="qa-shell">
        <Sidebar konfigurasi={konfigurasi} istilah={istilah} pathname={pathname} aktif={aktif} />

        {/* Header mobile */}
        <header className="qa-mhead">
          <BrandLogo size="sm" src={istilah.logo} alt={istilah.logoAlt} />
          <div className="qa-brand-teks">
            <div className="qa-eyebrow-dark">{konfigurasi.peran}</div>
            <div className="qa-brand-name">QAIS</div>
          </div>
          <button
            type="button"
            className="qa-mhead__btn"
            aria-label="Akun dan menu lain"
            aria-haspopup="dialog"
            onClick={() => setSheet('akun')}
          >
            <UserRound size={20} />
          </button>
        </header>

        <main className="qa-main">
          {/* key=pathname → animasi masuk kartu diulang tiap pindah halaman */}
          <div className="qa-content" key={pathname}>
            {children}
          </div>
        </main>

        <BottomNav
          menu={menu}
          aktif={aktif}
          bukaLainnya={() => setSheet('lainnya')}
          sheetTerbuka={sheet === 'lainnya'}
          sembunyi={keyboardTerbuka}
        />

        {sheet && (
          <Sheet
            konfigurasi={konfigurasi}
            pathname={pathname}
            mode={sheet}
            tutup={() => setSheet(null)}
          />
        )}
      </div>
    </IstilahProvider>
  )
}

// ============================================================
// Sidebar
// ============================================================
function offsetItem(menu: MenuItem[], terbuka: Set<number>, idx: number) {
  let y = 0
  for (let j = 0; j < idx; j++) {
    y += ITEM_H + GAP
    if (terbuka.has(j)) y += (menu[j].anak?.length ?? 0) * SUB_H
  }
  return y
}

function Sidebar({
  konfigurasi,
  istilah,
  pathname,
  aktif,
}: {
  konfigurasi: KonfigurasiShell
  istilah: Istilah
  pathname: string
  aktif: number
}) {
  const { menu } = konfigurasi
  // Dropdown yang berisi halaman aktif terbuka sejak awal.
  const [terbuka, setTerbuka] = useState<Set<number>>(
    () => new Set(menu.map((m, i) => (m.anak && i === aktif ? i : -1)).filter((i) => i >= 0))
  )
  const [aktifSebelum, setAktifSebelum] = useState(aktif)
  if (aktifSebelum !== aktif) {
    setAktifSebelum(aktif)
    if (aktif >= 0 && menu[aktif]?.anak && !terbuka.has(aktif)) setTerbuka(new Set(terbuka).add(aktif))
  }

  const listRef = useRef<HTMLUListElement>(null)
  const itemRefs = useRef<(HTMLLIElement | null)[]>([])
  // Posisi pil: awalnya dari rumus (benar sejak SSR), lalu dari ukuran DOM.
  const [pillY, setPillY] = useState<number>(() => offsetItem(menu, terbuka, Math.max(aktif, 0)))
  const [ghost, setGhost] = useState<{ y: number; tampil: boolean }>({ y: 0, tampil: false })

  const ukur = useCallback(() => {
    const el = aktif >= 0 ? itemRefs.current[aktif] : null
    if (el) setPillY(el.offsetTop)
  }, [aktif])

  useIsoLayoutEffect(() => {
    ukur()
  }, [ukur, terbuka, menu.length])

  useEffect(() => {
    window.addEventListener('resize', ukur)
    document.fonts?.ready.then(ukur).catch(() => {})
    return () => window.removeEventListener('resize', ukur)
  }, [ukur])

  const toggle = (i: number) => {
    const n = new Set(terbuka)
    if (n.has(i)) n.delete(i)
    else n.add(i)
    setTerbuka(n)
  }

  return (
    <aside className="qa-sidebar" aria-label="Sidebar">
      <div className="qa-sidebar__brand">
        <BrandLogo size="md" src={istilah.logo} alt={istilah.logoAlt} />
        <div className="qa-brand-teks">
          <div className="qa-eyebrow-dark">{konfigurasi.peran}</div>
          <div className="qa-brand-name">QAIS</div>
          {konfigurasi.subjudul && (
            <div className="qa-brand-sub" title={konfigurasi.subjudul}>
              {konfigurasi.subjudul}
            </div>
          )}
        </div>
      </div>

      <div className="qa-sidebar__scroll">
        <nav className="qa-nav" aria-label="Menu utama" onMouseLeave={() => setGhost((g) => ({ ...g, tampil: false }))}>
          <div
            className="qa-pill"
            aria-hidden
            style={{ transform: `translateY(${pillY}px)`, opacity: aktif >= 0 ? 1 : 0 }}
          />
          <div
            className="qa-ghost"
            aria-hidden
            style={{ transform: `translateY(${ghost.y}px)`, opacity: ghost.tampil ? 1 : 0 }}
          />
          <ul className="qa-nav__list" ref={listRef}>
            {menu.map((m, i) => {
              const Ikon = IKON[m.ikon]
              const isAktif = i === aktif
              const punyaAnak = !!m.anak?.length
              const buka = terbuka.has(i)
              const anak = punyaAnak ? anakAktif(m, pathname) : null
              const hover = (e: React.SyntheticEvent<HTMLElement>) =>
                setGhost({ y: (e.currentTarget.closest('li') as HTMLLIElement).offsetTop, tampil: true })
              return (
                <li key={m.href + m.label} ref={(el) => { itemRefs.current[i] = el }}>
                  {punyaAnak ? (
                    <button
                      type="button"
                      className={`qa-item ${isAktif ? 'is-aktif' : ''}`}
                      aria-expanded={buka}
                      aria-controls={`sub-${i}`}
                      onClick={() => toggle(i)}
                      onMouseEnter={hover}
                      onFocus={hover}
                    >
                      <Ikon className="qa-item__icon" strokeWidth={1.8} aria-hidden />
                      <span className="qa-item__label">{m.label}</span>
                      <ChevronDown className="qa-item__chevron" aria-hidden />
                      <span className="qa-tip">{m.label}</span>
                    </button>
                  ) : (
                    <Link
                      href={m.href}
                      className="qa-item"
                      aria-current={isAktif ? 'page' : undefined}
                      onMouseEnter={hover}
                      onFocus={hover}
                    >
                      <Ikon className="qa-item__icon" strokeWidth={1.8} aria-hidden />
                      <span className="qa-item__label">{m.label}</span>
                      <span className="qa-tip">{m.label}</span>
                    </Link>
                  )}
                  {punyaAnak && buka && (
                    <ul className="qa-sub" id={`sub-${i}`}>
                      {m.anak!.map((a) => (
                        <li key={a.href}>
                          <Link href={a.href} className="qa-sub__item" aria-current={anak === a.href ? 'page' : undefined}>
                            {a.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </nav>
      </div>

      <div className="qa-sidebar__foot">
        {konfigurasi.nama && (
          <div className="qa-foot__user">
            <b>{konfigurasi.nama}</b>
            {konfigurasi.peranDetail}
          </div>
        )}
        {konfigurasi.kembali && (
          <Link href={konfigurasi.kembali.href} className="qa-item qa-item--kecil">
            <ArrowLeft className="qa-item__icon" strokeWidth={1.8} aria-hidden />
            <span className="qa-item__label">{konfigurasi.kembali.label}</span>
            <span className="qa-tip">{konfigurasi.kembali.label}</span>
          </Link>
        )}
        <GantiPassword className="qa-item qa-item--kecil">
          <KeyRound className="qa-item__icon" strokeWidth={1.8} aria-hidden />
          <span className="qa-item__label">Ganti password</span>
          <span className="qa-tip">Ganti password</span>
        </GantiPassword>
        <form action={logout}>
          <button type="submit" className="qa-item qa-item--kecil">
            <LogOut className="qa-item__icon" strokeWidth={1.8} aria-hidden />
            <span className="qa-item__label">Keluar dari sistem</span>
            <span className="qa-tip">Keluar dari sistem</span>
          </button>
        </form>
      </div>
    </aside>
  )
}

// ============================================================
// Bottom nav (mobile)
// ============================================================

/**
 * true saat isian teks di konten sedang difokus di layar HP (≤768px),
 * yaitu saat keyboard virtual biasanya terbuka. Tab bar disembunyikan
 * sementara supaya tidak menutupi isian.
 */
function useKeyboardHp() {
  const [terbuka, setTerbuka] = useState(false)
  useEffect(() => {
    const isianTeks = (el: Element | null) =>
      !!el &&
      el.closest('.qa-main') !== null &&
      (el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        (el.tagName === 'INPUT' &&
          !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(
            (el as HTMLInputElement).type
          )))
    const cek = () => setTerbuka(window.innerWidth <= 768 && isianTeks(document.activeElement))
    const keluar = () => setTimeout(cek, 50) // tunggu fokus pindah ke elemen berikutnya
    document.addEventListener('focusin', cek)
    document.addEventListener('focusout', keluar)
    return () => {
      document.removeEventListener('focusin', cek)
      document.removeEventListener('focusout', keluar)
    }
  }, [])
  return terbuka
}
const MAKS_SLOT = 5

function BottomNav({
  menu,
  aktif,
  bukaLainnya,
  sheetTerbuka,
  sembunyi,
}: {
  menu: MenuItem[]
  aktif: number
  bukaLainnya: () => void
  sheetTerbuka: boolean
  sembunyi: boolean
}) {
  const adaLainnya = menu.length > MAKS_SLOT
  const utama = adaLainnya ? menu.slice(0, MAKS_SLOT - 1) : menu
  const slot = utama.length + (adaLainnya ? 1 : 0)
  // Menu aktif ada di "Lainnya" → pil di tombol Lainnya.
  const idxPil = aktif >= 0 && aktif < utama.length ? aktif : adaLainnya && aktif >= 0 ? utama.length : -1

  return (
    <nav className={`qa-bnav ${sembunyi ? 'is-sembunyi' : ''}`} aria-label="Menu utama (mobile)">
      <div
        className="qa-bnav__pill"
        aria-hidden
        style={{
          width: `calc((100% - 12px) / ${slot})`,
          transform: `translateX(${Math.max(idxPil, 0) * 100}%)`,
          opacity: idxPil >= 0 ? 1 : 0,
        }}
      />
      <ul className="qa-bnav__list">
        {utama.map((m, i) => {
          const Ikon = IKON[m.ikon]
          return (
            <li key={m.href + m.label}>
              <Link href={m.href} className="qa-bnav__item" aria-current={i === aktif ? 'page' : undefined}>
                <Ikon strokeWidth={1.8} aria-hidden />
                <span>{m.labelPendek ?? m.label}</span>
              </Link>
            </li>
          )
        })}
        {adaLainnya && (
          <li>
            <button
              type="button"
              className={`qa-bnav__item ${idxPil === utama.length ? 'is-aktif' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={sheetTerbuka}
              onClick={bukaLainnya}
            >
              <MoreHorizontal strokeWidth={1.8} aria-hidden />
              <span>Lainnya</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  )
}

// ============================================================
// Sheet "Lainnya" / akun (mobile)
// ============================================================
function Sheet({
  konfigurasi,
  pathname,
  mode,
  tutup,
}: {
  konfigurasi: KonfigurasiShell
  pathname: string
  mode: 'lainnya' | 'akun'
  tutup: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { menu } = konfigurasi
  const sisa = menu.length > MAKS_SLOT ? menu.slice(MAKS_SLOT - 1) : []
  // Sub-menu dari menu yang ada di bottom nav juga ditampilkan di sini.
  const subDiUtama = menu
    .slice(0, menu.length > MAKS_SLOT ? MAKS_SLOT - 1 : menu.length)
    .flatMap((m) => (m.anak ?? []).filter((a) => a.href !== m.href))

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('a,button')?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && tutup()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [tutup])

  const itemLink = (label: string, href: string, Ikon: React.ComponentType<{ className?: string; strokeWidth?: number }>) => (
    <Link
      key={href + label}
      href={href}
      className="qa-item"
      aria-current={pathname === href ? 'page' : undefined}
      onClick={tutup}
    >
      <Ikon className="qa-item__icon" strokeWidth={1.8} />
      <span className="qa-item__label">{label}</span>
    </Link>
  )

  return (
    <>
      <button type="button" aria-label="Tutup" className="qa-sheet-bg" onClick={tutup} />
      <div className="qa-sheet" role="dialog" aria-modal="true" aria-label={mode === 'akun' ? 'Akun' : 'Menu lainnya'} ref={ref}>
        <div className="qa-sheet__judul flex items-center justify-between">
          <div>
            <div className="qa-eyebrow-dark">{konfigurasi.peran}</div>
            {konfigurasi.nama && <div className="text-white text-sm font-medium">{konfigurasi.nama}</div>}
            {konfigurasi.subjudul && <div className="qa-brand-sub">{konfigurasi.subjudul}</div>}
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="qa-mhead__btn" style={{ display: 'grid', marginLeft: 0 }}>
            <X size={20} />
          </button>
        </div>

        {mode === 'lainnya' && (
          <nav aria-label="Menu lainnya">
            {sisa.map((m) => (
              <div key={m.href + m.label}>
                {itemLink(m.label, m.href, IKON[m.ikon])}
                {(m.anak ?? [])
                  .filter((a) => a.href !== m.href)
                  .map((a) => itemLink(`↳ ${a.label}`, a.href, IKON.pengaturan))}
              </div>
            ))}
            {subDiUtama.map((a) => itemLink(a.label, a.href, IKON.pengaturan))}
            <div className="qa-sheet__garis" />
          </nav>
        )}

        {konfigurasi.kembali && itemLink(konfigurasi.kembali.label, konfigurasi.kembali.href, ArrowLeft)}
        <GantiPassword className="qa-item" onBuka={() => {}}>
          <KeyRound className="qa-item__icon" strokeWidth={1.8} aria-hidden />
          <span className="qa-item__label">Ganti password</span>
        </GantiPassword>
        <form action={logout}>
          <button type="submit" className="qa-item">
            <LogOut className="qa-item__icon" strokeWidth={1.8} aria-hidden />
            <span className="qa-item__label">Keluar dari sistem</span>
          </button>
        </form>
      </div>
    </>
  )
}
