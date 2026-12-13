'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

export interface AskOptions {
  title: string
  message?: string
  confirm: string
  danger?: boolean
  pin?: boolean
}

/** Confirmation dialog, with an optional masked PIN field. `onDone(null)` means cancelled. */
export function AskDialog({ options, onDone }: { options: AskOptions; onDone: (value: string | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pin, setPin] = useState('')

  useEffect(() => {
    const element = dialog.current!
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    onDone(pin)
  }

  return <dialog ref={dialog} className="ft-ask" aria-labelledby="ft-ask-title" onCancel={event => { event.preventDefault(); onDone(null) }}>
    <form onSubmit={submit}>
      <h2 id="ft-ask-title">{options.title}</h2>
      {options.message && <p>{options.message}</p>}
      {options.pin && <div className="ft-field">
        <label htmlFor="ft-ask-pin">PIN 6 digit</label>
        <input id="ft-ask-pin" className="ft-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" required autoFocus value={pin} onChange={event => setPin(event.target.value.replace(/[^0-9]/g, ''))} />
      </div>}
      <div className="ft-ask-actions">
        <button type="button" className="ft-button ft-button-secondary" onClick={() => onDone(null)}>Batal</button>
        <button className={`ft-button ${options.danger ? 'ft-button-danger-solid' : 'ft-button-primary'}`}>{options.confirm}</button>
      </div>
    </form>
  </dialog>
}
