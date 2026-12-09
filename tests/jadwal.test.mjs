// Unit test logika jadwal madrasah (fungsi murni).
// Jalankan: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  keMenit,
  labelDurasi,
  rentangJam,
  cekPertemuan,
  cariBentrok,
  saranRotasi,
  hitungTampil,
  mingguKe,
  posisiMinggu,
  tahunAjaranSekarang,
  tahunAjaranSebelum,
  taValid,
  warnaBerikut,
  CONTOH_SLOT,
} from '../lib/jadwal/inti.ts'
import { susunTabel, agendaHari, isiSel } from '../lib/jadwal/inti.ts'

test('waktu & durasi', () => {
  assert.equal(keMenit('07:30'), 450)
  assert.equal(keMenit('07.30'), 450)
  assert.equal(keMenit('07:30:00'), 450)
  assert.ok(Number.isNaN(keMenit('25:00')))
  assert.equal(labelDurasi('07:00', '07:30'), '30 mnt')
  assert.equal(labelDurasi('07:30', '09:30'), '2 jam')
  assert.equal(labelDurasi('11:30', '12:45'), '1 j 15 mnt')
  assert.equal(rentangJam('13:00:00', '14:00:00'), '13.00–14.00')
})

test('tahun ajaran', () => {
  assert.equal(tahunAjaranSekarang(new Date(2026, 11, 9)), '2026/2027')
  assert.equal(tahunAjaranSekarang(new Date(2027, 2, 1)), '2026/2027')
  assert.equal(tahunAjaranSebelum('2026/2027'), '2025/2026')
  assert.ok(taValid('2026/2027'))
  assert.ok(!taValid('2026/2028'))
})

test('aturan 2x seminggu = peringatan, bukan error', () => {
  assert.deepEqual(cekPertemuan(2, 2), { ok: true, pesan: null })
  const kurang = cekPertemuan(1, 2)
  assert.equal(kurang.ok, false)
  assert.match(kurang.pesan, /kurang/)
  assert.match(cekPertemuan(3, 2).pesan, /lebih/)
  // angka aturan dari pengaturan, bukan hardcode
  assert.equal(cekPertemuan(3, 3).ok, true)
})

test('bentrok pengajar: hari & jam tumpang tindih', () => {
  const s = (kunci, pengajarId, hari, mulai, selesai, minggu = null) => ({ kunci, pengajarId, hari, mulai, selesai, label: kunci, minggu })
  const hasil = cariBentrok([
    s('a', 1, 1, '07:30', '08:30'),
    s('b', 1, 1, '08:00', '09:00'), // bentrok dengan a
    s('c', 1, 1, '08:30', '09:30'), // menempel a, bukan bentrok; bentrok dgn b
    s('d', 2, 1, '07:30', '08:30'), // pengajar lain
    s('e', 1, 2, '07:30', '08:30'), // hari lain
  ])
  const pasangan = hasil.map((x) => [x.a.kunci, x.b.kunci].sort().join(''))
  assert.deepEqual(pasangan.sort(), ['ab', 'bc'])
  // pertemuan mingguan berbeda minggu tidak bentrok
  const minggu = cariBentrok([s('x', 1, 1, '13:00', '14:00', '1-1'), s('y', 1, 1, '13:00', '14:00', '1-2')])
  assert.equal(minggu.length, 0)
  // jadwal tetap vs pertemuan minggu tertentu → bentrok
  assert.equal(cariBentrok([s('x', 1, 1, '13:00', '14:00'), s('y', 1, 1, '13:30', '14:00', '1-2')]).length, 1)
})

test('saran rotasi merata & tanpa mapel ganda dalam seminggu', () => {
  const mapel = [1, 2, 3, 4, 5, 6].map((id) => ({ id, pengajarId: id * 10 }))
  const isi = saranRotasi(mapel, [100, 101], 18)
  assert.equal(isi.length, 36)
  const c = hitungTampil(isi, mapel.map((m) => m.id))
  assert.deepEqual([...c.values()], [6, 6, 6, 6, 6, 6])
  for (let w = 1; w <= 18; w++) {
    const ids = isi.filter((x) => x.minggu === w).map((x) => x.mapelId)
    assert.equal(new Set(ids).size, ids.length)
  }
  assert.equal(isi[0].pengajarId, 10)
  // 11 mapel ulya, 18 minggu × 2 → selisih maksimal 1
  const ulya = Array.from({ length: 11 }, (_, i) => ({ id: i + 1, pengajarId: null }))
  const cu = [...hitungTampil(saranRotasi(ulya, [1, 2], 18), ulya.map((m) => m.id)).values()]
  assert.ok(Math.max(...cu) - Math.min(...cu) <= 1)
  assert.deepEqual(saranRotasi([], [1], 4), [])
})

test('minggu ke- & posisi semester', () => {
  assert.equal(mingguKe('2026-07-13', new Date(2026, 6, 13)), 1)
  assert.equal(mingguKe('2026-07-13', new Date(2026, 6, 19)), 1)
  assert.equal(mingguKe('2026-07-13', new Date(2026, 6, 20)), 2)
  assert.equal(mingguKe('2026-07-15', new Date(2026, 6, 13)), 1) // mulai Rabu → dihitung dari Senin
  assert.equal(mingguKe('2026-07-13', new Date(2026, 6, 1)), null)
  assert.equal(mingguKe(null), null)
  assert.deepEqual(posisiMinggu({ mulai_sem1: '2026-07-13', mulai_sem2: '2027-01-11' }, 18, new Date(2026, 6, 21)), { semester: 1, minggu: 2 })
  assert.deepEqual(posisiMinggu({ mulai_sem1: '2026-07-13', mulai_sem2: '2027-01-11' }, 18, new Date(2027, 0, 12)), { semester: 2, minggu: 1 })
})

test('warna pengajar berikut tidak dobel', () => {
  assert.equal(warnaBerikut([]), 'hijau')
  assert.equal(warnaBerikut(['hijau']), 'biru')
})

// ---------- tabel ----------
const jenjang = [
  { id: 1, nama: 'Wustha 1', kelas: '', urutan: 0 },
  { id: 2, nama: 'Wustha 2', kelas: '', urutan: 1 },
  { id: 3, nama: 'Ulya', kelas: '', urutan: 2 },
]
const slot = [
  { id: 10, tipe: 'kegiatan_bersama', mulai: '07:00', selesai: '07:30', judul: 'Doa', hari: [1, 2, 3, 4, 5, 6], urutan: 0 },
  { id: 11, tipe: 'per_jenjang', mulai: '13:00', selesai: '14:00', judul: '', hari: [1, 2, 3, 4, 5, 6], urutan: 1 },
  { id: 12, tipe: 'istirahat', mulai: '09:30', selesai: '10:00', judul: 'Istirahat', hari: [1, 2, 3, 4, 5], urutan: 2 },
]
const data = {
  slot,
  jenjang,
  sel: [
    { id: 1, slotId: 11, hari: 2, jenjangId: 1, kegiatan: 'Tahsin', pengajarId: 7 },
    { id: 2, slotId: 11, hari: 6, jenjangId: null, kegiatan: 'Giat asrama', pengajarId: null },
    { id: 3, slotId: 10, hari: 6, jenjangId: null, kegiatan: "Halaqoh Qur'an", pengajarId: null },
  ],
  pola: [{ id: 50, jenjangId: 1, hari: 1, mulai: '13:00', selesai: '14:00', urutan: 0 }],
  pertemuanMingguIni: [{ id: 1, polaId: 50, jenjangId: 1, semester: 1, minggu: 1, mapelId: 900, pengajarId: 8 }],
  mapel: [{ id: 900, jenjangId: 1, nama: 'Matematika', grup: '', pengajarId: null, urutan: 0 }],
}
const HARI6 = [1, 2, 3, 4, 5, 6]

test('tabel: kegiatan bersama digabung ke samping (colspan), Sabtu beda isi', () => {
  const baris = susunTabel(data, HARI6, jenjang)
  const doa = baris.find((b) => b.slot.id === 10)
  assert.equal(doa.sel.length, 2)
  assert.equal(doa.sel[0].colspan, 5)
  assert.equal(doa.sel[0].teks, 'Doa')
  assert.equal(doa.sel[1].teks, "Halaqoh Qur'an")
  // istirahat tidak aktif Sabtu → libur, tidak ikut digabung
  const ist = baris.find((b) => b.slot.id === 12)
  assert.equal(ist.sel[0].colspan, 5)
  assert.equal(ist.sel[1].jenis, 'libur')
})

test('tabel: per jenjang = 3 baris; isi bersama Sabtu rowspan 3; sel kosong tidak dikarang', () => {
  const baris = susunTabel(data, HARI6, jenjang).filter((b) => b.slot.id === 11)
  assert.equal(baris.length, 3)
  assert.ok(baris[0].pertama && !baris[1].pertama)
  const sabtu = baris[0].sel.find((s) => s.hari === 6)
  assert.equal(sabtu.rowspan, 3)
  assert.equal(sabtu.teks, 'Giat asrama')
  assert.equal(baris[1].sel.length, 5) // Sabtu sudah diwakili rowspan
  const senW1 = baris[0].sel.find((s) => s.hari === 1)
  assert.equal(senW1.jenis, 'mapel_umum')
  assert.equal(senW1.teks, 'Mapel umum: Matematika')
  assert.equal(senW1.pengajarId, 8)
  assert.equal(baris[0].sel.find((s) => s.hari === 2).teks, 'Tahsin')
  const kosong = baris[2].sel.find((s) => s.hari === 3)
  assert.equal(kosong.jenis, 'kosong')
  assert.equal(kosong.teks, '')
})

test('tabel: filter satu jenjang', () => {
  const baris = susunTabel(data, HARI6, [jenjang[2]]).filter((b) => b.slot.id === 11)
  assert.equal(baris.length, 1)
  assert.equal(baris[0].sel.find((s) => s.hari === 6).rowspan, 1)
})

test('agenda HP: urut jam, hari libur dilewati', () => {
  const ag = agendaHari(data, 6, 1)
  assert.deepEqual(ag.map((a) => a.slot.id), [10, 11])
  assert.equal(isiSel(data, slot[1], 1, 2).jenis, 'kosong')
})

test('isian awal: jam slot valid & urut', () => {
  let akhir = 0
  for (const s of CONTOH_SLOT) {
    assert.ok(keMenit(s.mulai) >= akhir, s.judul)
    assert.ok(keMenit(s.selesai) > keMenit(s.mulai))
    akhir = keMenit(s.selesai)
  }
})

// ---------- badal ----------
import { isoValid, tambahHari, hariIso, seninIso, mingguKeIso, tanggalHariDiMinggu, labelTanggal } from '../lib/jadwal/inti.ts'

test('tanggal ISO: hari, Senin, tambah hari lintas bulan/tahun', () => {
  assert.equal(hariIso('2026-12-09'), 3) // Rabu
  assert.equal(hariIso('2026-12-13'), 7) // Ahad
  assert.equal(seninIso('2026-12-13'), '2026-12-07')
  assert.equal(seninIso('2026-12-07'), '2026-12-07')
  assert.equal(tambahHari('2026-12-30', 3), '2027-01-02')
  assert.equal(tanggalHariDiMinggu('2026-12-09', 1), '2026-12-07')
  assert.equal(tanggalHariDiMinggu('2026-12-09', 6), '2026-12-12')
  assert.ok(isoValid('2026-02-28'))
  assert.ok(!isoValid('2026-02-30'))
  assert.ok(!isoValid('14/12/2026'))
  assert.match(labelTanggal('2026-12-14'), /^Senin, 14 Des/)
})

test('minggu ke- dari tanggal ISO (mulai semester hari Rabu → minggu mulai Senin)', () => {
  assert.equal(mingguKeIso('2026-07-15', '2026-07-13'), 1)
  assert.equal(mingguKeIso('2026-07-15', '2026-07-20'), 2)
  assert.equal(mingguKeIso('2026-07-15', '2026-07-12'), null)
  assert.equal(mingguKeIso(null, '2026-07-20'), null)
})

test('tabel: sel & mapel umum yang dibadal ditandai, tidak digabung', () => {
  const d = {
    ...data,
    badal: [
      { id: 1, tanggal: '2026-12-08', selId: 1, pertemuanId: null, pengajarAsliId: 7, penggantiId: 9, alasan: '' },
      { id: 2, tanggal: '2026-12-07', selId: null, pertemuanId: 1, pengajarAsliId: 8, penggantiId: 9, alasan: 'sakit' },
    ],
  }
  const baris = susunTabel(d, HARI6, jenjang).filter((b) => b.slot.id === 11)
  const selasa = baris[0].sel.find((s) => s.hari === 2)
  assert.equal(selasa.selId, 1)
  assert.equal(selasa.badal?.penggantiId, 9)
  assert.equal(selasa.pengajarId, 7) // pengajar asli tetap
  const senin = baris[0].sel.find((s) => s.hari === 1)
  assert.equal(senin.pertemuanId, 1)
  assert.equal(senin.badal?.alasan, 'sakit')
  // sel lain tidak ikut tertandai
  assert.equal(baris[1].sel.find((s) => s.hari === 2).badal, undefined)
})
