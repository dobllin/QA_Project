// Peta nama ikon menu -> ikon outline Lucide. Tambah ikon baru di sini.
import {
  BarChart3,
  BookOpenCheck,
  Building2,
  CalendarCheck,
  CalendarDays,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Settings,
  Shapes,
  Sparkles,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { IkonMenu } from '@/lib/menu'

export const IKON: Record<IkonMenu, LucideIcon> = {
  beranda: LayoutDashboard,
  santri: GraduationCap,
  pengguna: Users,
  institusi: Building2,
  perangkat: Sparkles,
  kategori: Shapes,
  kehadiran: CalendarCheck,
  laporan: FileText,
  rapor: BookOpenCheck,
  target: Target,
  recap: Trophy,
  pengaturan: Settings,
  jadwal: CalendarDays,
}

export const IkonStat = BarChart3
