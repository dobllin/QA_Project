'use client'

export default function TombolCetak() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      style={{
        background: '#1E3830',
        color: '#FAF6EA',
        border: 0,
        borderRadius: 8,
        padding: '8px 16px',
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      Cetak / Simpan PDF
    </button>
  )
}
