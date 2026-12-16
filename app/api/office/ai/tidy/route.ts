import { z } from 'zod'
import { ToolsError, getToolsContext, readToolsJson, toolsJson, toolsRoute } from '@/lib/tools/server'
import { rateLimit } from '@/lib/rateLimit'
import { parseTidy } from '@/lib/office/meeting-note'
import { aiStatus, runAiFeature } from '@/lib/office/ai'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const schema = z.object({ text: z.string().trim().min(1).max(20000) })

export function GET(request: Request) {
  return toolsRoute(request, async () => { await getToolsContext(request); return toolsJson({ enabled: Boolean(await aiStatus()) }) })
}

export function POST(request: Request) {
  return toolsRoute(request, async () => {
    const context = await getToolsContext(request, { write: true })
    const parsed = schema.safeParse(await readToolsJson(request, 100_000))
    if (!parsed.success) throw new ToolsError(400, 'Deskripsi kosong atau lebih dari 20.000 karakter.', 'VALIDATION_FAILED')
    const limit = await rateLimit(`office-ai-tidy:${context.userId}`, 20, 10 * 60 * 1000)
    if (!limit.ok) throw new ToolsError(429, 'Terlalu sering merapikan. Coba lagi beberapa menit.', 'RATE_LIMITED', limit.retryAfter)
    const raw = await runAiFeature('meeting_tidy', parsed.data.text)
    try { return toolsJson({ text: parseTidy(raw, parsed.data.text) }) }
    catch (error) { throw new ToolsError(502, error instanceof Error ? error.message : 'AI belum dapat merapikan teks.', 'AI_FAILED') }
  })
}
