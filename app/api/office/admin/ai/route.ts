import { z } from 'zod'
import { ToolsError, getToolsContext, readToolsJson, toolsJson, toolsRoute } from '@/lib/tools/server'
import { AI_FEATURES } from '@/lib/office/ai-core'
import { activatePrompt, aiAdminView, deletePrompt, savePrompt, saveAiSettings, testAiConnection } from '@/lib/office/ai'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const features = Object.keys(AI_FEATURES) as [keyof typeof AI_FEATURES, ...(keyof typeof AI_FEATURES)[]]
const schema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('settings'), provider: z.enum(['openai', 'gemini', 'anthropic', 'custom']), name: z.string().trim().max(100).optional(), endpoint: z.string().trim().url().max(500), model: z.string().trim().min(1).max(200), api_key: z.string().trim().max(1000).optional() }),
  z.object({ type: z.literal('prompt_save'), feature: z.enum(features), id: z.string().uuid().optional(), name: z.string().trim().min(1).max(80), prompt: z.string().trim().min(1).max(8000) }),
  z.object({ type: z.literal('prompt_delete'), feature: z.enum(features), id: z.string().uuid() }),
  z.object({ type: z.literal('prompt_activate'), feature: z.enum(features), id: z.string().uuid().nullable() }),
])

export function GET(request: Request) {
  return toolsRoute(request, async () => { await getToolsContext(request, { suiteAdmin: true }); return toolsJson(await aiAdminView()) })
}

export function PUT(request: Request) {
  return toolsRoute(request, async () => {
    const context = await getToolsContext(request, { suiteAdmin: true, write: true })
    const parsed = schema.safeParse(await readToolsJson(request, 40_000))
    if (!parsed.success) throw new ToolsError(400, 'Isian pengaturan AI belum lengkap atau tidak valid.', 'VALIDATION_FAILED')
    if (parsed.data.type === 'settings') await saveAiSettings({ ...parsed.data, api_key: parsed.data.api_key || undefined }, context.userId)
    else if (parsed.data.type === 'prompt_save') { const savedId = await savePrompt(parsed.data.feature, parsed.data, context.userId); return toolsJson({ ...(await aiAdminView()), saved_id: savedId }) }
    else if (parsed.data.type === 'prompt_delete') await deletePrompt(parsed.data.feature, parsed.data.id)
    else await activatePrompt(parsed.data.feature, parsed.data.id)
    return toolsJson(await aiAdminView())
  })
}

export function POST(request: Request) {
  return toolsRoute(request, async () => {
    await getToolsContext(request, { suiteAdmin: true, write: true })
    const reply = await testAiConnection()
    return toolsJson({ ok: true, reply: reply.slice(0, 200) })
  })
}
