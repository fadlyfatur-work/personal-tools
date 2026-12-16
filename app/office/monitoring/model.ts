import type { Monitor } from '@/lib/operations/types'

export const MONITOR_DEFAULTS = { expected_statuses: [200], interval_seconds: 300, timeout_ms: 10000, failure_threshold: 3, recovery_threshold: 2 }

export function isPublicHttpUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' } catch { return false }
}

export function nameFromUrl(value: string) {
  try { return new URL(value).hostname } catch { return '' }
}

export function monitorWizardCanNext(step: 0 | 1 | 2, d: { serviceId: string; environmentId: string; url: string; name: string }) {
  if (step === 0) return Boolean(d.serviceId)
  if (step === 1) return Boolean(d.environmentId)
  return isPublicHttpUrl(d.url) && Boolean(d.name.trim())
}

export function groupByService<M extends { service_id: string }>(monitors: M[], services: { id: string; name: string }[]) {
  return services
    .map(service => ({ service, monitors: monitors.filter(monitor => monitor.service_id === service.id) }))
    .filter(group => group.monitors.length)
    .sort((a, b) => a.service.name.localeCompare(b.service.name, 'id'))
}

export function monitorPayload(m: Monitor, patch: Partial<Monitor> = {}) {
  const next = { ...m, ...patch }
  return { action: 'update', id: m.id, revision: m.revision, data: { service_id: next.service_id, environment_id: next.environment_id, name: next.name, url: next.url, expected_statuses: next.expected_statuses, interval_seconds: next.interval_seconds, timeout_ms: next.timeout_ms, failure_threshold: next.failure_threshold, recovery_threshold: next.recovery_threshold, active: next.active, maintenance: next.maintenance, maintenance_note: next.maintenance_note } }
}
