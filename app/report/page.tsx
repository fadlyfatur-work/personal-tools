import type {Metadata} from 'next'
import {Outfit} from 'next/font/google'
import ReportClient from './report-client'

const outfit=Outfit({subsets:['latin'],display:'swap'})

export const metadata:Metadata={title:'Laporan ASB Provinsi | Personal Tools',description:'Pantau akun, proses paket, dan integrasi ASB provinsi dari hari ke hari.',robots:{index:false,follow:false}}
export default function ReportPage(){return <div className={outfit.className}><ReportClient/></div>}
