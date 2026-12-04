// Tailwind v4 membungkus semua gaya di dalam @layer. Browser lama
// (Chrome < 99, iOS Safari < 15.4, Samsung Internet lama, sebagian
// browser bawaan aplikasi) tidak mengenal @layer dan MEMBUANG seluruh
// bloknya → halaman tampil sebagai teks HTML polos.
// postcss-cascade-layers "meratakan" @layer jadi CSS biasa dengan urutan
// prioritas yang sama, jadi tampilan di browser baru tidak berubah.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    "@csstools/postcss-cascade-layers": {},
  },
};

export default config;
