import type {ReactNode} from 'react'
import {Figtree} from 'next/font/google'
import {OfficeShell} from './ui/shell'

// Office "Lapang" type: Figtree, read by shell.module.css through --font-office.
const office=Figtree({subsets:['latin'],variable:'--font-office',display:'swap'})

export default function OfficeLayout({children}:{children:ReactNode}){
  return <div className={office.variable} style={{display:'contents'}}><OfficeShell>{children}</OfficeShell></div>
}
