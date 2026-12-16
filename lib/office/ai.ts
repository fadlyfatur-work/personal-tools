import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ToolsError } from '@/lib/tools/server'
import { AI_FEATURES, buildRequest, composePrompt, extractText, openKey, promptFor, sealKey, aiSettingsError, keyRequiredFor, providerReason, validEndpoint, type AiConnection, type AiFeature, type AiProvider } from './ai-core'

// OFFICE_AI_SECRET is optional; the key is derived per purpose, so sharing the documents secret is safe.
function secret() {
  const value = process.env.OFFICE_AI_SECRET || process.env.DOCUMENTS_SESSION_SECRET
  if (!value || value.length < 32) throw new ToolsError(503, 'Rahasia server untuk kunci AI belum diatur.', 'AI_SECRET_MISSING')
  return value
}

function dbError(error: { message: string } | null) { if (error) throw new ToolsError(503, 'Pengaturan AI belum dapat dibaca. Pastikan migrasi office_ai sudah dijalankan.', 'AI_STORE_FAILED') }

export async function aiStatus() {
  const { data, error } = await supabaseAdmin.from('office_ai_settings').select('provider,name,endpoint,model,updated_at').eq('id', 1).maybeSingle()
  dbError(error)
  return data as (AiConnection & { updated_at: string }) | null
}

export async function aiAdminView() {
  const [settings, prompts] = await Promise.all([aiStatus(), supabaseAdmin.from('office_ai_prompts').select('feature,prompt,updated_at')])
  dbError(prompts.error)
  const custom = new Map((prompts.data ?? []).map(row => [row.feature as string, row]))
  return {
    settings: settings && { ...settings, key_set: true },
    prompts: (Object.keys(AI_FEATURES) as AiFeature[]).map(feature => ({ feature, label: AI_FEATURES[feature].label, default_prompt: AI_FEATURES[feature].defaultPrompt, prompt: promptFor(feature, custom.get(feature)?.prompt), custom: custom.has(feature), updated_at: custom.get(feature)?.updated_at ?? null })),
  }
}

export async function saveAiSettings(input: { provider: AiProvider; name?: string; endpoint: string; model: string; api_key?: string }, userId: string) {
  const invalid = aiSettingsError(input)
  if (invalid) throw new ToolsError(400, invalid, 'VALIDATION_FAILED')
  if (!validEndpoint(input.endpoint)) throw new ToolsError(400, 'Endpoint harus alamat https publik.', 'AI_ENDPOINT_INVALID')
  const row: Record<string, unknown> = { id: 1, provider: input.provider, name: input.provider === 'custom' ? input.name!.trim() : '', endpoint: input.endpoint, model: input.model, updated_by: userId, updated_at: new Date().toISOString() }
  if (input.api_key) row.key_ciphertext = sealKey(input.api_key, secret())
  else {
    const { data: current, error: readError } = await supabaseAdmin.from('office_ai_settings').select('endpoint, key_ciphertext').eq('id', 1).maybeSingle()
    dbError(readError)
    if (!current?.key_ciphertext) throw new ToolsError(400, 'API key wajib diisi saat pertama kali menyimpan.', 'AI_KEY_REQUIRED')
    if (keyRequiredFor(current.endpoint, input.endpoint)) throw new ToolsError(400, 'Host endpoint berubah. Isi ulang API key untuk endpoint baru.', 'AI_KEY_REQUIRED')
  }
  const { error } = input.api_key
    ? await supabaseAdmin.from('office_ai_settings').upsert(row)
    : await supabaseAdmin.from('office_ai_settings').update(row).eq('id', 1)
  dbError(error)
}

export async function saveAiPrompt(feature: AiFeature, prompt: string | null, userId: string) {
  const { error } = prompt === null
    ? await supabaseAdmin.from('office_ai_prompts').delete().eq('feature', feature)
    : await supabaseAdmin.from('office_ai_prompts').upsert({ feature, prompt, updated_by: userId, updated_at: new Date().toISOString() })
  dbError(error)
}

async function call(content: string) {
  const { data, error } = await supabaseAdmin.from('office_ai_settings').select('provider,endpoint,model,key_ciphertext').eq('id', 1).maybeSingle()
  dbError(error)
  if (!data) throw new ToolsError(503, 'Koneksi AI belum diatur admin.', 'AI_DISABLED')
  let apiKey: string
  try { apiKey = openKey(data.key_ciphertext, secret()) } catch { throw new ToolsError(503, 'API key AI tidak dapat dibuka. Simpan ulang di Pengaturan AI.', 'AI_KEY_INVALID') }
  const request = buildRequest(data as AiConnection, apiKey, content)
  const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: JSON.stringify(request.body), signal: AbortSignal.timeout(45000), cache: 'no-store', redirect: 'error' }).catch(() => null)
  if (response?.status === 429) throw new ToolsError(429, 'Kuota AI habis. Coba lagi nanti.', 'RATE_LIMITED')
  if (!response?.ok) {
    const reason = response ? providerReason(await response.json().catch(() => null), apiKey) : ''
    throw new ToolsError(502, `Layanan AI menolak permintaan${response ? ` (${response.status})` : ''}${reason ? `: ${reason}` : ''}. Periksa Pengaturan AI.`, 'AI_FAILED')
  }
  const text = extractText((data as AiConnection).provider, await response.json().catch(() => ({})))
  if (!text.trim()) throw new ToolsError(502, 'AI tidak mengembalikan teks. Coba lagi.', 'AI_FAILED')
  return text
}

export async function runAiFeature(feature: AiFeature, text: string) {
  const { data, error } = await supabaseAdmin.from('office_ai_prompts').select('prompt').eq('feature', feature).maybeSingle()
  dbError(error)
  return call(composePrompt(promptFor(feature, data?.prompt), text))
}

export function testAiConnection() { return call('Balas hanya dengan kata: OK') }
