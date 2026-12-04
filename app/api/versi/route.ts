// ============================================================
// FILE: app/api/versi/route.ts
//
// Mengembalikan ID versi deploy yang sedang aktif di server.
// Dipakai komponen <PembaruanOtomatis /> untuk mendeteksi deploy baru
// lalu me-reload tab yang masih membuka versi lama.
// Di lokal (next dev) nilainya 'dev' → tidak pernah memicu reload.
// ============================================================

export const dynamic = 'force-dynamic'

export function GET() {
  const v =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    'dev'
  return Response.json(
    { v },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  )
}
