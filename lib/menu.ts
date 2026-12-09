// ============================================================
// FILE: lib/menu.ts
//
// Konfigurasi menu per peran. Shell (app/components/shell/app-shell.tsx)
// TIDAK menulis menu sendiri; ia hanya merender daftar dari sini.
//
// CARA MENAMBAH MENU BARU
//   Tambahkan satu entri { label, href, ikon } di fungsi peran yang
//   sesuai. Ikon diambil dari daftar IkonMenu (lihat
//   app/components/shell/ikon.tsx; tambahkan di sana bila perlu ikon baru).
//   Untuk dropdown, isi `anak: [{ label, href }]`.
//
// File ini dipakai server (layout) maupun client (shell), jadi isinya
// harus data murni (string), bukan komponen.
// ============================================================

import type { Istilah } from './istilah'

export type IkonMenu =
  | 'beranda'
  | 'santri'
  | 'pengguna'
  | 'institusi'
  | 'perangkat'
  | 'kategori'
  | 'kehadiran'
  | 'laporan'
  | 'rapor'
  | 'target'
  | 'recap'
  | 'pengaturan'
  | 'jadwal'

export type SubMenu = { label: string; href: string }

export type MenuItem = {
  label: string
  /** Label singkat untuk bottom nav mobile (maks ±10 huruf). */
  labelPendek?: string
  href: string
  ikon: IkonMenu
  /** true = aktif hanya bila path persis sama (mis. halaman Ringkasan). */
  exact?: boolean
  /** Isi = menu dropdown. */
  anak?: SubMenu[]
}

export type KonfigurasiShell = {
  /** Label peran di sidebar, mis. "SUPER ADMIN". */
  peran: string
  /** Teks kecil di bawah "QAIS", mis. nama institusi. */
  subjudul?: string
  /** Nama pengguna + keterangan peran (footer sidebar). */
  nama?: string
  peranDetail?: string
  menu: MenuItem[]
  /** Link kembali (mis. ke dashboard super admin / pilih institusi lain). */
  kembali?: { label: string; href: string }
}

export function menuSuperAdmin(): MenuItem[] {
  return [
    { label: 'Ringkasan', href: '/super', ikon: 'beranda', exact: true },
    { label: 'Semua santri', labelPendek: 'Santri', href: '/super/santri', ikon: 'santri' },
    { label: 'Pengguna', href: '/super/pengguna', ikon: 'pengguna' },
    { label: 'Institusi', href: '/super/institusi', ikon: 'institusi' },
    { label: 'Perangkat ajar', labelPendek: 'Perangkat', href: '/super/perangkat', ikon: 'perangkat' },
    { label: 'Jadwal madrasah', labelPendek: 'Jadwal', href: '/super/jadwal', ikon: 'jadwal' },
  ]
}

/** Menu admin institusi & guru. Label dan urutan sama seperti sebelumnya. */
export function menuInstitusi(opts: { institusiId: number; isAdmin: boolean; istilah: Istilah }): MenuItem[] {
  const base = `/institusi/${opts.institusiId}`
  const { isAdmin, istilah } = opts
  const menu: MenuItem[] = [
    { label: 'Ringkasan', href: base, ikon: 'beranda', exact: true },
    {
      label: isAdmin ? `Semua ${istilah.murid}` : `${istilah.Murid} saya`,
      labelPendek: istilah.Murid,
      href: `${base}/santri`,
      ikon: 'santri',
    },
  ]
  if (isAdmin) {
    menu.push(
      { label: 'Kategori', href: `${base}/kategori`, ikon: 'kategori' },
      { label: 'Kehadiran', labelPendek: 'Hadir', href: `${base}/kehadiran`, ikon: 'kehadiran' }
    )
  }
  menu.push({
    label: isAdmin ? 'Laporan' : 'Laporan & absensi',
    labelPendek: 'Laporan',
    href: `${base}/laporan`,
    ikon: 'laporan',
  })
  menu.push(
    isAdmin
      ? {
          label: 'Rapor',
          href: `${base}/rapor`,
          ikon: 'rapor',
          anak: [
            { label: 'Daftar rapor', href: `${base}/rapor` },
            { label: 'Absen mapel', href: `${base}/rapor/absen` },
            { label: 'Deskripsi kelas', href: `${base}/rapor/deskripsi` },
            { label: 'Template deskripsi', href: `${base}/rapor/template` },
            { label: 'Pengaturan rapor', href: `${base}/rapor/pengaturan` },
          ],
        }
      : {
          label: 'Rapor',
          href: `${base}/rapor`,
          ikon: 'rapor',
          anak: [
            { label: 'Daftar rapor', href: `${base}/rapor` },
            { label: 'Absen mapel', href: `${base}/rapor/absen` },
            { label: 'Deskripsi kelas', href: `${base}/rapor/deskripsi` },
            { label: 'Template deskripsi', href: `${base}/rapor/template` },
          ],
        }
  )
  menu.push({
    label: 'Jadwal',
    href: `${base}/jadwal`,
    ikon: 'jadwal',
    anak: isAdmin
      ? [
          { label: 'Jadwal madrasah', href: `${base}/jadwal` },
          { label: 'Mapel umum', href: `${base}/jadwal/mapel` },
          { label: 'Pengajar', href: `${base}/jadwal/pengajar` },
          { label: 'Info & catatan', href: `${base}/jadwal/info` },
          { label: 'Riwayat badal', href: `${base}/jadwal/badal` },
          { label: 'Jadwal saya', href: `${base}/jadwal/saya` },
        ]
      : [
          { label: 'Jadwal madrasah', href: `${base}/jadwal` },
          { label: 'Jadwal saya', href: `${base}/jadwal/saya` },
          { label: 'Mapel umum', href: `${base}/jadwal/mapel` },
          { label: 'Pengajar', href: `${base}/jadwal/pengajar` },
          { label: 'Info & catatan', href: `${base}/jadwal/info` },
          { label: 'Riwayat badal', href: `${base}/jadwal/badal` },
        ],
  })
  menu.push({ label: 'Target', href: `${base}/target`, ikon: 'target' })
  if (istilah.isPondok) {
    menu.push({ label: 'Recap poin', labelPendek: 'Recap', href: `${base}/recap`, ikon: 'recap' })
  }
  return menu
}

// ---------- pencocokan route aktif ----------
const cocok = (pathname: string, href: string, exact?: boolean) =>
  pathname === href || (!exact && pathname.startsWith(href.endsWith('/') ? href : href + '/'))

/** Indeks menu utama yang aktif (href terpanjang yang cocok), -1 bila tidak ada. */
export function indeksAktif(menu: MenuItem[], pathname: string): number {
  let best = -1
  let len = -1
  menu.forEach((m, i) => {
    const kandidat = [{ href: m.href, exact: m.exact }, ...(m.anak ?? []).map((a) => ({ href: a.href, exact: false }))]
    for (const k of kandidat) {
      if (cocok(pathname, k.href, k.exact) && k.href.length > len) {
        best = i
        len = k.href.length
      }
    }
  })
  return best
}

/** href sub-menu yang aktif (terpanjang yang cocok). */
export function anakAktif(item: MenuItem, pathname: string): string | null {
  let best: string | null = null
  for (const a of item.anak ?? []) {
    if (cocok(pathname, a.href) && (!best || a.href.length > best.length)) best = a.href
  }
  return best
}
