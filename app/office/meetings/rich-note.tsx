'use client'
import { useEffect, useRef } from 'react'
import Quill from 'quill'
import 'quill/dist/quill.snow.css'

const TOOLBAR = [[{ header: 2 }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], [{ indent: '-1' }, { indent: '+1' }], ['clean']]
// Only these formats survive loading or pasting; Quill rebuilds the HTML from them, dropping scripts, styles and event attributes.
const FORMATS = ['header', 'bold', 'italic', 'underline', 'list', 'indent']
const LABELS: Record<string, string> = { header: 'Judul bagian', bold: 'Tebal', italic: 'Miring', underline: 'Garis bawah', clean: 'Hapus format' }

export default function RichNote({ labelId, value, readOnly, onChange }: { labelId: string; value: string; readOnly: boolean; onChange(html: string): void }) {
  const holder = useRef<HTMLDivElement>(null)
  const quill = useRef<Quill | null>(null)
  const emitted = useRef<string | null>(null)
  const change = useRef(onChange)
  useEffect(() => { change.current = onChange })

  useEffect(() => {
    const node = holder.current
    if (!node) return
    const q = new Quill(node, { theme: 'snow', modules: { toolbar: TOOLBAR }, formats: FORMATS })
    q.root.setAttribute('role', 'textbox')
    q.root.setAttribute('aria-multiline', 'true')
    q.root.setAttribute('aria-labelledby', labelId)
    q.root.setAttribute('lang', 'id')
    const toolbar = node.previousElementSibling
    toolbar?.setAttribute('aria-label', 'Format deskripsi')
    toolbar?.querySelectorAll('button').forEach(button => {
      const format = button.className.replace('ql-', '')
      button.type = 'button'
      button.setAttribute('aria-label', LABELS[format] || (format === 'list' ? (button.value === 'ordered' ? 'Daftar bernomor' : 'Daftar berpoin') : button.value === '+1' ? 'Tambah inden' : 'Kurangi inden'))
    })
    // Quill 2.0.3 getSemanticHTML turns every space into &nbsp;, which stops wrapping and bloats the note.
    q.on('text-change', () => { const html = q.getSemanticHTML().replaceAll('&nbsp;', ' '); emitted.current = html; change.current(html) })
    quill.current = q
    return () => { q.off('text-change'); quill.current = null; emitted.current = null; toolbar?.remove(); node.replaceChildren() }
  }, [labelId])

  // Load outside changes (first open, AI tidy, undo tidy) through Quill's converter, never as raw innerHTML.
  useEffect(() => {
    const q = quill.current
    if (!q || value === emitted.current) return
    q.setContents(q.clipboard.convert({ html: value || '' }), 'silent')
    emitted.current = value
  }, [value])

  useEffect(() => { quill.current?.enable(!readOnly) }, [readOnly])

  return <div className="rich-note"><div ref={holder} /></div>
}
