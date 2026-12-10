export const AHSP_REGULATION = 'SE 47/2026'
export const AHSP_ACTIVE_REGULATIONS = ['SE 47/2026', 'PERMEN 08/2023']
export const AHSP_ARCHIVED_REGULATION = 'SE 182/2025'
export const AHSP_CATALOG_REGULATIONS = [...AHSP_ACTIVE_REGULATIONS, AHSP_ARCHIVED_REGULATION, 'SPTJM']
export const AHSP_ARCHIVE_NOTICE = 'Digantikan oleh SE 47/2026'
export const sipastiLabels = { database_only: 'Hanya ada di Database', sipasti_only: 'Hanya ada di SIPASTI', both: 'Verfied' } as const
export const verificationLabels = { verified: 'Verified', needs_review: 'Need re-verified' } as const
export type AhspVerificationStatus = keyof typeof verificationLabels
export function ahspVerificationStatus(item: { verification_status?: AhspVerificationStatus | null }): AhspVerificationStatus {
  return item.verification_status === 'verified' ? 'verified' : 'needs_review'
}
export const reconciliationLabels: Record<string, string> = {
  cocok: 'Cocok', berbeda: 'Berbeda', belum_ditemukan: 'Belum ditemukan',
  perlu_ditinjau: 'Perlu ditinjau', hanya_regulasi: 'Hanya di regulasi',
}
export type AhspComponent = {
  id: string; group: 'tenaga' | 'bahan' | 'alat' | 'smkk'; name: string; code: string;
  unit: string; coefficient: number | null; expression: string; sourceLine: string;
  description?: string; variables?: { code: string; name: string; unit: string; coefficient: number | null; expression: string; final_value: number | string | null; description: string; var_description: string }[];
}
export type AhspItem = {
  id: string; code: string; name: string; unit: string; field: string; division: string;
  regulation: string; ahsp_type: string; regulation_status: string;
  sipasti_status?: keyof typeof sipastiLabels | null;
  verification_status?: AhspVerificationStatus; verification_notes?: string[];
  analysis_origin?: 'pdf' | 'sipasti' | 'manual';
  master_provenance?: { source_name?: string; source_sha256?: string; submission_id?: string; source_reference?: string; checked_at: string; matched: boolean; differences: { kind: string; name?: string; before?: unknown; after?: unknown }[] } | null;
  analysis_target_id?: string | null; analysis_reference?: AhspAnalysisReference | null;
  reconciliation_status: string; reconciliation_notes: string[];
  source_id: string | null; page_from: number | null; page_to: number | null;
  printed_page: string; analysis_status: 'extracted' | 'needs_review' | 'unavailable';
  components: AhspComponent[]; source_text: string; overhead_min: number | null;
  overhead_max: number | null; master_rows: number[]; output_quantity: number;
}
export type AhspAnalysisReference = {
  target_item_id: string | null; target_code: string; target_regulation: string; target_name: string;
  status: 'verified' | 'review' | 'missing'; source_id: string; source_page: number; citation: string;
  notes: string[]; source_fingerprint?: string; target_fingerprint?: string;
}
export type AhspVersion = Pick<AhspItem, 'id' | 'code' | 'name' | 'unit' | 'field' | 'division' | 'regulation' | 'ahsp_type' | 'analysis_status' | 'source_id' | 'page_from' | 'page_to' | 'sipasti_status' | 'analysis_reference' | 'verification_status' | 'verification_notes'>
export type AhspSummary = AhspVersion & { matched_components?: string[]; versions?: AhspVersion[] }
export function ahspAnalysisFingerprint(item: AhspItem) {
  return JSON.stringify([item.id, item.code, item.name, item.unit, item.regulation, item.source_id, item.page_from, item.page_to,
    item.analysis_status, item.output_quantity, item.overhead_min, item.overhead_max,
    item.components.map(c => [c.group, c.name, c.code, c.unit, c.coefficient, c.expression]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))])
}
export function canUseAhspReference(item: AhspItem, target: AhspItem | null) {
  const ref = item.analysis_reference
  return !!(ref?.status === 'verified' && target && item.analysis_target_id === target.id && ref.target_item_id === target.id
    && ref.target_code === target.code && ref.target_regulation === target.regulation && target.analysis_status === 'extracted'
    && target.components.length && ref.source_fingerprint === ahspAnalysisFingerprint(item) && ref.target_fingerprint === ahspAnalysisFingerprint(target))
}
export type AhspSource = { id: string; title: string; annex: string; url: string; page_count: number; checked_at: string; sha256: string; assets: { url: string; page_start: number; page_end: number }[] }
export type AhspOptions = {
  total: number; version_total?: number; fields: string[]; divisions: { field: string; division: string }[];
  units: string[]; statuses: { status: string; count: number }[];
  analysis: { status: string; count: number }[]; sources: AhspSource[];
  types?: AhspTypeCount[];
  field_counts?: { field: string; count: number | null }[];
}
export type AhspTypeCount = { type: string; count: number }
export type AhspSearchStats = {
  input_count: number; found_terms: number; exact_found_terms: number; like_found_terms: number;
  exact_total: number; like_total: number; filtered_catalog_total: number; catalog_total: number;
  terms: { term: string; exact_count: number; like_count: number }[]; match: 'like' | 'exact' | 'phrases';
}
export function ahspTypeLabel(type: string) { return type || 'Belum teridentifikasi' }
const differenceKinds: Record<string, string> = { name: 'Nama pekerjaan', unit: 'Satuan pekerjaan', coefficient_difference: 'Koefisien berbeda', old_component_only: 'Komponen lama tidak ditemukan di data SIPASTI', component_multiplicity: 'Jumlah komponen sejenis berbeda' }
// Reconciliation differences hold text, counts, or coefficient lists; show them as readable text.
export function formatAhspDifference(difference: { kind: string; name?: string; before?: unknown; after?: unknown }) {
  const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 10 })
  const read = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return 'kosong'
    if (typeof value === 'number') return number.format(value)
    if (Array.isArray(value)) return value.length ? value.map(read).join('; ') : 'kosong'
    if (typeof value === 'object') return Object.values(value).map(read).join(', ')
    return String(value)
  }
  const title = `${differenceKinds[difference.kind] ?? 'Perbedaan lain'}${difference.name ? `: ${difference.name}` : ''}`
  const values = [difference.before !== undefined && `Sebelumnya: ${read(difference.before)}`, difference.after !== undefined && `SIPASTI: ${read(difference.after)}`].filter(Boolean)
  return [title, ...values].join(' · ')
}
export function formatAhspItemCopy(item: Pick<AhspItem, 'field' | 'code' | 'name' | 'unit' | 'regulation'>) {
  return [item.field, item.code, item.name, item.unit, item.regulation]
    .map(value => (value ?? '').replace(/[\t\r\n]+/g, ' ')).join(', ')
}
export type CalculationInput = { volume: number | null; overhead: number | null; prices: Record<string, number | null>; coefficients: Record<string, number | null> }

export function parseAhspSearch(value: string, match = 'like'): string[] {
  const terms: string[] = []
  let current = ''; let depth = 0; let quoted = false
  if (match === 'phrases') value = value.replace(/[“”]/g, '"')
  const flush = () => { const term = current.replace(/\s+/g, ' ').trim(); if (term) terms.push(term); current = '' }
  for (let index = 0; index < value.length; index++) {
    const char = value[index]
    if (match === 'phrases' && char === '"') { flush(); quoted = !quoted; continue }
    if (quoted) { current += char; continue }
    if (char === '(') depth++
    if (char === ')') depth = Math.max(0, depth - 1)
    if (char === '\n' || char === '\r' || char === '\\' || (depth === 0 && (char === ';' || (match === 'phrases' && /\s/.test(char))))) flush()
    else current += char
  }
  flush()
  const unique = new Map<string, string>()
  for (const term of terms) {
    const key = term.toLocaleLowerCase('id-ID')
    if (!unique.has(key)) unique.set(key, term)
  }
  return Array.from(unique.values())
}

export function ahspPhraseSearchError(value: string): string {
  if ((value.match(/["“”]/g)?.length ?? 0) % 2) return 'Tutup setiap frasa dengan tanda kutip.'
  return parseAhspSearch(value, 'phrases').length < 2 ? 'Masukkan minimal 2 frasa berbeda untuk Gabungan frasa.' : ''
}

// Indonesian notation: dot groups thousands, comma marks decimals. Money accepts only that.
// Quantities also accept a dot decimal, except "1.500", which could mean 1,5 or 1500.
export function parseAhspNumber(value: string, kind: 'angka' | 'rupiah' = 'angka'): number | null {
  const trimmed = value.trim()
  const grouped = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(trimmed)
  const ambiguous = grouped && kind === 'angka' && /^\d+\.\d+$/.test(trimmed)
  let normalized: string
  if (grouped && !ambiguous) normalized = trimmed.replace(/\./g, '').replace(',', '.')
  else if (/^\d+(?:,\d+)?$/.test(trimmed)) normalized = trimmed.replace(',', '.')
  else if (kind === 'angka' && !ambiguous && /^\d+\.\d+$/.test(trimmed)) normalized = trimmed
  else return null
  const n = Number(normalized)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export const AHSP_SMKK_UNIT_ID = 'smkk-unit'

export function calculateAhsp(item: AhspItem, input: CalculationInput) {
  const errors: string[] = []
  const groups = { tenaga: 0, bahan: 0, alat: 0, smkk: 0 }
  if (!Number.isFinite(item.output_quantity) || item.output_quantity <= 0) errors.push('Basis volume pada analisis tidak valid.')
  // An SMKK cost item without a breakdown is priced as one line: quantity × unit price.
  const unitOnly = item.field === 'SMKK' && item.components.length === 0
  const components: AhspComponent[] = unitOnly
    ? [{ id: AHSP_SMKK_UNIT_ID, group: 'smkk', name: item.name, code: '', unit: item.unit, coefficient: 1, expression: '', sourceLine: '' }]
    : item.components
  if (!unitOnly && (item.analysis_status !== 'extracted' || components.length === 0)) errors.push('Analisis komponen belum lengkap atau masih perlu ditinjau.')
  if (input.volume === null || !Number.isFinite(input.volume) || input.volume <= 0) errors.push('Isi volume pekerjaan lebih dari nol.')
  if (input.overhead === null || !Number.isFinite(input.overhead) || input.overhead < 0 || input.overhead > 100) errors.push('Isi persentase biaya umum dan keuntungan antara 0 dan 100.')
  else if ((item.overhead_min !== null && input.overhead < item.overhead_min) || (item.overhead_max !== null && input.overhead > item.overhead_max)) errors.push(`Persentase sesuai tabel sumber: ${item.overhead_min ?? 0}% sampai ${item.overhead_max ?? 100}%.`)
  const rows = components.map(component => {
    const coefficient = component.coefficient ?? input.coefficients[component.id]
    const price = input.prices[component.id]
    const validCoefficient = coefficient !== null && coefficient !== undefined && Number.isFinite(coefficient) && coefficient >= 0
    const validPrice = price !== null && price !== undefined && Number.isFinite(price) && price >= 0
    if (!validCoefficient) errors.push(`Isi koefisien ${component.name} berdasarkan rumus lampiran.`)
    if (!validPrice) errors.push(unitOnly ? 'Isi harga per unit.' : `Isi harga dasar ${component.name}.`)
    const amount = validCoefficient && validPrice ? coefficient * price : null
    if (amount !== null && !Number.isFinite(amount)) errors.push(`Nilai ${component.name} terlalu besar.`)
    if (amount !== null) groups[component.group] += amount
    return { ...component, activeCoefficient: coefficient, price, amount }
  })
  const direct = groups.tenaga + groups.bahan + groups.alat + groups.smkk
  const overheadAmount = input.overhead === null ? null : direct * input.overhead / 100
  const unitPrice = overheadAmount === null ? null : (direct + overheadAmount) / item.output_quantity
  const total = unitPrice === null || input.volume === null ? null : unitPrice * input.volume
  if (total !== null && !Number.isFinite(total)) errors.push('Hasil perhitungan terlalu besar.')
  return { rows, groups, errors, direct: errors.length ? null : direct, overheadAmount: errors.length ? null : overheadAmount, unitPrice: errors.length ? null : unitPrice, total: errors.length ? null : total }
}
