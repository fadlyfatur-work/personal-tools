import { z } from 'zod'

export const renameSchema = z.object({ name: z.string().trim().min(1).max(200) })

// Downloads keep the uploaded file's extension even when the display name has none.
export function downloadName(name: string, key: string) {
  const ext = /\.[a-z0-9]{1,10}$/i.exec(key)?.[0] || ''
  return ext && !name.toLowerCase().endsWith(ext.toLowerCase()) ? `${name}${ext}` : name
}
