import type {ReactNode} from 'react'
import {OfficeShell} from './ui/shell'

export default function OfficeLayout({children}:{children:ReactNode}){
  return <OfficeShell>{children}</OfficeShell>
}
