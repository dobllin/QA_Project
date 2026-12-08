-- ============================================================
-- ABSEN PER MATA PELAJARAN (untuk rekap kehadiran per mapel di rapor)
--
-- Jalankan SEKALI di Supabase → SQL Editor (setelah rapor.sql).
-- Aman dijalankan ulang. TIDAK mengubah tabel kehadiran harian /
-- halaqoh yang sudah ada — ini tabel terpisah.
--
-- Daftar mapel = baris rapor (Rapor → Pengaturan), dikenali lewat
-- jenis_dokumen + baris_key.
-- ============================================================

create table if not exists public.kehadiran_mapel (
  id bigint generated always as identity primary key,
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  santri_id uuid not null references public.santri(id) on delete cascade,
  jenis_dokumen text not null check (jenis_dokumen in ('formal', 'mahad')),
  baris_key text not null,
  tanggal date not null,
  status text not null check (status in ('hadir', 'izin', 'sakit', 'alpha')),
  keterangan text,
  dicatat_oleh uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (santri_id, jenis_dokumen, baris_key, tanggal)
);
create index if not exists kehadiran_mapel_cari_idx
  on public.kehadiran_mapel (institusi_id, jenis_dokumen, baris_key, tanggal);

-- Akses hanya dari server (service role); hak akses dicek di aplikasi.
alter table public.kehadiran_mapel enable row level security;
