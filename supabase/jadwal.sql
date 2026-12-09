-- ============================================================
-- JADWAL MADRASAH + MAPEL UMUM
--
-- Jalankan SEKALI di Supabase → SQL Editor. Aman dijalankan ulang.
-- Hanya MENAMBAH tabel baru (awalan jadwal_). Tidak ada tabel lama
-- yang diubah atau dihapus.
--
-- Semua tabel dibaca/ditulis lewat service role dari server; hak akses
-- dicek di aplikasi (lib/jadwal/server.ts). RLS aktif tanpa policy =
-- tertutup untuk akses langsung dari browser.
-- ============================================================

-- Pengaturan per institusi.
create table if not exists public.jadwal_pengaturan (
  institusi_id bigint primary key references public.institusi(id) on delete cascade,
  -- Mapel umum: wajib berapa pertemuan per minggu per jenjang.
  pertemuan_per_minggu int not null default 2 check (pertemuan_per_minggu between 1 and 14),
  -- 'peringatan' = tetap boleh disimpan; 'blokir' = ditolak saat simpan.
  aturan text not null default 'peringatan' check (aturan in ('peringatan', 'blokir')),
  minggu_per_semester int not null default 18 check (minggu_per_semester between 1 and 30),
  -- Guru (user id) yang boleh mengedit jadwal selain admin.
  editor_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Satu jadwal = satu tahun ajaran × satu kelompok.
create table if not exists public.jadwal (
  id bigint generated always as identity primary key,
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  tahun_ajaran text not null,                 -- contoh: 2026/2027
  kelompok text not null check (kelompok in ('AKHWAT', 'IKHWAN')),
  judul text not null default '',
  -- Tanggal mulai semester (untuk menentukan "minggu ke-" rotasi mapel).
  mulai_sem1 date,
  mulai_sem2 date,
  -- Blok pendukung (daftar yang bisa diedit):
  pic jsonb not null default '[]',            -- [{ peran, nama }]
  ekskul jsonb not null default '[]',         -- [{ nama, hari, jam, pengajar }]
  catatan jsonb not null default '[]',        -- [ "teks NB", ... ]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institusi_id, tahun_ajaran, kelompok)
);

create table if not exists public.jadwal_jenjang (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null references public.jadwal(id) on delete cascade,
  nama text not null,                         -- contoh: Wustha 1
  kelas text not null default '',
  urutan int not null default 0
);
create index if not exists jadwal_jenjang_jadwal_idx on public.jadwal_jenjang (jadwal_id);

-- Pengajar per institusi: akun guru (user_id) atau "pengajar lain" (nama saja).
create table if not exists public.jadwal_pengajar (
  id bigint generated always as identity primary key,
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  nama text not null default '',              -- nama pengajar lain / cadangan nama akun
  warna text not null default 'hijau',
  mapel text not null default '',             -- mapel yang diampu (teks bebas)
  created_at timestamptz not null default now(),
  unique (institusi_id, user_id)
);

-- Baris waktu jadwal.
create table if not exists public.jadwal_slot (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null references public.jadwal(id) on delete cascade,
  tipe text not null check (tipe in ('kegiatan_bersama', 'per_jenjang', 'istirahat')),
  mulai time not null,
  selesai time not null,
  judul text not null default '',             -- isi bawaan (kegiatan bersama / istirahat)
  hari smallint[] not null default '{1,2,3,4,5,6}',  -- 1=Senin … 7=Ahad
  urutan int not null default 0
);
create index if not exists jadwal_slot_jadwal_idx on public.jadwal_slot (jadwal_id);

-- Isi sel. jenjang_id null = isi bersama untuk hari itu (menimpa judul slot).
create table if not exists public.jadwal_sel (
  id bigint generated always as identity primary key,
  slot_id bigint not null references public.jadwal_slot(id) on delete cascade,
  hari smallint not null check (hari between 1 and 7),
  jenjang_id bigint references public.jadwal_jenjang(id) on delete cascade,
  kegiatan text not null default '',
  pengajar_id bigint references public.jadwal_pengajar(id) on delete set null,
  unique nulls not distinct (slot_id, hari, jenjang_id)
);
create index if not exists jadwal_sel_slot_idx on public.jadwal_sel (slot_id);
create index if not exists jadwal_sel_pengajar_idx on public.jadwal_sel (pengajar_id);

-- Mapel umum per jenjang.
create table if not exists public.jadwal_mapel (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null references public.jadwal(id) on delete cascade,
  jenjang_id bigint not null references public.jadwal_jenjang(id) on delete cascade,
  nama text not null,                         -- contoh: Kimia
  grup text not null default '',              -- contoh: IPA
  pengajar_id bigint references public.jadwal_pengajar(id) on delete set null,
  urutan int not null default 0
);
create index if not exists jadwal_mapel_jenjang_idx on public.jadwal_mapel (jenjang_id);

-- Pola mingguan mapel umum: hari + jam tiap pertemuan.
create table if not exists public.jadwal_mapel_pola (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null references public.jadwal(id) on delete cascade,
  jenjang_id bigint not null references public.jadwal_jenjang(id) on delete cascade,
  hari smallint not null check (hari between 1 and 7),
  mulai time not null,
  selesai time not null,
  urutan int not null default 0
);
create index if not exists jadwal_mapel_pola_jenjang_idx on public.jadwal_mapel_pola (jenjang_id);

-- Pertemuan nyata per minggu (mapel bergiliran). Relasi lengkap supaya
-- nanti bisa dipakai rapor: jadwal (tahun ajaran, kelompok), jenjang,
-- semester, minggu, mapel, pengajar.
create table if not exists public.jadwal_pertemuan (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null references public.jadwal(id) on delete cascade,
  jenjang_id bigint not null references public.jadwal_jenjang(id) on delete cascade,
  pola_id bigint not null references public.jadwal_mapel_pola(id) on delete cascade,
  semester smallint not null check (semester in (1, 2)),
  minggu_ke int not null check (minggu_ke between 1 and 30),
  mapel_id bigint references public.jadwal_mapel(id) on delete set null,
  pengajar_id bigint references public.jadwal_pengajar(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (pola_id, semester, minggu_ke)
);
create index if not exists jadwal_pertemuan_jadwal_idx on public.jadwal_pertemuan (jadwal_id, semester, minggu_ke);

alter table public.jadwal_pengaturan enable row level security;
alter table public.jadwal enable row level security;
alter table public.jadwal_jenjang enable row level security;
alter table public.jadwal_pengajar enable row level security;
alter table public.jadwal_slot enable row level security;
alter table public.jadwal_sel enable row level security;
alter table public.jadwal_mapel enable row level security;
alter table public.jadwal_mapel_pola enable row level security;
alter table public.jadwal_pertemuan enable row level security;
