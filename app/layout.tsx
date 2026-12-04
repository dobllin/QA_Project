import type { Metadata } from 'next'
import { Fraunces, Inter } from 'next/font/google'
import './globals.css'
import PembaruanOtomatis from './components/pembaruan-otomatis'

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  axes: ['opsz', 'SOFT'],
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Sistem Pesantren',
  description: 'Manajemen pesantren, RA, dan TPQ',
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  // Konten boleh sampai ke tepi layar iPhone; area aman diatur lewat
  // env(safe-area-inset-*) (header atas & tab bar bawah).
  viewportFit: 'cover' as const,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id" className={`${fraunces.variable} ${inter.variable}`}>
      <body>
        {children}
        <PembaruanOtomatis />
      </body>
    </html>
  )
}