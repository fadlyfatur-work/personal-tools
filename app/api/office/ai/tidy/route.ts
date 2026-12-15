import { z } from 'zod'
import { ToolsError, getToolsContext, readToolsJson, toolsJson, toolsRoute } from '@/lib/tools/server'
import { rateLimit } from '@/lib/rateLimit'
import { parseTidy, tidyPrompt } from '@/lib/office/meeting-note'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const schema = z.object({ text: z.string().trim().min(1).max(20000) })

export function GET(request: Request) {
  return toolsRoute(request, async () => { await getToolsContext(request); return toolsJson({ enabled: Boolean(process.env.GEMINI_API_KEY) }) })
}

export function POST(request: Request) {
  return toolsRoute(request, async () => {
    const context = await getToolsContext(request, { write: true })
    const key = process.env.GEMINI_API_KEY
    if (!key) throw new ToolsError(503, 'Rapihkan dengan AI belum diaktifkan.', 'AI_DISABLED')
    const parsed = schema.safeParse(await readToolsJson(request, 100_000))
    if (!parsed.success) throw new ToolsError(400, 'Deskripsi kosong atau lebih dari 20.000 karakter.', 'VALIDATION_FAILED')
    const limit = await rateLimit(`office-ai-tidy:${context.userId}`, 20, 10 * 60 * 1000)
    if (!limit.ok) throw new ToolsError(429, 'Terlalu sering merapikan. Coba lagi beberapa menit.', 'RATE_LIMITED', limit.retryAfter)
    const model = process.env.OFFICE_AI_MODEL || process.env.FINTRACK_GEMINI_MODEL || 'gemini-3.1-flash-lite'
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: tidyPrompt(parsed.data.text) }] }], generationConfig: { temperature: 0.2 } }),
      signal: AbortSignal.timeout(45000),
      cache: 'no-store',
    }).catch(() => null)
    if (response?.status === 429) throw new ToolsError(429, 'Kuota AI habis. Coba lagi nanti.', 'RATE_LIMITED')
    if (!response?.ok) throw new ToolsError(502, 'AI belum dapat merapikan teks. Coba lagi.', 'AI_FAILED')
    const body = await response.json().catch(() => null)
    const raw = body?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? '').join('') ?? ''
    try { return toolsJson({ text: parseTidy(raw, parsed.data.text) }) }
    catch (error) { throw new ToolsError(502, error instanceof Error ? error.message : 'AI belum dapat merapikan teks.', 'AI_FAILED') }
  })
}
