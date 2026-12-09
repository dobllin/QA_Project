-- ============================================================
-- Jadwal madrasah: BADAL (guru pengganti sementara, per tanggal)
--
-- Jalankan SEKALI di Supabase SQL Editor (aman diulang).
-- Hanya menambah 1 tabel baru; tabel lain tidak diubah.
--
-- Satu baris = satu sesi pada satu tanggal digantikan guru lain.
-- Sesi = sel jadwal tetap (sel_id) ATAU pertemuan mapel umum
-- (pertemuan_id), tepat salah satu. Jadwal tetap tidak berubah.
-- ============================================================

create table if not exists public.jadwal_badal (
  id               bigint generated always as identity primary key,
  institusi_id     bigint not null references public.institusi(id) on delete cascade,
  jadwal_id        bigint not null references public.jadwal(id) on delete cascade,
  tanggal          date   not null,
  sel_id           bigint references public.jadwal_sel(id) on delete cascade,
  pertemuan_id     bigint references public.jadwal_pertemuan(id) on delete cascade,
  pengajar_asli_id bigint references public.jadwal_pengajar(id) on delete set null,
  pengganti_id     bigint not null references public.jadwal_pengajar(id) on delete cascade,
  alasan           text   not null default '',
  dibuat_oleh      uuid,
  created_at       timestamptz not null default now(),
  constraint jadwal_badal_satu_sumber check ((sel_id is null) <> (pertemuan_id is null)),
  constraint jadwal_badal_sel_unik unique (sel_id, tanggal),
  constraint jadwal_badal_pertemuan_unik unique (pertemuan_id, tanggal)
);

create index if not exists jadwal_badal_inst_tgl on public.jadwal_badal (institusi_id, tanggal);
create index if not exists jadwal_badal_jadwal_tgl on public.jadwal_badal (jadwal_id, tanggal);
create index if not exists jadwal_badal_pengganti on public.jadwal_badal (pengganti_id, tanggal);
create index if not exists jadwal_badal_asli on public.jadwal_badal (pengajar_asli_id, tanggal);

alter table public.jadwal_badal enable row level security;

-- Muat ulang cache API supaya tabel langsung terbaca.
notify pgrst, 'reload schema';
