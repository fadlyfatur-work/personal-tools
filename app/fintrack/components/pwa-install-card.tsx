'use client'

import { DownloadSimple } from '@phosphor-icons/react'
import { usePwaInstall } from './connectivity-gate'

export function PwaInstall() {
  const { promptEvent, installed, ios } = usePwaInstall()

  async function install() {
    if (!promptEvent) return
    await promptEvent.prompt()
    await promptEvent.userChoice
  }

  if (installed) return <p className="ft-muted">FinTrack sudah terpasang di perangkat ini.</p>
  return <div className="ft-stack-gap">
    <p className="ft-muted">{ios ? 'Di Safari, pilih Share lalu Add to Home Screen.' : promptEvent ? 'Pasang FinTrack di layar utama ponsel.' : 'Untuk memasang, buka menu browser lalu pilih Instal aplikasi.'}</p>
    {promptEvent && <button className="ft-button ft-button-wide" type="button" onClick={() => void install()}><DownloadSimple size={18} aria-hidden="true" />Pasang aplikasi</button>}
  </div>
}
