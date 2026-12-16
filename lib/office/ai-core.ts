import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { MEETING_TIDY_PROMPT, composePrompt } from './meeting-note'

export { composePrompt }
export type AiProvider = 'openai' | 'gemini' | 'anthropic' | 'custom'
// `name` labels a custom API; built-in formats leave it empty.
export type AiConnection = { provider: AiProvider; name?: string; endpoint: string; model: string }
export type AiFeature = keyof typeof AI_FEATURES

export const AI_PROVIDERS: { id: AiProvider; label: string; endpoint: string }[] = [
  { id: 'openai', label: 'Kompatibel OpenAI (chat/completions)', endpoint: 'https://api.openai.com/v1/chat/completions' },
  { id: 'gemini', label: 'Google Gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent' },
  { id: 'anthropic', label: 'Anthropic Messages', endpoint: 'https://api.anthropic.com/v1/messages' },
  // Custom APIs are called in the OpenAI-compatible shape (Bearer key, chat/completions body).
  { id: 'custom', label: 'Custom', endpoint: '' },
]

export function aiSettingsError(input: { provider: AiProvider; name?: string }) {
  return input.provider === 'custom' && !input.name?.trim() ? 'Nama API wajib diisi untuk format Custom.' : null
}

// Every AI-backed menu registers its pre-built prompt here; admins may override the text.
export const AI_FEATURES = {
  meeting_tidy: { label: 'Rapat · Rapihkan dengan AI', defaultPrompt: MEETING_TIDY_PROMPT },
} as const

export function promptFor(feature: AiFeature, custom: string | null | undefined) {
  return custom?.trim() ? custom : AI_FEATURES[feature].defaultPrompt
}

function keyFrom(secret: string) { return Buffer.from(hkdfSync('sha256', secret, 'office-ai', 'api-key', 32)) }

export function sealKey(apiKey: string, secret: string) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv)
  const data = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()])
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')}`
}

export function openKey(sealed: string, secret: string) {
  const raw = Buffer.from(sealed.replace(/^v1\./, ''), 'base64')
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

const PRIVATE_V4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./]
// shortcut: blocks literal private hosts only, not DNS that resolves to them; admin-only setting, upgrade to resolve-and-check if non-admins ever set endpoints.
export function validEndpoint(value: string) {
  let url: URL
  try { url = new URL(value) } catch { return false }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || /\.(local|localhost|internal)$/.test(host) || !host.includes('.') && !host.includes(':')) return false
  if (PRIVATE_V4.some(pattern => pattern.test(host))) return false
  // IPv6: only global unicast (2000::/3) outside 6to4, which can embed a private v4 address; mapped ::ffff: forms are refused.
  if (host.includes(':') && (!/^[23][0-9a-f]{3}:/.test(host) || host.startsWith('2002:'))) return false
  return true
}

// A stored API key follows endpoint edits on the same host only; a new host must come with the key typed again.
export function keyRequiredFor(previousEndpoint: string | null, nextEndpoint: string) {
  if (!previousEndpoint) return true
  try { return new URL(previousEndpoint).host !== new URL(nextEndpoint).host } catch { return true }
}

export function buildRequest(connection: AiConnection, apiKey: string, content: string): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const url = connection.endpoint.replaceAll('{model}', encodeURIComponent(connection.model))
  // Gemini Interactions API (newer models such as gemini-4-*) takes {model, input}; generateContent takes contents.
  if (connection.provider === 'gemini' && /\/interactions\/?$/.test(new URL(url).pathname)) return { url, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: { model: connection.model, input: content } }
  if (connection.provider === 'gemini') return { url, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: { contents: [{ role: 'user', parts: [{ text: content }] }], generationConfig: { temperature: 0.2 } } }
  if (connection.provider === 'anthropic') return { url, headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, body: { model: connection.model, max_tokens: 8000, temperature: 0.2, messages: [{ role: 'user', content }] } }
  return { url, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: { model: connection.model, temperature: 0.2, messages: [{ role: 'user', content }] } }
}

type Json = Record<string, unknown>
export function extractText(provider: AiProvider, body: Json): string {
  const b = body as { steps?: { type?: string; content?: { type?: string; text?: string }[] }[]; choices?: { message?: { content?: string } }[]; candidates?: { content?: { parts?: { text?: string }[] } }[]; content?: { type?: string; text?: string }[] }
  // Interactions API: text lives in steps[type=model_output].content[type=text]; thought steps are skipped.
  if (provider === 'gemini' && Array.isArray(b.steps)) return b.steps.filter(step => step.type === 'model_output').flatMap(step => step.content ?? []).filter(part => part.type === 'text').map(part => part.text ?? '').join('')
  if (provider === 'gemini') return b.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('') ?? ''
  if (provider === 'anthropic') return b.content?.filter(part => part.type === 'text').map(part => part.text ?? '').join('') ?? ''
  return b.choices?.[0]?.message?.content ?? ''
}

// The provider's own error text (Gemini, OpenAI and Anthropic all use error.message), cut short and with the key masked.
export function providerReason(body: unknown, apiKey: string) {
  const first = Array.isArray(body) ? body[0] : body
  const message = (first as { error?: { message?: unknown } } | null)?.error?.message
  if (typeof message !== 'string') return ''
  return (apiKey ? message.replaceAll(apiKey, '[key]') : message).replace(/\s+/g, ' ').trim().slice(0, 300)
}

// Prompts per feature: the built-in one plus admin-made ones; at most one admin-made prompt is active.
export const MAX_PROMPTS_PER_FEATURE = 20
export type PromptVariant = { id: string; name: string; prompt: string; active: boolean; updated_at: string }
export type PromptItem = { id: string | null; name: string; prompt: string; active: boolean; builtin: boolean; updated_at: string | null }

export function activePrompt(feature: AiFeature, variants: PromptVariant[]) {
  return promptFor(feature, variants.find(row => row.active)?.prompt)
}

export function promptList(feature: AiFeature, variants: PromptVariant[]): PromptItem[] {
  const builtin: PromptItem = { id: null, name: 'Bawaan', prompt: AI_FEATURES[feature].defaultPrompt, active: !variants.some(row => row.active), builtin: true, updated_at: null }
  return [builtin, ...variants.map(row => ({ ...row, builtin: false }))]
}
