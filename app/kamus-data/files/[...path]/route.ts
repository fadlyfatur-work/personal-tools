import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { isKamusTokenValid, readKamusCookie } from '@/lib/kamusDataAuth'

export const dynamic = 'force-dynamic'

const ROOT = path.join(process.cwd(), 'kamus-data-files')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!await isKamusTokenValid(readKamusCookie(request))) return Response.redirect(new URL('/kamus-data', request.url), 303)
  const file = path.resolve(ROOT, ...(await params).path)
  const type = TYPES[path.extname(file).toLowerCase()]
  if (!file.startsWith(ROOT + path.sep) || !type) return new Response('Tidak ditemukan.', { status: 404 })
  try {
    return new Response(new Uint8Array(await readFile(file)), { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store' } })
  } catch {
    return new Response('Tidak ditemukan.', { status: 404 })
  }
}
