-- ============================================================
-- TEMPLATE DESKRIPSI RAPOR
--
-- Jalankan SEKALI di Supabase → SQL Editor (setelah rapor.sql).
-- Aman dijalankan ulang. Tidak mengubah/menghapus data yang ada:
--  - tabel baru rapor_template
--  - SATU kolom baru boleh-kosong di rapor_nilai: template_id
--    (teks manual tetap memakai kolom lama keterangan_manual / catatan)
--  - template contoh untuk tiap institusi yang belum punya template
-- ============================================================

create table if not exists public.rapor_template (
  id bigint generated always as identity primary key,
  institusi_id bigint not null references public.institusi(id) on delete cascade,
  -- null = template bersama (dikelola admin institusi); terisi = milik guru tsb.
  pemilik_id uuid references auth.users(id) on delete cascade,
  nama text not null,
  kategori text not null,
  teks text not null,
  target text not null default 'semua'
    check (target in ('capaian', 'keterangan', 'catatan', 'semua')),
  urutan int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rapor_template_institusi_idx
  on public.rapor_template (institusi_id, pemilik_id);

-- Akses hanya dari server (service role); hak akses dicek di aplikasi.
alter table public.rapor_template enable row level security;

-- Template yang dipakai per sel rapor. Hapus template → sel kembali kosong
-- (teks manual guru, kalau ada, tetap utuh).
alter table public.rapor_nilai
  add column if not exists template_id bigint references public.rapor_template(id) on delete set null;
create index if not exists rapor_nilai_template_idx on public.rapor_nilai (template_id);

-- Template contoh (bersama), hanya untuk institusi yang BELUM punya template.
-- Semuanya bisa diedit atau dihapus admin.
insert into public.rapor_template (institusi_id, pemilik_id, nama, kategori, teks, target, urutan)
select i.id, null, t.nama, t.kategori, t.teks, 'semua', t.urutan
from public.institusi i
cross join (values
  (1, 'Lancar', 'Lancar',
   'Alhamdulillah, {nama} sudah lancar dalam {mapel}. Semoga terus istiqamah dan mempertahankan semangat belajarnya.'),
  (2, 'Cukup lancar', 'Cukup lancar',
   '{nama} cukup lancar dalam {mapel}. Dengan latihan yang rutin, insyaAllah hasilnya akan semakin baik.'),
  (3, 'Kurang lancar', 'Kurang lancar',
   '{nama} masih perlu meningkatkan kelancaran dalam {mapel}. Latihan rutin dengan bimbingan pengajar sangat dianjurkan.'),
  (4, 'Perlu mengulang', 'Perlu mengulang',
   '{nama} perlu mengulang beberapa materi {mapel} agar pemahamannya lebih kuat.'),
  (5, 'Perlu pendampingan', 'Perlu pendampingan',
   '{nama} memerlukan pendampingan lebih dalam {mapel}. Dukungan dan semangat dari orang tua di rumah sangat membantu.')
) as t(urutan, nama, kategori, teks)
where not exists (select 1 from public.rapor_template x where x.institusi_id = i.id);
