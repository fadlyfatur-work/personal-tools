import path from 'node:path'
import { KAMUS_BUCKET } from '@/lib/kamusData'
import { isKamusTokenValid, readKamusCookie } from '@/lib/kamusDataAuth'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
}

// Tombol kembali disisipkan saat file disajikan, jadi file HTML sumber tetap tidak diubah.
const BACK_TO_MENU = '<a href="/menu" id="kd-back-to-menu" aria-label="Kembali ke menu aplikasi" style="position:fixed;right:16px;bottom:16px;z-index:2147483647;display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:8px 14px;border-radius:999px;background:#191b20;color:#f2f1ee;font:500 14px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;text-decoration:none;box-shadow:0 2px 10px rgba(25,27,32,.25)"><svg width="16" height="16" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224 128a8 8 0 0 1-8 8H59.31l58.35 58.34a8 8 0 0 1-11.32 11.32l-72-72a8 8 0 0 1 0-11.32l72-72a8 8 0 0 1 11.32 11.32L59.31 120H216a8 8 0 0 1 8 8Z"/></svg>Menu aplikasi</a><style>#kd-back-to-menu:hover{background:#245fc6!important}#kd-back-to-menu:focus-visible{outline:2px solid #245fc6;outline-offset:3px}@media print{#kd-back-to-menu{display:none!important}}</style>'

function withBackButton(html: string) {
  const index = html.toLowerCase().lastIndexOf('</body>')
  return index === -1 ? html + BACK_TO_MENU : html.slice(0, index) + BACK_TO_MENU + html.slice(index)
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!await isKamusTokenValid(readKamusCookie(request))) return Response.redirect(new URL('/kamus-data-fitur', request.url), 303)
  const parts = (await params).path
  const extension = path.extname(parts.at(-1) || '').toLowerCase()
  const type = TYPES[extension]
  if (!type || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\'))) return new Response('Tidak ditemukan.', { status: 404 })
  const { data, error } = await supabaseAdmin.storage.from(KAMUS_BUCKET).download(parts.join('/'))
  if (error || !data) return new Response('Tidak ditemukan.', { status: 404 })
  const headers = { 'Content-Type': type, 'Cache-Control': 'private, no-store' }
  if (extension === '.html') return new Response(withBackButton(await data.text()), { headers })
  return new Response(new Uint8Array(await data.arrayBuffer()), { headers })
}
