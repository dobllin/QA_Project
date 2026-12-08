// Unit test logika template deskripsi rapor (fungsi murni).
// Jalankan: npm test   (Node ≥ 22.18 menjalankan .ts langsung)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isiPlaceholder,
  placeholderAsing,
  teksDeskripsi,
  sumberDeskripsi,
  konteksBaris,
  kategoriSaran,
  kategoriRendah,
  ringkasKategori,
  cocokTarget,
  kolomManual,
  SARAN_DEFAULT,
  TEMPLATE_CONTOH,
} from '../lib/rapor/deskripsi.ts'

const ctx = konteksBaris({
  nama: 'Aisyah',
  periode: { semester: 1, tahun_ajaran: '2025/2026' },
  label: 'Tajwid',
  kitab: 'تحفة الأطفال',
  nilai: 86.5,
  predikat: 'Baik',
})

test('semua placeholder diganti', () => {
  const t = '{nama} – {mapel} – {kitab} – {nilai} – {predikat} – {semester}'
  assert.equal(isiPlaceholder(t, ctx), 'Aisyah – Tajwid – تحفة الأطفال – 86,5 – Baik – Semester 1 (Ganjil) 2025/2026')
})

test('hasil tidak pernah menyisakan {…}, termasuk placeholder asing & data kosong', () => {
  const out = isiPlaceholder('Halo {nama}, {asing} nilai {nilai} {  NAMA }.', konteksBaris({ nama: 'Ali' }))
  assert.equal(out, 'Halo Ali, nilai Ali.')
  assert.doesNotMatch(out, /[{}]/)
  for (const t of TEMPLATE_CONTOH) assert.doesNotMatch(isiPlaceholder(t.teks, ctx), /[{}]/)
})

test('{mapel} jatuh ke kitab bila label kosong (sub-baris)', () => {
  assert.equal(isiPlaceholder('{mapel}', konteksBaris({ nama: 'A', kitab: 'رياض الصالحين' })), 'رياض الصالحين')
})

test('placeholderAsing mendeteksi yang tidak dikenal', () => {
  assert.deepEqual(placeholderAsing('{nama} {Nilai} {kelas} {x}'), ['{kelas}', '{x}'])
  assert.deepEqual(placeholderAsing('tanpa placeholder'), [])
})

test('urutan teks: manual > template > otomatis > kosong', () => {
  const tpl = { template_id: 1, template_teks: '{nama} lancar.' }
  assert.equal(teksDeskripsi({ ...tpl, keterangan_manual: 'Teks guru' }, 'mahad', ctx, 'Baik'), 'Teks guru')
  assert.equal(teksDeskripsi(tpl, 'mahad', ctx, 'Baik'), 'Aisyah lancar.')
  assert.equal(teksDeskripsi({}, 'formal', ctx, 'Capaian otomatis'), 'Capaian otomatis')
  assert.equal(teksDeskripsi(null, 'perkembangan', ctx), '')
})

test('perkembangan memakai kolom catatan', () => {
  assert.equal(kolomManual('perkembangan'), 'catatan')
  assert.equal(kolomManual('formal'), 'keterangan_manual')
  const s = { template_id: 2, template_teks: 'x', catatan: 'manual', keterangan_manual: 'abaikan' }
  assert.equal(teksDeskripsi(s, 'perkembangan', ctx), 'manual')
  assert.deepEqual(sumberDeskripsi(s, 'perkembangan'), { manual: true, template: true, override: true })
})

test('target template', () => {
  assert.ok(cocokTarget('semua', 'formal'))
  assert.ok(cocokTarget('capaian', 'formal'))
  assert.ok(!cocokTarget('capaian', 'mahad'))
  assert.ok(cocokTarget('catatan', 'perkembangan'))
})

test('saran kategori dari nilai', () => {
  assert.equal(kategoriSaran(90, SARAN_DEFAULT), 'Lancar')
  assert.equal(kategoriSaran(75, SARAN_DEFAULT), 'Cukup lancar')
  assert.equal(kategoriSaran(70, SARAN_DEFAULT), 'Kurang lancar')
  assert.equal(kategoriSaran(10, SARAN_DEFAULT), 'Perlu mengulang')
  assert.equal(kategoriSaran(null, SARAN_DEFAULT), null)
  assert.ok(kategoriRendah('Kurang lancar', SARAN_DEFAULT))
  assert.ok(!kategoriRendah('Lancar', SARAN_DEFAULT))
})

test('ringkasan kelas', () => {
  const k = [...Array(20).fill('Lancar'), ...Array(3).fill('Kurang lancar'), 'Perlu mengulang']
  assert.equal(ringkasKategori(k), '24 santri: 20 Lancar, 3 Kurang lancar, 1 Perlu mengulang')
  assert.equal(ringkasKategori(['Lancar', null], 'murid'), '2 murid: 1 Lancar, 1 tanpa template')
})
