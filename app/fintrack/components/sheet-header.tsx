import { X } from '@phosphor-icons/react'

export function SheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return <div className="ft-modal-header">
    <h2 id="transaction-modal-title">{title}</h2>
    <button className="ft-icon-button" type="button" onClick={onClose} aria-label="Tutup"><X size={20} aria-hidden="true" /></button>
  </div>
}
