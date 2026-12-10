'use client'

import {useState} from 'react'
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,CartesianGrid,Tooltip} from 'recharts'
import {ROLES,ROLE_LABELS,dateLabel,provinceName,type ProvinceReport,type ReportHistoryPoint} from '@/lib/report/model'
import s from './report.module.css'

type Metric='accounts'|'roles'|'packages'|'percent'
type Series={key:string;label:string;color:string;dash?:string;read:(point:ReportHistoryPoint)=>{known:number|null;coverage:number}}

const MIN_DATE='2026-11-10'
// Later series are drawn on top, so their gaps leave an equal-valued line underneath visible.
const DASHES=[undefined,'10 3',undefined,undefined,'7 7','7 7']
const seriesColor=(index:number)=>`var(--report-series-${index+1})`
const daysBefore=(date:string,days:number)=>{
  const start=new Date(Date.parse(date)-(days-1)*86400000).toISOString().slice(0,10)
  return start<MIN_DATE?MIN_DATE:start
}
const Swatch=({color,dash}:{color:string;dash?:string})=><svg className={s.seriesSwatch} viewBox="0 0 28 8" aria-hidden="true"><line x1="0" y1="4" x2="28" y2="4" stroke={color} strokeWidth="3" strokeDasharray={dash}/></svg>

function buildSeries(metric:Metric,province:string):Series[] {
  const provinceCount=(point:ReportHistoryPoint)=>point.summary.all.provinceCount||38
  const row=(point:ReportHistoryPoint)=>point.summary.provinces.find(item=>item.id===province)
  const national=province==='all'
  if(metric==='roles')return ROLES.map((role,index)=>({key:role,label:ROLE_LABELS[role],color:seriesColor(index),dash:DASHES[index],read:point=>({known:point.summary.all.roles?.[index]??null,coverage:provinceCount(point)})}))
  if(metric==='packages')return [
    {key:'total',label:'Total paket',color:seriesColor(0),read:point=>national?{known:point.summary.all.totalPackages,coverage:point.summary.all.packageCoverage}:{known:row(point)?.total??null,coverage:provinceCount(point)}},
    {key:'integrated',label:'Siap integrasi',color:seriesColor(1),dash:DASHES[1],read:point=>national?{known:point.summary.all.integratedPackages,coverage:point.summary.all.integratedCoverage}:{known:row(point)?.integrated??null,coverage:provinceCount(point)}},
  ]
  if(metric==='percent')return [{key:'percent',label:'Persentase integrasi',color:seriesColor(0),read:point=>national?{known:point.summary.all.integrationPercent,coverage:Math.min(point.summary.all.packageCoverage,point.summary.all.integratedCoverage)}:{known:row(point)?.percent??null,coverage:provinceCount(point)}}]
  return [{key:'accounts',label:national?'Provinsi dengan akun tercatat':'Peran akun tercatat',color:seriesColor(0),read:point=>national?{known:point.summary.all.provincesWithAccounts,coverage:provinceCount(point)}:{known:row(point)?.accounts??null,coverage:provinceCount(point)}}]
}

export default function ReportChart({history,provinces,from,to,maxDate,onRange,onOpenRecap,loading}:{history:ReportHistoryPoint[];provinces:ProvinceReport[];from:string;to:string;maxDate:string;onRange:(from:string,to:string)=>void;onOpenRecap:(date:string)=>void;loading:boolean}) {
  const [province,setProvince]=useState('all'),[metric,setMetric]=useState<Metric>('accounts'),[hidden,setHidden]=useState<string[]>([])
  // History stores per-role figures for the whole country only.
  const scope=metric==='roles'?'all':province
  const series=buildSeries(metric,scope)
  const shown=series.filter(item=>!hidden.includes(item.key))
  const title=metric==='roles'?'akun per peran':metric==='packages'?'paket':series[0].label.toLowerCase()
  const unit=metric==='percent'?'%':''
  const format=(value:number|null)=>value===null?'N/D':`${value.toLocaleString('id-ID')}${unit}`
  const points=history.map(point=>{
    const provinceCount=point.summary.all.provinceCount||38
    const values:Record<string,number|null>={},known:Record<string,number|null>={}
    let covered=provinceCount
    for(const item of series){
      const result=item.read(point)
      const complete=scope!=='all'||result.coverage>=provinceCount
      if(!complete)covered=Math.min(covered,result.coverage)
      known[item.key]=result.known
      values[item.key]=complete?result.known:null
    }
    return {date:point.date,stamp:Date.parse(point.date),provinceCount,covered,known,...values}
  })
  const valueOf=(point:(typeof points)[number],key:string)=>(point as unknown as Record<string,number|null>)[key]
  const hasValues=points.some(point=>shown.some(item=>valueOf(point,item.key)!==null))
  const latest=(key:string)=>[...points].reverse().map(point=>valueOf(point,key)).find(value=>value!==null)??null
  const toggle=(key:string)=>setHidden(current=>current.includes(key)?current.filter(item=>item!==key):shown.length>1?[...current,key]:current)
  const presets=[{label:'Semua',start:MIN_DATE},{label:'7 hari',start:daysBefore(maxDate,7)},{label:'30 hari',start:daysBefore(maxDate,30)}]
  const activePreset=to===maxDate?presets.find(preset=>preset.start===from)?.label:undefined
  return <section className={s.chartSection} aria-labelledby="report-chart-title" aria-busy={loading}>
    <div className={s.sectionHeader}><div><h2 id="report-chart-title">Perkembangan {title}</h2><p role="status">{loading?'Memuat rentang tanggal...':metric==='roles'?'Jumlah provinsi yang sudah memiliki akun pada tiap peran, menurut rekap tersimpan.':'Grafik membandingkan rekap yang sudah disimpan.'}</p></div></div>
    <div className={s.chartFilters}>
      <div className={s.rangePresets} role="group" aria-label="Rentang cepat">{[presets[1],presets[2],presets[0]].map(preset=><button key={preset.label} type="button" aria-pressed={activePreset===preset.label} onClick={()=>{if(preset.start!==from||maxDate!==to)onRange(preset.start,maxDate)}}>{preset.label}</button>)}</div>
      <label>Tanggal awal<input type="date" min={MIN_DATE} max={to} value={from} onChange={e=>{if(e.target.value)onRange(e.target.value,to)}}/></label>
      <label>Tanggal akhir<input type="date" min={from} max={maxDate} value={to} onChange={e=>{if(e.target.value)onRange(from,e.target.value)}}/></label>
      <label>Data yang ditampilkan<select value={metric} onChange={e=>{setMetric(e.target.value as Metric);setHidden([])}}><option value="accounts">Akun tercatat</option><option value="roles">Akun per peran</option><option value="packages">Total paket dan siap integrasi</option><option value="percent">Persentase integrasi</option></select></label>
      <label>Provinsi<select value={scope} disabled={metric==='roles'} aria-describedby={metric==='roles'?'report-chart-scope':undefined} onChange={e=>setProvince(e.target.value)}><option value="all">Seluruh provinsi</option>{provinces.map(row=><option key={row.id} value={row.id}>{provinceName(row.id,row.name)}</option>)}</select></label>
    </div>
    {metric==='roles'&&<p id="report-chart-scope" className={s.quiet}>Rincian per peran hanya tersedia untuk seluruh provinsi.</p>}
    {series.length>1&&<p className={s.quiet}>Klik nama garis untuk menyembunyikan atau menampilkannya.</p>}
    {series.length>1&&<ul className={s.seriesLegend} aria-label="Garis yang ditampilkan">{series.map(item=><li key={item.key}><button type="button" aria-pressed={!hidden.includes(item.key)} onClick={()=>toggle(item.key)}><Swatch color={item.color} dash={item.dash}/><span>{item.label}</span><strong>{format(latest(item.key))}</strong></button></li>)}</ul>}
    {hasValues?<div className={s.chart} role="img" aria-label={`Grafik perkembangan ${title}. Nilai lengkap tersedia pada tabel di bawah.`}><ResponsiveContainer width="100%" height="100%" minHeight={260}><LineChart data={points} margin={{top:20,right:22,bottom:12,left:0}}><CartesianGrid vertical={false} stroke="var(--suite-line)"/><XAxis dataKey="stamp" type="number" domain={['dataMin - 43200000','dataMax + 43200000']} tickFormatter={value=>new Date(value).toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'UTC'})} tick={{fill:'var(--suite-muted)',fontSize:12}}/><YAxis domain={metric==='percent'?[0,100]:[0,'auto']} allowDecimals={false} tick={{fill:'var(--suite-muted)',fontSize:12}}/>
      <Tooltip content={({active,label})=>{
        const point=active?points.find(item=>item.stamp===Number(label)):undefined
        if(!point)return null
        return <div className={s.chartTooltip}><strong>{dateLabel(point.date)}</strong>{shown.map(item=><span key={item.key}><Swatch color={item.color} dash={item.dash}/>{item.label}: {format(valueOf(point,item.key))}</span>)}</div>
      }}/>
      {shown.map(item=><Line key={item.key} dataKey={item.key} name={item.label} type="linear" stroke={item.color} strokeWidth={2} strokeDasharray={item.dash} dot={{r:4,strokeWidth:2}} activeDot={{r:6}} connectNulls={false} isAnimationActive={false}/>)}
    </LineChart></ResponsiveContainer></div>:<div className={s.emptyDetail}>Belum ada data lengkap untuk grafik ini. Lengkapi tabel atau pilih satu provinsi.</div>}
    <p className={s.quiet}>Tanggal tanpa data tidak ditampilkan sebagai titik. Rekap nasional baru ditampilkan jika seluruh provinsi tercakup.</p>
    <details className={s.seriesDetails}><summary>Lihat data grafik dan rekap tersimpan ({points.length} tanggal)</summary><div className={s.seriesScroll}><table className={s.seriesTable}><thead><tr><th scope="col">Tanggal</th>{series.map(item=><th scope="col" key={item.key}>{item.label}</th>)}<th scope="col">Keterangan</th><th scope="col">Akses</th></tr></thead><tbody>{points.map(point=><tr key={point.date}><td>{dateLabel(point.date)}</td>{series.map(item=><td key={item.key}>{format(point.known[item.key])}</td>)}<td>{point.covered<point.provinceCount?`Data mencakup ${point.covered} dari ${point.provinceCount} provinsi; nilai nasional belum ditampilkan.`:series.every(item=>valueOf(point,item.key)===null)?'Belum ada data':'Tersimpan'}</td><td><button type="button" className={s.textButton} onClick={()=>onOpenRecap(point.date)}>Buka rekap</button></td></tr>)}</tbody></table></div></details>
  </section>
}
