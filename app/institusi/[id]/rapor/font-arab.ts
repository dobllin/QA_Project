import { Amiri } from 'next/font/google'

// Font Arab untuk kitab & kop rapor. Amiri mendukung harakat dan
// huruf tersambung (RTL) dengan baik, di layar maupun saat dicetak.
export const fontArab = Amiri({
  subsets: ['arabic', 'latin'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-arab',
})
