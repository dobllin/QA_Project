-- ============================================================
-- FITUR RAPOR / LAPORAN SANTRI
--
-- Jalankan SEKALI di Supabase → SQL Editor.
-- Aman dijalankan ulang (pakai IF NOT EXISTS) dan TIDAK menghapus
-- atau mengubah data yang sudah ada. Hanya menambah:
--   - 3 kolom opsional di tabel santri (nisn, no_induk, no_absen)
--   - 4 tabel baru: rapor_periode, rapor_pengaturan, rapor, rapor_nilai
--
-- Semua tabel baru memakai RLS tanpa policy: hanya bisa diakses dari
-- server (service role). Pengecekan hak akses guru/admin dilakukan
-- di server action aplikasi.
-- ============================================================

-- 1. Identitas tambahan santri (boleh kosong) ------------------
alter table public.santri add column if not exists nisn text;
alter table public.santri add column if not exists no_induk text;
alter table public.santri add column if not exists no_absen text;

-- 2. Periode / semester ---------------------------------------
create table if not exists public.rapor_periode (
  id bigint generated always as identity primary key,
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  tahun_ajaran text not null,                -- contoh: 2025/2026
  semester smallint not null check (semester in (1, 2)),
  tanggal_mulai date not null,
  tanggal_selesai date not null,
  -- Batas akhir nilai untuk rapor UTS. Kosong = pakai tanggal_selesai.
  tanggal_uts date,
  created_at timestamptz not null default now(),
  unique (institusi_id, tahun_ajaran, semester),
  check (tanggal_selesai >= tanggal_mulai)
);

-- 3. Pengaturan rapor per institusi ---------------------------
-- config (jsonb) berisi: kop, logo, kota, skala predikat, template
-- capaian, daftar baris tiap dokumen (termasuk kitab Arab), dan
-- mapping kajian (kategori) -> baris rapor. Bentuknya didefinisikan
-- di lib/rapor/template.ts; nilai yang belum diisi memakai default.
create table if not exists public.rapor_pengaturan (
  institusi_id bigint primary key references public.institusi(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Rapor (satu per santri x periode x dokumen x jenis penilaian)
create table if not exists public.rapor (
  id uuid primary key default gen_random_uuid(),
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  santri_id uuid not null references public.santri(id) on delete cascade,
  periode_id bigint not null references public.rapor_periode(id) on delete restrict,
  jenis_dokumen text not null check (jenis_dokumen in ('perkembangan', 'formal', 'mahad')),
  jenis_penilaian text not null check (jenis_penilaian in ('uts', 'uas')),
  status text not null default 'draft' check (status in ('draft', 'final')),
  -- Isian non-tabel: tanggal, penandatangan, ekskul, peringkat, dll.
  data jsonb not null default '{}'::jsonb,
  ditarik_pada timestamptz,
  dibuat_oleh uuid,
  difinalisasi_oleh uuid,
  difinalisasi_pada timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (santri_id, periode_id, jenis_dokumen, jenis_penilaian)
);
create index if not exists rapor_institusi_periode_idx
  on public.rapor (institusi_id, periode_id, jenis_dokumen, jenis_penilaian);

-- 5. Nilai per sel ---------------------------------------------
-- Nilai yang dipakai = nilai_manual kalau ada, kalau tidak nilai_otomatis.
-- Tarik ulang hanya menimpa nilai_otomatis; nilai_manual tidak disentuh.
create table if not exists public.rapor_nilai (
  id bigint generated always as identity primary key,
  rapor_id uuid not null references public.rapor(id) on delete cascade,
  baris_key text not null,
  kolom text not null default 'nilai',       -- 'nilai' | 'uts'
  nilai_otomatis numeric(6, 2),
  nilai_manual numeric(6, 2),
  predikat_manual text,                      -- override huruf/predikat
  keterangan_manual text,                    -- override keterangan/capaian
  pilihan text,                              -- dokumen perkembangan: kurang/cukup/baik/sangat_baik
  catatan text,
  sumber jsonb,                              -- jejak hitungan otomatis
  updated_at timestamptz not null default now(),
  unique (rapor_id, baris_key, kolom)
);

alter table public.rapor_periode enable row level security;
alter table public.rapor_pengaturan enable row level security;
alter table public.rapor enable row level security;
alter table public.rapor_nilai enable row level security;
