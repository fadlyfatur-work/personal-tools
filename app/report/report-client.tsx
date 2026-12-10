'use client'

import {memo,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import dynamic from 'next/dynamic'
import {ArrowClockwise,CaretDown,ChartLineUp,Check,CheckCircle,Clock,DownloadSimple,Eye,FileXls,Gear,Minus,NotePencil,PencilSimple,Plus,Question,SignOut,Table,Trash,UploadSimple,Warning,X,XCircle} from '@phosphor-icons/react'
import {SuiteSurface,ThemePicker} from '@/app/tools/components/suite-theme'
import {STATUS_LABELS,countPackageEnvironments,PACKAGE_CONFIRMATION_LABELS,packageConfirmationStatus,type PackageConfirmationStatus} from '@/lib/report/model'
import {ROLES,ROLE_LABELS,STEPS,STEP_LABELS,WORKFLOW_STATUS,accountLabel,dateLabel,newPackage,newProvince,provinceName,provinceSummary,recordedAccountCount,recordedAccountsByRole,setPackageName,sortProvinces,stepSummary,summarize,timeLabel,today,validateDocument,workflowStatusOf,type AccountRole,type ProvinceReport,type ReportPackage,type ReportDocument,type ReportSnapshot,type ReportHistoryPoint,type ReportChange,type Step,type WorkflowStatus} from '@/lib/report/model'
import {ReportDialog,ConfirmDialog,AccountPanel,ProvincePanel,PackagePanel,PackageEnvironmentBadge,AccessPanel} from './report-details'
import {ReportImport,type ImportTarget} from './report-import'
import {selectImportRows,type ImportMode,type ImportRow} from '@/lib/report/import'
import s from './report.module.css'

const ReportChart=dynamic(()=>import('./report-chart'),{loading:()=> <p role="status" className={s.notice}>Menyiapkan grafik perkembangan...</p>})
type Payload={role:'admin'|'user';snapshot:ReportSnapshot|null;previous:ReportSnapshot|null;initial:ReportDocument|null;history:ReportHistoryPoint[];changes:ReportChange[];recapSavedForToday:boolean}
type Modal={type:'account';id:string;role:AccountRole}|{type:'province';id:string}|{type:'package';id:string;packageId:string}|{type:'workflow';id:string;step:Step;packageId?:string}|{type:'access'}|{type:'addProvince'}|{type:'export';snapshot:ReportSnapshot}|null
class ReportRequestError extends Error{constructor(message:string,public status:number){super(message)}}
function SummaryValue({value,previous}:{value:number|null;previous?:number}){
  const change=value!==null&&previous!==undefined?value-previous:0
  return <strong>{value?.toLocaleString('id-ID')??'-'}{change!==0&&
    <small className={s.reportSummaryDelta} aria-label={`Perubahan dibanding rekap sebelumnya: ${change>0?'+':''}${change}`}>
      ({change>0?'+':''}{change.toLocaleString('id-ID')})
    </small>}</strong>
}
function ReportLoader({checkingAccess}:{checkingAccess:boolean}){
  return <div className={s.reportLoader} role="status">
    <span className={s.srOnly}>{checkingAccess?'Memeriksa akses…':'Memuat laporan…'}</span>
    <div className={s.loaderTable} aria-hidden="true">
      <div className={s.loaderHead}><span/><span/><span/></div>
      {[0,1,2].map(row=><div className={s.loaderRow} key={row}><span/><span/><span/></div>)}
    </div>
  </div>
}
function stageTone({done,processing,complete}:Pick<ReturnType<typeof stepSummary>,'done'|'processing'|'complete'>,step:Step){
  if(step==='perbaikan'&&processing)return 'stageRepair'
  if(complete)return 'stageDone'
  return processing||done?'stageProcess':'stageNone'
}
function PackageEvidenceBadge({count}:{count?:number}){
  return <span className={s.evidenceBadge} title="Bukti dukung sudah ditandai terkumpul">Bukti Dukung{count===undefined?'':` · ${count}`}</span>
}
function PackageConfirmationBadge({status}:{status:PackageConfirmationStatus}){
  const Icon=status==='confirmed'?CheckCircle:status==='checking'?Clock:status==='cancelled'?XCircle:Question
  return <span className={s.packageStatusBadge} data-status={status}><Icon size={14} weight="bold" aria-hidden="true"/>{PACKAGE_CONFIRMATION_LABELS[status]}</span>
}
function recordWorkflow(pkg:ReportPackage,to:WorkflowStatus,kind:'advanced'|'repair',note=''){
  pkg.workflowHistory.push({id:crypto.randomUUID(),from:workflowStatusOf(pkg),to,kind,note,createdAt:null})
  pkg.workflowStatus=to
}
function WorkflowPanel({province,savedProvince,step,packageId,canTransition,canDelete,onAdvance,onReturn,onDelete}:{province:ProvinceReport;savedProvince?:ProvinceReport;step:Step;packageId?:string;canTransition:boolean;canDelete:boolean;onAdvance:(id:string)=>void;onReturn:(id:string,note:string)=>void;onDelete:(id:string)=>void}){
  const packages=province.packages.filter(pkg=>pkg.active&&(!packageId||pkg.id===packageId))
  const [returnId,setReturnId]=useState(''),[repairNote,setRepairNote]=useState(''),[deleteId,setDeleteId]=useState(''),[advanceId,setAdvanceId]=useState('')
  return <>
    <p className={s.panelIntro}>Rincian {STEP_LABELS[step]} untuk {provinceName(province.id,province.name)}. Alur paket: PU → BPKAD → APIP → siap integrasi → diterima SIPD.</p>
    {!packages.length?<p className={s.emptyDetail}>Belum ada paket aktif. Tambahkan nama paket melalui kolom Nama paket.</p>:<div className={s.workflowList}>{packages.map(pkg=>{
      const packageHeading=<div className={s.packageMeta}><strong>{pkg.name||'Paket baru'}</strong>{pkg.environment&&<PackageEnvironmentBadge environment={pkg.environment}/>}</div>
      if(!pkg.confirmed)return <article className={s.workflowItem} key={pkg.id}>
        {packageHeading}<small>Belum dikonfirmasi. Pilih Terkonfirmasi pada detail paket untuk memulai PU.</small>
      </article>
      if(!savedProvince?.packages.some(item=>item.id===pkg.id&&item.confirmed))return <article className={s.workflowItem} key={pkg.id}>
        {packageHeading}<small>Simpan konfirmasi sebelum meneruskan proses.</small>
      </article>
      const status=workflowStatusOf(pkg)
      const repairEvents=pkg.workflowHistory.filter(event=>event.kind==='repair')
      const canReturnToPu=pkg.apip!=='selesai'&&(pkg.bpkad==='proses'||pkg.bpkad==='selesai'||pkg.apip==='proses')
      const canReset=status!=='pu'||pkg.workflowHistory.length>0||pkg.repairStatus!=='-'
      return <article className={s.workflowItem} key={pkg.id}>
        {packageHeading}
        <small>{STEP_LABELS[step]}: {pkg[step]==='-'?'Belum dimulai':pkg[step]==='selesai'?'Selesai':'Proses'}</small>
        <span className={`${s.workflowStatus} ${status==='received'?s.complete:pkg.repairStatus==='proses'?s.warning:s.incomplete}`}>{WORKFLOW_STATUS[status]}</span>
        <small>Perbaikan: {pkg.repairStatus==='proses'?'Proses':pkg.repairStatus==='selesai'?'Selesai':'-'}</small>
        {(canTransition||canDelete)&&<div className={s.workflowActions}>
          {canTransition&&canReturnToPu&&<button type="button" className={s.textButton} onClick={()=>{setReturnId(pkg.id);setRepairNote('')}}>Kembalikan ke PU</button>}
          {canTransition&&status!=='received'&&<button type="button" className={s.button} onClick={()=>status==='apip'||status==='ready'?setAdvanceId(pkg.id):onAdvance(pkg.id)}>{status==='pu'?'PU selesai → BPKAD':status==='bpkad'?'BPKAD selesai → APIP':status==='apip'?'APIP selesai → Siap Integrasi':'Tandai diterima SIPD'}</button>}
          {canDelete&&canReset&&<button type="button" className={s.dangerIconButton} aria-label={`Hapus progres Tahap 4 ${pkg.name||'paket'}`} title="Hapus progres Tahap 4" onClick={()=>setDeleteId(pkg.id)}><Trash size={17}/></button>}
        </div>}
        {returnId===pkg.id&&<div className={s.repairComposer}><label>Catatan perbaikan (opsional)<textarea rows={2} maxLength={3000} value={repairNote} onChange={event=>setRepairNote(event.target.value)} placeholder="Catatan untuk proses perbaikan"/></label><div className={s.toolActions}><button type="button" className={s.button} onClick={()=>setReturnId('')}>Batal</button><button type="button" className={s.primaryButton} onClick={()=>{onReturn(pkg.id,repairNote);setReturnId('')}}>Kembalikan ke PU</button></div></div>}
        {step==='perbaikan'&&<section className={s.repairHistory}><h4>Riwayat perbaikan</h4>{repairEvents.length?repairEvents.slice().reverse().map(event=><article key={event.id}><strong>{event.from?WORKFLOW_STATUS[event.from]:'Status sebelumnya tidak tercatat'} → {WORKFLOW_STATUS[event.to]}</strong><time>{timeLabel(event.createdAt)}</time>{event.note&&<p>{event.note}</p>}</article>):<p className={s.quiet}>Belum ada riwayat perbaikan.</p>}</section>}
        <details className={s.workflowTimeline}><summary>Riwayat perpindahan status ({pkg.workflowHistory.length})</summary>{pkg.workflowHistory.length?<ol>{pkg.workflowHistory.slice().reverse().map(event=><li key={event.id}><strong>{event.from?WORKFLOW_STATUS[event.from]:event.kind==='confirmed'?'Paket dikonfirmasi':'Paket dibuat'} → {WORKFLOW_STATUS[event.to]}</strong><time>{timeLabel(event.createdAt)}</time>{event.kind==='repair'&&event.note&&<p>Catatan perbaikan: {event.note}</p>}</li>)}</ol>:<p className={s.quiet}>Belum ada riwayat perpindahan status.</p>}</details>
        {canTransition&&advanceId===pkg.id&&<ConfirmDialog danger={false} title={status==='apip'?'Tandai siap integrasi?':'Tandai diterima SIPD?'} onClose={()=>setAdvanceId('')} onConfirm={()=>{onAdvance(pkg.id);setAdvanceId('')}} confirmLabel="Ya, lanjutkan"><p>Paket {pkg.name} tidak dapat dikembalikan ke PU setelah langkah ini. Mengulang hanya bisa dengan menghapus progres Tahap 4 beserta riwayatnya di Mode ubah.</p></ConfirmDialog>}
        {canDelete&&deleteId===pkg.id&&<ConfirmDialog title="Hapus progres Tahap 4?" onClose={()=>setDeleteId('')} onConfirm={()=>{onDelete(pkg.id);setDeleteId('')}} confirmLabel="Hapus progres"><p>Status paket akan kembali ke penyusunan oleh PU. Riwayat perpindahan dan catatan perbaikan akan dihapus.</p></ConfirmDialog>}
      </article>
    })}</div>}
  </>
}
function PackageInputCard({pkg,index,editing,onUpdate,onRemove,onOpen}:{pkg:ReportPackage;index:number;editing:boolean;onUpdate:(update:(pkg:ReportPackage)=>void)=>void;onRemove:()=>void;onOpen:()=>void}){
  const [confirmDelete,setConfirmDelete]=useState(false),[reason,setReason]=useState('')
  const isUnsubmittedEmpty=!pkg.name.trim()&&!pkg.createdAt
  const confirmationStatus=packageConfirmationStatus(pkg)
  return <section className={`${s.packageEditItem} ${!pkg.active?s.packageInactive:''}`} data-confirmation={pkg.active?confirmationStatus:undefined}>
    <div className={s.packageEditHeading}>
      <div className={s.packageHeadingLine}>
        <div className={s.packageMeta}><strong>Paket {index+1}{!pkg.active?' · Nonaktif':''}</strong>{editing&&pkg.active&&pkg.environment&&<PackageEnvironmentBadge environment={pkg.environment}/>}{editing&&pkg.active&&pkg.evidenceChecked&&<PackageEvidenceBadge/>}{editing&&pkg.active&&<PackageConfirmationBadge status={confirmationStatus}/>}</div>
        {editing&&<div className={s.dialogActions}>
          <button type="button" className={`${s.iconButton} ${s.packageDetailButton}`} aria-label={`Buka detail paket ${pkg.name||index+1}`} title="Buka detail paket" onClick={onOpen}><PencilSimple size={16}/></button>
          {(pkg.active||isUnsubmittedEmpty)&&<button type="button" className={s.dangerIconButton} aria-label={`Hapus paket ${pkg.name||index+1}`} title="Hapus paket" onClick={()=>{setConfirmDelete(true);setReason('')}}><Trash size={16}/></button>}
        </div>}
      </div>
    </div>
    {editing?<label>Nama paket<input value={pkg.name} maxLength={240} onChange={event=>onUpdate(item=>{setPackageName(item,event.target.value)})}/></label>:<div className={s.packageSummaryContent}><button type="button" className={s.packageNameButton} onClick={onOpen}>{pkg.name||'Tambahkan nama paket'}</button><span className={s.packageMeta}>{pkg.environment&&<PackageEnvironmentBadge environment={pkg.environment}/>}{pkg.evidenceChecked&&<PackageEvidenceBadge/>}{pkg.active&&<PackageConfirmationBadge status={confirmationStatus}/>}</span></div>}
    {!pkg.active&&pkg.inactiveReason&&<small>Alasan penonaktifan: {pkg.inactiveReason}</small>}
    {editing&&<><label className={s.checkLabel}><input type="checkbox" checked={pkg.active} onChange={event=>event.target.checked?onUpdate(item=>{item.active=true;item.inactiveReason='' }):(setConfirmDelete(true),setReason(''))}/>Paket aktif</label>{!pkg.active&&<label>Alasan penonaktifan<input value={pkg.inactiveReason} maxLength={3000} onChange={event=>onUpdate(item=>{item.inactiveReason=event.target.value})}/></label>}</>}
    <small>Ditambahkan pada {timeLabel(pkg.createdAt)}</small>
    {confirmDelete&&<ConfirmDialog title={isUnsubmittedEmpty?'Hapus paket baru?':'Nonaktifkan paket?'} onClose={()=>setConfirmDelete(false)} onConfirm={()=>{if(isUnsubmittedEmpty)onRemove();else onUpdate(item=>{item.active=false;item.inactiveReason=reason.trim()});setConfirmDelete(false)}} confirmLabel={isUnsubmittedEmpty?'Hapus paket':'Nonaktifkan paket'} confirmDisabled={!isUnsubmittedEmpty&&!reason.trim()}>
      {isUnsubmittedEmpty?<p>Paket kosong ini akan dihapus dari draf.</p>:<><p>Paket akan dipindahkan ke arsip. Riwayat paket tetap tersimpan.</p><label>Alasan penonaktifan (wajib)<input autoFocus value={reason} maxLength={3000} onChange={event=>setReason(event.target.value)} placeholder="Tuliskan alasan"/></label></>}
    </ConfirmDialog>}
  </section>
}
function PackageDisclosure({packages,expanded,onToggle}:{packages:ReportPackage[];expanded:boolean;onToggle:()=>void}){
  if(packages.length===1)return null
  const activeLabel=packages.length+' Paket'
  const evidenceCount=packages.filter(pkg=>pkg.evidenceChecked).length
  if(!packages.length)return <span className={s.packageCount}>0 Paket</span>
  return <button type="button" className={s.packageToggle} title={activeLabel} aria-expanded={expanded} onClick={onToggle}>
    <span className={s.packageSummaryContent}>
      <span className={s.packageCount}>{activeLabel}</span>
      {!expanded&&<span className={s.packageMeta}>
        {countPackageEnvironments(packages).map(({environment,count})=><PackageEnvironmentBadge key={environment} environment={environment} count={count}/>)}
        {evidenceCount>0&&<PackageEvidenceBadge count={evidenceCount}/>}
        {packages.some(pkg=>packageConfirmationStatus(pkg)==='confirmed')&&<PackageConfirmationBadge status="confirmed"/>}
      </span>}
    </span>
    <CaretDown aria-hidden="true" size={14}/>
  </button>
}
type RowActions={
  openProvince:(id:string)=>void
  openAccount:(id:string,role:AccountRole)=>void
  toggleAccount:(id:string,role:AccountRole)=>void
  openWorkflow:(id:string,step:Step,packageId?:string)=>void
  openPackage:(id:string,packageId:string)=>void
  addPackage:(id:string)=>void
  updatePackage:(id:string,packageId:string,update:(pkg:ReportPackage)=>void)=>void
  removePackage:(id:string,packageId:string)=>void
  toggleExpanded:(id:string,expanded:boolean)=>void
}
const ProvinceRows=memo(function ProvinceRows({province:p,index,editing,open,actions}:{province:ProvinceReport;index:number;editing:boolean;open:boolean;actions:RowActions}){
  const state=provinceSummary(p),hasNotes=Boolean(p.notes||p.followUp||p.notesHistory?.length),name=provinceName(p.id,p.name)
  const tablePackages=p.packages.filter(pkg=>pkg.active&&packageConfirmationStatus(pkg)!=='cancelled'&&(pkg.name.trim()||editing))
  const expanded=tablePackages.length===1||(open&&tablePackages.length>0)
  const packageRows=expanded?tablePackages:[null]
  const rowSpan=packageRows.length
  const positionClass=[s.positionWarning,s.positionStageOne,s.positionStageTwo,s.positionStageThree,s.positionStageFour][state.positionStage]
  return <tbody>{packageRows.map((pkg,packageIndex)=>{
    const first=packageIndex===0
    return <tr key={first?'group-head':'package-'+pkg?.id}>
      {first&&<><td rowSpan={rowSpan} className={s.numberCell}>{index+1}</td><th rowSpan={rowSpan} scope="rowgroup" className={s.provinceCell}><button type="button" title={hasNotes?"Ada catatan tersimpan":"Buka detail provinsi"} aria-label={`${name}${hasNotes?" memiliki catatan.":"."} Buka detail provinsi`} onClick={()=>actions.openProvince(p.id)}>{name}{hasNotes&&<NotePencil size={14}/>}{editing&&<PencilSimple size={13}/>}</button></th></>}
      <td className={s.packageCell}>
        {first&&(tablePackages.length!==1||editing)&&<div className={s.packageRowActions}>
          <PackageDisclosure packages={tablePackages} expanded={expanded} onToggle={()=>actions.toggleExpanded(p.id,!expanded)}/>
          {editing&&<button type="button" className={s.textButton} onClick={()=>actions.addPackage(p.id)}><Plus size={16}/>Tambah paket</button>}
        </div>}
        {pkg&&<PackageInputCard key={pkg.id} pkg={pkg} index={packageIndex} editing={editing}
          onUpdate={update=>actions.updatePackage(p.id,pkg.id,update)} onRemove={()=>actions.removePackage(p.id,pkg.id)} onOpen={()=>actions.openPackage(p.id,pkg.id)}/>}
      </td>
      {first&&ROLES.map(accountRole=>{
        const account=p.accounts[accountRole],tipId=`tip-${p.id}-${accountRole}`
        const description=`${ROLE_LABELS[accountRole]}: ${accountLabel(account)}. Jumlah ${recordedAccountCount(account)??'belum diketahui'}. ${account.details.map(d=>d.label).slice(0,4).join(', ')}`
        const Icon=account.status==='ada'?Check:account.status==='tc'?Warning:XCircle
        return <td key={accountRole} rowSpan={rowSpan} className={account.status==='ada'?s.complete:account.status==='tc'?s.warning:s.absent}><div className={s.accountCell}>
          <button type="button" className={s.cellButton} aria-describedby={tipId} aria-label={editing?`Ubah status ${ROLE_LABELS[accountRole]} ${name} dari ${accountLabel(account)}`:`${ROLE_LABELS[accountRole]} ${name}: ${accountLabel(account)}. Buka rincian`} onClick={()=>editing?actions.toggleAccount(p.id,accountRole):actions.openAccount(p.id,accountRole)}><span className={s.statusText}><Icon size={14}/>{accountLabel(account)}</span></button>
          <span id={tipId} className={s.hoverInfo} role="tooltip">{description}</span>
        </div></td>
      })}
      {STEPS.map(step=>{
        const status=pkg?.[step]
        const stage=status===undefined?stepSummary(p,step):{
          label:status==='-'?'-':STATUS_LABELS[status],
          done:Number(status==='selesai'),processing:Number(status==='proses'),complete:status==='selesai',
        }
        return <td key={step} className={`${s.stageCell} ${s[stageTone(stage,step)]}`}><button type="button" className={s.stageCellButton} aria-label={`Lihat progres ${STEP_LABELS[step]} ${pkg?.name??name}: ${stage.label==='-'||stage.label==='—'?'Belum ada status':stage.label}`} title={`Lihat progres ${STEP_LABELS[step]} per paket`} onClick={()=>actions.openWorkflow(p.id,step,pkg?.id)}><span>{stage.label==='—'?'-':stage.label}</span><Eye size={14}/></button></td>
      })}
      {first&&<><td rowSpan={rowSpan}><button type="button" className={s.cellButton} aria-label={`Lihat ${state.totalPackages} paket terkonfirmasi ${name}`} onClick={()=>actions.openProvince(p.id)}>{state.totalPackages}</button></td>
      <td rowSpan={rowSpan}><button type="button" className={s.cellButton} aria-label={`Lihat ${state.integratedPackages} paket siap integrasi ${name}`} onClick={()=>actions.openProvince(p.id)}>{state.integratedPackages}</button></td>
      <td rowSpan={rowSpan}><div className={s.progressCell}>{state.percent===null?<span className={s.progressUnknown}><Minus size={14}/>N/D</span>:<><div className={s.progressTrack} role="progressbar" aria-label={`Integrasi ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent}><span className={s.progressFill} style={{width:`${Math.min(state.percent,100)}%`}}/></div><span className={s.statusText}>{state.percent.toLocaleString('id-ID')}%</span></>}</div></td>
      <td rowSpan={rowSpan} title="Bobot: Tahap 1-3 30%, Tahap 4 60%, integrasi diterima SIPD 5%, dan status aplikasi, checklist, serta URL bukti dukung valid 5%. Bobot tahap paket bernilai 0% jika belum ada paket terkonfirmasi."><div className={s.progressCell}><div className={s.progressTrack} role="progressbar" aria-label={`Progres keseluruhan ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.overallPercent}><span className={s.progressFill} style={{width:`${Math.min(state.overallPercent,100)}%`}}/></div><span className={s.statusText}>{state.overallPercent.toLocaleString('id-ID')}%</span></div></td>
      <td rowSpan={rowSpan} className={s.positionCell}><span className={s.position+' '+positionClass}>
        {state.positionStage?('Tahap '+state.positionStage):<><Warning size={13}/>T/C</>}
      </span></td></>}
    </tr>
  })}</tbody>
})
async function request<T>(path:string,options:RequestInit={}):Promise<T>{
  let response:Response
  try{response=await fetch(`/api/report${path}`,{...options,cache:'no-store',headers:{'Content-Type':'application/json',...options.headers}})}
  catch{throw new ReportRequestError('Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.',0)}
  let payload:{data:T;error?:string}
  try{payload=await response.json()}
  catch{throw new ReportRequestError('Server memberi respons yang tidak dapat dibaca. Coba lagi beberapa saat.',response.status)}
  if(!response.ok)throw new ReportRequestError(payload.error||'Permintaan laporan gagal. Coba kembali.',response.status)
  return payload.data
}
function download(bytes:Uint8Array,name:string,type:string){
  const url=URL.createObjectURL(new Blob([Uint8Array.from(bytes).buffer],{type})),a=document.createElement('a')
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
type FilterStage='all'|'stage1'|'stage2'|'stage3'|'stage4'|'stage5'
type FilterStatus='all'|'ada'|'tc'|'none'|'selesai'|'proses'|'not-started'|'nd'
function matchesQuickFilter(p:ProvinceReport,stage:FilterStage,status:FilterStatus){
  if(status==='all')return true
  const accountStages:Record<Exclude<FilterStage,'all'|'stage4'|'stage5'>,AccountRole[]>={stage1:['sekda'],stage2:['kepalaDinas','kepalaBpkad','apip'],stage3:['penyusunHarga','penyusunAsb']}
  const matchesAccount=(roles:AccountRole[])=>roles.some(role=>({ada:p.accounts[role].status==='ada',tc:p.accounts[role].status==='tc',none:p.accounts[role].status==='tidak_ada'}[status as 'ada'|'tc'|'none']||false))
  const {confirmed:active}=provinceSummary(p),workflow=active.map(workflowStatusOf)
  const matchesPackage=()=>status==='nd'?!active.length:status==='selesai'?workflow.includes('received'):status==='proses'?workflow.some(value=>['pu','bpkad','apip','ready','returned_pu','returned_bpkad'].includes(value)):status==='not-started'?active.some(pkg=>pkg.pu==='-'&&pkg.bpkad==='-'&&pkg.apip==='-'):false
  const matchesIntegration=()=>{
    const {totalPackages,integratedPackages}=provinceSummary(p)
    if(totalPackages===0)return status==='nd'
    if(status==='selesai')return integratedPackages===totalPackages
    if(status==='proses')return integratedPackages>0&&integratedPackages<totalPackages
    if(status==='not-started')return integratedPackages===0
    return false
  }
  if(stage==='stage4')return ['selesai','proses','not-started','nd'].includes(status)&&matchesPackage()
  if(stage==='stage5')return matchesIntegration()
  if(stage!=='all')return ['ada','tc','none'].includes(status)&&matchesAccount(accountStages[stage])
  if(['ada','tc','none'].includes(status)&&matchesAccount(ROLES as unknown as AccountRole[]))return true
  return matchesPackage()||matchesIntegration()
}
export default function ReportClient(){
  const [data,setData]=useState<Payload|null>(null),[role,setRole]=useState<'admin'|'user'|null>(null)
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[pin,setPin]=useState('')
  const [draft,setDraft]=useState<ReportDocument|null>(null),[editing,setEditing]=useState(false),[order,setOrder]=useState<string[]>([]),[reason,setReason]=useState('')
  const [expandedProvinces,setExpandedProvinces]=useState<Record<string,boolean>>({})
  const [modal,setModal]=useState<Modal>(null),[query,setQuery]=useState(''),[tab,setTab]=useState<'table'|'chart'|'history'>('table'),[filterStage,setFilterStage]=useState<FilterStage>('all'),[filterStatus,setFilterStatus]=useState<FilterStatus>('all')
  const [range,setRange]=useState({from:'2026-11-10',to:today()}),[importTarget,setImportTarget]=useState<ImportTarget|null>(null)
  const [viewingRecap,setViewingRecap]=useState('')
  const [pending,setPending]=useState<{action:(latest?:ReportSnapshot)=>void;label:string}|null>(null)
  const [newProvinceLabel,setNewProvinceLabel]=useState(''),[addProvinceError,setAddProvinceError]=useState('')
  const [accountToggle,setAccountToggle]=useState<{id:string;role:AccountRole}|null>(null),[chartLoading,setChartLoading]=useState(false)
  const loadId=useRef(0),historyId=useRef(0)
  const maxDate=today(),date=data?.snapshot?.date||today(),document=draft||data?.snapshot?.document||data?.initial||null
  const labelProvince=(id:string)=>{const province=document?.provinces.find(row=>row.id===id);return provinceName(id,province?.name)}
  const baseline=data?.snapshot?.document||data?.initial
  const dirty=useMemo(()=>Boolean(draft&&baseline)&&JSON.stringify(draft)!==JSON.stringify(baseline),[draft,baseline])
  const [unsavedNote,setUnsavedNote]=useState(false),[discardNote,setDiscardNote]=useState(false)
  const applyPayload=useCallback((result:Payload)=>{
    const snapshot=result.snapshot?{...result.snapshot,document:validateDocument(result.snapshot.document)}:null,initial=result.initial?validateDocument(result.initial):null
    setRole(result.role);setData({...result,snapshot,initial});setDraft(null);setEditing(false);setReason('')
    setExpandedProvinces({})
    setOrder(snapshot?sortProvinces(snapshot.document.provinces).map(p=>p.id):initial?sortProvinces(initial.provinces).map(p=>p.id):[])
  },[])
  const applyError=useCallback((error:unknown)=>{
    if(error instanceof ReportRequestError&&error.status===401){setRole(null);setData(null);setDraft(null);setEditing(false)}
    setError(error instanceof Error?error.message:'Laporan belum dapat dimuat.')
  },[])
  const load=useCallback(async(from:string,to:string,snapshotDate?:string)=>{
    const id=++loadId.current;historyId.current++;setChartLoading(false);setLoading(true);setError('');setData(null);setDraft(null);setEditing(false);setOrder([])
    try{
      const query=new URLSearchParams({from,to});if(snapshotDate)query.set('snapshot',snapshotDate)
      const result=await request<Payload>(`?${query}`)
      if(id!==loadId.current)return
      applyPayload(result);setViewingRecap(snapshotDate||'')
    }catch(error){if(id!==loadId.current)return;applyError(error)}
    finally{if(id===loadId.current)setLoading(false)}
  },[applyPayload,applyError])
  async function loadHistory(from:string,to:string){
    const id=++historyId.current
    setRange({from,to})
    if(from<'2026-11-10'||from>to||to>today()){setChartLoading(false);return}
    setChartLoading(true);setError('')
    try{
      const result=await request<Payload>(`?${new URLSearchParams({from,to})}`)
      if(id===historyId.current)setData(current=>current?{...current,history:result.history}:current)
    }catch(error){if(id===historyId.current)applyError(error)}
    finally{if(id===historyId.current)setChartLoading(false)}
  }
  useEffect(()=>{
    let active=true
    async function initialize(){
      try{
        const result=await request<Payload>(`?from=2026-11-10&to=${today()}`)
        if(active)applyPayload(result)
      }catch(error){if(active&&!(error instanceof ReportRequestError&&error.status===401))applyError(error)}
      finally{if(active)setLoading(false)}
    }
    void initialize()
    return()=>{active=false}
  },[applyPayload,applyError])
  useEffect(()=>{if(!dirty&&!unsavedNote)return;const prevent=(event:BeforeUnloadEvent)=>{event.preventDefault()};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)},[dirty,unsavedNote])
  const summary=useMemo(()=>document?summarize(document):null,[document])
  const previousDocument=useMemo(()=>data?.previous?validateDocument(data.previous.document):null,[data?.previous])
  const previousPoint=data?.history.filter(point=>point.date<date).at(-1)
  const previousSummary=previousDocument?summarize(previousDocument):previousPoint?.summary.all
  const previousAccounts=previousDocument?recordedAccountsByRole(previousDocument):undefined
  const accountCounts=document?recordedAccountsByRole(document):[]
  function updateProvince(id:string,update:(province:ProvinceReport)=>void){
    setDraft(current=>{const base=current??baseline;if(!base)return current;const provinces=base.provinces.map(p=>{if(p.id!==id)return p;const copy=structuredClone(p);update(copy);return copy});return {...base,provinces}});setNotice('')
  }
  function toggleAccount(provinceId:string,accountRole:AccountRole){
    updateProvince(provinceId,province=>{const account=province.accounts[accountRole],next=account.status==='ada'?'tc':'ada';account.status=next;if(next==='tc'){account.count=null;account.details=[]}else if(account.count===0)account.count=null})
  }
  function requestToggleAccount(provinceId:string,accountRole:AccountRole){
    const account=document?.provinces.find(p=>p.id===provinceId)?.accounts[accountRole]
    if(!account)return
    if(account.status==='tidak_ada'||(account.status==='ada'&&(account.details.length>0||account.count!==null))){setAccountToggle({id:provinceId,role:accountRole});return}
    toggleAccount(provinceId,accountRole)
  }
  function updateWorkflowPackage(provinceId:string,packageId:string,change:(pkg:ReportPackage)=>void){
    if(viewingRecap||busy)return
    const base=draft||data?.snapshot?.document||data?.initial
    if(!base)return
    const next=structuredClone(base),province=next.provinces.find(item=>item.id===provinceId),pkg=province?.packages.find(item=>item.id===packageId)
    if(!pkg?.active||!pkg.confirmed||!baseline?.provinces.some(p=>p.id===provinceId&&p.packages.some(item=>item.id===packageId&&item.confirmed)))return
    change(pkg)
    if(editing){setDraft(next);setNotice('Perubahan status menunggu Simpan perubahan.');return}
    void save(false,next)
  }
  function advancePackage(provinceId:string,packageId:string){
    updateWorkflowPackage(provinceId,packageId,pkg=>{const current=workflowStatusOf(pkg)
      if(current==='pu'){pkg.pu='selesai';pkg.bpkad='proses';if(pkg.repairStatus==='proses'){pkg.repairStatus='selesai';pkg.perbaikan='selesai'};recordWorkflow(pkg,'bpkad','advanced');return}
      if(current==='bpkad'){pkg.bpkad='selesai';pkg.apip='proses';recordWorkflow(pkg,'apip','advanced');return}
      if(current==='apip'){pkg.apip='selesai';recordWorkflow(pkg,'ready','advanced');return}
      if(current==='ready'){recordWorkflow(pkg,'received','advanced')}
    })
  }
  function returnPackage(provinceId:string,packageId:string,note:string){
    updateWorkflowPackage(provinceId,packageId,pkg=>{if(!(pkg.bpkad==='proses'||pkg.bpkad==='selesai'||pkg.apip==='proses'))return;recordWorkflow(pkg,'pu','repair',note.trim());pkg.returnTarget='pu';pkg.pu='proses';pkg.bpkad='-';pkg.apip='-';pkg.repairStatus='proses';pkg.perbaikan='proses'})
  }
  function resetWorkflow(provinceId:string,packageId:string){
    updateWorkflowPackage(provinceId,packageId,pkg=>{pkg.workflowStatus='pu';pkg.pu=pkg.name.trim()?'proses':'-';pkg.bpkad='-';pkg.apip='-';pkg.perbaikan='-';pkg.repairStatus='-';pkg.returnTarget=null;pkg.workflowHistory=[]})
  }
  function removeDraftPackage(provinceId:string,packageId:string){
    updateProvince(provinceId,province=>{province.packages=province.packages.filter(pkg=>pkg.id!==packageId)})
  }
  function clearProvinceData(provinceId:string){
    updateProvince(provinceId,province=>{province.totalPackages=null;province.integratedPackages=null;province.notes='';province.followUp='';province.notesHistory=[];for(const accountRole of ROLES){const account=province.accounts[accountRole];account.status='tc';account.count=null;account.details=[];account.note=''}for(const pkg of province.packages){if(pkg.active){pkg.active=false;pkg.inactiveReason='Data provinsi dihapus oleh pengguna'}}})
    setNotice(`${labelProvince(provinceId)} dikosongkan di draf. Paket dipindahkan ke arsip nonaktif agar riwayat tetap ada.`)
  }
  function applySavedSnapshot(saved:ReportSnapshot,source:'manual'|'import'|'recap',changed:string[],reason:string,recapSaved=false,preserveEditMode=false){
    const document=validateDocument(saved.document),snapshot={...saved,document}
    const historyPoint:ReportHistoryPoint={date:saved.date,summary:{all:summarize(document),provinces:document.provinces.map(p=>{const summary=provinceSummary(p);return {id:p.id,total:summary.totalPackages,integrated:summary.integratedPackages,percent:summary.percent,accounts:ROLES.filter(accountRole=>p.accounts[accountRole].status==='ada').length}})}}
    const change:ReportChange={id:-saved.revision,report_date:saved.date,revision:saved.revision,created_at:saved.updated_at,actor_role:role||'user',source,reason,changed_provinces:changed}
    setData(current=>current?{...current,snapshot,previous:current.snapshot&&current.snapshot.date<saved.date?current.snapshot:current.previous,initial:null,history:[...current.history.filter(point=>point.date!==saved.date),historyPoint].sort((a,b)=>a.date.localeCompare(b.date)),changes:[change,...(current.snapshot?.date===saved.date?current.changes:[])].slice(0,50),recapSavedForToday:recapSaved||current.recapSavedForToday}:current)
    setDraft(preserveEditMode?document:null);setEditing(preserveEditMode);setOrder(sortProvinces(document.provinces).map(p=>p.id))
  }
  async function save(propagateError=false,documentOverride?:ReportDocument,preserveEditMode=false):Promise<ReportSnapshot|null>{
    const documentToSave=documentOverride||draft
    if(!documentToSave)return null
    if(data?.snapshot&&!dirty&&!documentOverride)return data.snapshot
    const emptyPackage=documentToSave.provinces.flatMap(province=>province.packages.map(pkg=>({province,pkg}))).find(({pkg})=>!pkg.name.trim())
    if(emptyPackage){
      const message=`${provinceName(emptyPackage.province.id,emptyPackage.province.name)}: nama paket wajib diisi. Lengkapi atau hapus kartu paket kosong sebelum submit.`
      if(propagateError)throw new Error(message)
      setError(message)
      return null
    }
    setBusy('save');setError('');setNotice('')
    try{
      const before=data?.snapshot?.document||data?.initial
      validateDocument(documentToSave,before??undefined)
      const changed=documentToSave.provinces.filter(p=>JSON.stringify(p)!==JSON.stringify(before?.provinces.find(row=>row.id===p.id))).map(p=>p.id)
      const saved=await request<ReportSnapshot>('',{method:'POST',body:JSON.stringify({date,revision:data?.snapshot?.revision||0,document:documentToSave,source:'manual',reason})})
      applySavedSnapshot(saved,'manual',changed,reason,false,preserveEditMode);setNotice(`Perubahan ${dateLabel(saved.date)} berhasil disimpan · Revisi ${saved.revision}.`);return saved
    }catch(error){const message=error instanceof Error?error.message:'Perubahan belum tersimpan. Draf tetap tersedia.';if(propagateError)throw new Error(message);setError(message);return null}finally{setBusy('')}
  }
  async function saveProvinceNotes(provinceId:string,analysis:string,followUp:string):Promise<void>{
    const current=draft||data?.snapshot?.document||data?.initial
    if(!current)throw new Error('Laporan belum tersedia untuk menyimpan catatan.')
    const next=structuredClone(current),province=next.provinces.find(row=>row.id===provinceId)
    if(!province)throw new Error('Provinsi tidak ditemukan pada laporan ini.')
    if(province.notesHistory.length>=200)throw new Error('Riwayat catatan provinsi ini sudah mencapai batas 200 entri.')
    province.notes=analysis;province.followUp=followUp
    province.notesHistory.push({id:crypto.randomUUID(),analysis,followUp,createdAt:null})
    const saved=await save(true,next,editing)
    if(saved)setNotice(`Catatan ${labelProvince(provinceId)} tersimpan dalam riwayat. Revisi ${saved.revision}.`)
  }
  function guard(label:string,action:(latest?:ReportSnapshot)=>void){if(dirty)setPending({label,action});else action()}
  async function resolvePending(keep:boolean){
    if(!pending)return
    const action=pending.action
    if(keep){const saved=await save();if(!saved)return;setPending(null);action(saved)}
    else{setDraft(null);setEditing(false);setPending(null);action()}
  }
  function ensureDraft(){const base=draft||data?.snapshot?.document||data?.initial;if(!base)return null;if(!draft){const next=validateDocument(base);setDraft(next);setOrder(sortProvinces(next.provinces).map(p=>p.id))}return base}
  function beginEdit(){if(viewingRecap)return;const base=data?.snapshot?.document||data?.initial;if(!base)return;if(!draft)setDraft(validateDocument(base));setEditing(true);setError('');setNotice('')}
  function cancelEdit(){guard('membatalkan Mode ubah',()=>{setDraft(null);setEditing(false);setError('');setNotice('')})}
  function finishClose(){if(editing)setModal(null);else guard('menutup panel',()=>setModal(null))}
  function closeModal(){if(unsavedNote)setDiscardNote(true);else finishClose()}
  function openProvince(id:string){
    ensureDraft();setError('');setNotice('')
    setModal({type:'province',id})
  }
  function openAccount(id:string,accountRole:AccountRole){
    ensureDraft();setError('');setNotice('')
    setModal({type:'account',id,role:accountRole})
  }
  function openWorkflow(id:string,step:Step,packageId?:string){
    ensureDraft();setError('');setNotice('')
    setModal({type:'workflow',id,step,packageId})
  }
  function openPackage(id:string,packageId:string){
    ensureDraft();setError('');setNotice('')
    setModal({type:'package',id,packageId})
  }
  function addDraftPackage(id:string){
    const pkg=newPackage('')
    updateProvince(id,province=>{province.packages.push(pkg)})
    setError('')
    setModal({type:'package',id,packageId:pkg.id})
  }
  async function saveModalChanges(packageNote?:string){
    if(!draft)throw new Error('Tidak ada perubahan untuk disimpan.')
    if(packageNote?.trim()){
      if(modal?.type!=='package')throw new Error('Catatan paket tidak dapat dikaitkan dengan modal ini.')
      const next=structuredClone(draft),province=next.provinces.find(row=>row.id===modal.id),pkg=province?.packages.find(row=>row.id===modal.packageId)
      if(!pkg)throw new Error('Paket tidak ditemukan pada draf.')
      pkg.note=packageNote.trim()
      await save(true,next,editing)
      return
    }
    await save(true,undefined,editing)
  }
  function addProvince(name:string){
    const label=name.trim(),base=`tambahan-${label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}`
    if(!label)throw new Error('Isi nama provinsi terlebih dahulu.')
    if(!document)throw new Error('Buat laporan sebelum menambah provinsi.')
    const id=base==='tambahan-'?`tambahan-${crypto.randomUUID()}`:base
    if(document.provinces.some(p=>p.id===id||provinceName(p.id,p.name).toLocaleLowerCase('id-ID')===label.toLocaleLowerCase('id-ID')))throw new Error('Provinsi tersebut sudah ada di laporan.')
    const row=newProvince(label,id)
    setDraft(current=>current?{...current,provinces:[...current.provinces,row]}:current)
    setOrder(current=>[...current,id]);setModal(null);setError('');setNotice(`${label} ditambahkan ke draf. Pilih Simpan perubahan untuk mencatatnya.`)
  }
  async function saveRecap(latest?:ReportSnapshot){
    const snapshot=latest||data?.snapshot,documentToSave=snapshot?.document||data?.initial
    if(!documentToSave){setError('Tidak ada data untuk direkap.');return}
    const recapDate=today()
    setBusy('recap');setError('');setNotice('')
    try{const saved=await request<ReportSnapshot>('',{method:'POST',body:JSON.stringify({date:recapDate,revision:snapshot?.date===recapDate?snapshot.revision:0,document:documentToSave,source:'recap',reason:'Rekap harian'})});applySavedSnapshot(saved,'recap',[], 'Rekap harian',true);setNotice(`Rekap ${dateLabel(saved.date)} berhasil disimpan · Revisi ${saved.revision}.`)}catch(error){setError(error instanceof Error?error.message:'Rekap belum dapat disimpan.')}finally{setBusy('')}
  }
  async function exportReport(snapshot:ReportSnapshot,format:'pdf'|'docx'){
    setBusy(format);setError('')
    try{
      const filename='Laporan-ASB-'+snapshot.date+'.'+format
      if(format==='pdf'){
        const {createReportPdf}=await import('@/lib/report/pdf')
        createReportPdf(snapshot).save(filename)
      }else{
        const {createReportDocx}=await import('@/lib/report/docx')
        download(createReportDocx(snapshot),filename,'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      }
      setModal(null)
    }catch(error){setError(error instanceof Error?error.message:'File laporan belum dapat dibuat.')}finally{setBusy('')}
  }
  async function downloadTemplate(document:ReportDocument,date:string){
    const {createReportWorkbook}=await import('@/lib/report/excel')
    download(createReportWorkbook(document,date),`Template-ASB-${date}.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  }
  async function template(latest?:ReportSnapshot){
    const snapshot=latest||data?.snapshot,templateDocument=snapshot?.document||data?.initial
    if(!templateDocument){setError('Data laporan belum tersedia untuk membuat template.');return}
    setBusy('excel');setError('')
    try{await downloadTemplate(templateDocument,snapshot?.date||today())}catch(error){setError(error instanceof Error?error.message:'Template belum dapat dibuat.')}finally{setBusy('')}
  }
  function openImport(latest?:ReportSnapshot){
    const snapshot=latest||data?.snapshot
    const base=snapshot?.document||data?.initial
    if(!base||viewingRecap)return
    setImportTarget({document:base,date:snapshot?.date||date,revision:snapshot?.revision??0})
  }
  async function saveImport(rows:ImportRow[],selected:ReadonlySet<string>,mode:ImportMode){
    if(!importTarget)throw new Error('Buka kembali pratinjau untuk menyimpan impor.')
    const chosen=rows.filter(row=>row.changed&&selected.has(row.id))
    if(!chosen.length)throw new Error('Pilih setidaknya satu provinsi.')
    const document=selectImportRows(importTarget.document,chosen,selected)
    const reason=mode==='excel'?'Impor Excel':'Impor JSON SIPASTI Pemda'
    const saved=await request<ReportSnapshot>('',{method:'POST',body:JSON.stringify({
      date:importTarget.date,revision:importTarget.revision,document,source:'import',reason,
    })})
    const accounts=chosen.flatMap(row=>row.accounts)
    const sum=<T,>(values:T[],count:(value:T)=>number)=>values.reduce((total,value)=>total+count(value),0)
    const accountsAdded=sum(accounts,a=>a.added.length), accountsUpdated=sum(accounts,a=>a.updated.length)
    const packagesAdded=sum(chosen,row=>row.packages.added.length), packagesUpdated=sum(chosen,row=>row.packages.updated.length)
    const roleChanges=accounts.filter(a=>a.summaryChanged).length
    applySavedSnapshot(saved,'import',chosen.map(row=>row.id),reason)
    setImportTarget(null);setTab('table');setError('')
    setNotice(`Impor berhasil. ${chosen.length} provinsi diperbarui. Rincian akun: ${accountsAdded} baru, ${accountsUpdated} diperbarui. Paket: ${packagesAdded} baru, ${packagesUpdated} diperbarui.${roleChanges?` Ringkasan ${roleChanges} peran berubah.`:''}`)
  }
  async function logout(){setBusy('logout');try{await request('/auth',{method:'DELETE'});setRole(null);setData(null);setDraft(null);setEditing(false);setModal(null);setNotice('');setError('')}catch(error){setError(error instanceof Error?error.message:'Belum dapat keluar.')}finally{setBusy('')}}
  const selectedProvince=modal&&'id'in modal?document?.provinces.find(p=>p.id===modal.id):null
  const selectedPackage=modal?.type==='package'?selectedProvince?.packages.find(pkg=>pkg.id===modal.packageId):null
  const rows=document?order.map(id=>document.provinces.find(p=>p.id===id)!).filter(p=>p&&provinceName(p.id,p.name).toLowerCase().includes(query.toLowerCase())&&matchesQuickFilter(p,filterStage,filterStatus)):[]
  const canEditModal=Boolean(modal&&'id' in modal)&&!busy&&!viewingRecap
  const canDeleteData=editing&&canEditModal
  const toggleTarget=accountToggle?document?.provinces.find(p=>p.id===accountToggle.id)?.accounts[accountToggle.role]:undefined
  const filterStatusOptions: [FilterStatus,string][]=filterStage==='stage1'||filterStage==='stage2'||filterStage==='stage3'?[['all','Semua status'],['ada','Ada'],['tc','T/C'],['none','Tidak ada']]:filterStage==='stage4'?[['all','Semua status'],['selesai','Selesai'],['proses','Proses'],['not-started','- / Belum dimulai'],['nd','N/D']]:filterStage==='stage5'?[['all','Semua status'],['selesai','Selesai'],['proses','Proses'],['not-started','- / Belum dimulai'],['nd','N/D']]:[['all','Semua status'],['ada','Ada'],['tc','T/C'],['none','Tidak ada'],['selesai','Selesai'],['proses','Proses'],['not-started','- / Belum dimulai'],['nd','N/D']]
  const filterActive=Boolean(query)||filterStage!=='all'||filterStatus!=='all'
  function resetFilters(){setQuery('');setFilterStage('all');setFilterStatus('all')}
  const rowHandlers=useRef<RowActions|null>(null)
  useLayoutEffect(()=>{rowHandlers.current={
    openProvince,openAccount,openWorkflow,openPackage,
    toggleAccount:requestToggleAccount,
    addPackage:addDraftPackage,
    updatePackage:(id,packageId,update)=>updateProvince(id,province=>{const pkg=province.packages.find(item=>item.id===packageId);if(pkg)update(pkg)}),
    removePackage:removeDraftPackage,
    toggleExpanded:(id,expanded)=>setExpandedProvinces(current=>({...current,[id]:expanded})),
  }})
  const [rowActions]=useState<RowActions>(()=>({
    openProvince:id=>rowHandlers.current?.openProvince(id),
    openAccount:(id,accountRole)=>rowHandlers.current?.openAccount(id,accountRole),
    toggleAccount:(id,accountRole)=>rowHandlers.current?.toggleAccount(id,accountRole),
    openWorkflow:(id,step,packageId)=>rowHandlers.current?.openWorkflow(id,step,packageId),
    openPackage:(id,packageId)=>rowHandlers.current?.openPackage(id,packageId),
    addPackage:id=>rowHandlers.current?.addPackage(id),
    updatePackage:(id,packageId,update)=>rowHandlers.current?.updatePackage(id,packageId,update),
    removePackage:(id,packageId)=>rowHandlers.current?.removePackage(id,packageId),
    toggleExpanded:(id,expanded)=>rowHandlers.current?.toggleExpanded(id,expanded),
  }))
  return <SuiteSurface className={s.page}>
    <a className={s.skip} href="#report-content">Lewati ke laporan</a>
    <div className={`${s.frame} ${loading||!role?s.loginFrame:''}`}>
      <main id="report-content">
        <h1 className={s.srOnly}>Laporan ASB Provinsi</h1>
        {loading?<ReportLoader checkingAccess={!role}/>:!role?<section className={s.login} aria-labelledby="report-login-title"><div className={s.loginMark}><Table size={28} weight="duotone"/></div><h2 id="report-login-title">Buka Laporan</h2><p>Masukkan PIN admin atau penginput untuk melihat laporan.</p><form onSubmit={async event=>{event.preventDefault();setBusy('login');setError('');try{const result=await request<{role:'admin'|'user'}>('/auth',{method:'POST',body:JSON.stringify({pin})});setRole(result.role);setPin('');await load(range.from,range.to)}catch(error){setError(error instanceof Error?error.message:'Akses belum dapat dibuka.')}finally{setBusy('')}}}><label htmlFor="report-pin">PIN</label><input id="report-pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" minLength={6} maxLength={12} autoComplete="current-password" value={pin} onChange={e=>setPin(e.target.value)} required aria-describedby={error?'report-login-error':undefined}/>{error&&<p id="report-login-error" role="alert" className={s.error}>{error}</p>}<button className={s.primaryButton} disabled={Boolean(busy)} type="submit">{busy==='login'?'Memeriksa...':'Buka Laporan'}</button></form><p className={s.quiet}>Belum punya PIN? Hubungi admin laporan.</p></section>:<>
          <div className={s.reportToolbar}><div className={s.latestLabel}><span>{viewingRecap?'Rekap tersimpan':'Laporan terbaru'}</span><strong>{data?.snapshot?dateLabel(data.snapshot.date):'Data sumber · belum ada rekapitulasi tersimpan'}</strong><small>Terakhir diperbarui {data?.snapshot?timeLabel(data.snapshot.updated_at):'Belum ada pembaruan'}</small></div><div className={s.toolActions} role="group" aria-label="Aksi laporan">{viewingRecap?<button type="button" className={s.button} onClick={()=>void load(range.from,range.to)} disabled={Boolean(busy)||loading}><ArrowClockwise size={17}/>Kembali ke terbaru</button>:!data?.recapSavedForToday&&<button type="button" className={s.primaryButton} onClick={()=>guard('simpan rekap',latest=>void saveRecap(latest))} disabled={Boolean(busy)||loading}><Check size={18}/>Simpan rekap</button>}<button type="button" className={s.iconButton} aria-label="Unduh template Excel" title="Unduh template Excel" disabled={!document||Boolean(busy)||loading} onClick={()=>guard('unduh template',latest=>void template(latest))}><FileXls size={19}/></button><button type="button" className={s.iconButton} aria-label="Impor data" title="Impor Excel atau JSON" disabled={!document||Boolean(busy)||loading||Boolean(viewingRecap)} onClick={()=>guard('impor data',openImport)}><UploadSimple size={19}/></button><button type="button" className={s.iconButton} aria-label="Unduh laporan" title="Unduh PDF atau Word" disabled={!data?.snapshot||Boolean(busy)||loading} onClick={()=>guard('unduh laporan',latest=>{const snapshot=latest||data?.snapshot;if(snapshot){setError('');setModal({type:'export',snapshot})}})}><DownloadSimple size={19}/></button><ThemePicker/>{role==='admin'&&<button type="button" className={s.iconButton} aria-label="Pengaturan PIN laporan" title="Pengaturan PIN" onClick={()=>{setError('');setModal({type:'access'})}} disabled={Boolean(busy)}><Gear size={19}/></button>}{role&&<button type="button" className={s.iconButton} aria-label="Keluar dari laporan" title="Keluar" onClick={()=>guard('keluar',()=>void logout())} disabled={Boolean(busy)}><SignOut size={18}/></button>}</div></div>
          {!viewingRecap&&data?.recapSavedForToday&&<p className={s.notice} role="status">Rekap hari ini sudah tersimpan. Lihat perkembangannya di tab Perkembangan</p>}
          {viewingRecap&&<p className={s.notice} role="status">Sedang melihat rekap {dateLabel(viewingRecap)} dalam mode baca.</p>}
          {error&&<div className={s.error} role="alert">{error} <button type="button" className={s.iconButton} aria-label="Muat ulang laporan" title="Muat ulang" disabled={Boolean(busy)} onClick={()=>guard('muat ulang',()=>void load(range.from,range.to))}><ArrowClockwise size={17}/></button></div>}
          {notice&&<p role="status" className={s.notice}>{notice}</p>}
          {data&&<>
            <div className={s.tabs} aria-label="Bagian laporan"><button type="button" aria-pressed={tab==='table'} onClick={()=>setTab('table')}><Table size={17}/>Tabel Progres</button><button type="button" aria-pressed={tab==='chart'} onClick={()=>guard('lihat perkembangan',()=>setTab('chart'))}><ChartLineUp size={17}/>Perkembangan</button>{role==='admin'&&<button type="button" aria-pressed={tab==='history'} onClick={()=>guard('lihat riwayat',()=>setTab('history'))}>Riwayat</button>}</div>
            {tab==='table'&&summary&&<details className={s.reportSummary}>
              <summary><span>Ringkasan akun dan ASB</span><CaretDown size={16}/></summary>
              <div className={s.reportSummaryGrid}>
                {ROLES.map((accountRole,index)=>{
                  const count=accountCounts[index]
                  const hasUncountedAccounts=count===0&&summary.roles[index]>0
                  return <article className={s.reportSummaryCard} key={accountRole}>
                    <span>{ROLE_LABELS[accountRole]}</span>
                    <SummaryValue value={hasUncountedAccounts?null:count} previous={previousAccounts?.[index]}/>
                    <small>{hasUncountedAccounts?'Jumlah akun belum diisi':'Akun tercatat'}</small>
                    <small>{summary.roles[index]} provinsi dengan akun</small>
                  </article>
                })}
                <article className={s.reportSummaryCard}><span>Total ASB</span>
                  <SummaryValue value={summary.totalPackages} previous={previousSummary?.totalPackages}/>
                  <small>Paket aktif terkonfirmasi</small>
                </article>
                <article className={s.reportSummaryCard}><span>Paket integrasi SIPD</span>
                  <SummaryValue value={summary.integratedPackages} previous={previousSummary?.integratedPackages}/>
                  <small>Siap integrasi atau diterima SIPD</small>
                </article>
              </div>
            </details>}
            {tab==='table'&&<>
              {!document?<section className={s.empty}><h2>Data rekap belum tersedia</h2><p>Muat ulang setelah rekap awal disiapkan.</p></section>:<>
                <div className={s.tableBar}><h2 className={s.srOnly}>Progres provinsi</h2><div className={s.tableControls}><label className={s.searchLabel}>Cari provinsi<input type="search" placeholder="Ketik nama provinsi" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className={s.quickFilters}><label>Tahap<select aria-label="Filter tahap" value={filterStage} onChange={e=>{setFilterStage(e.target.value as FilterStage);setFilterStatus('all')}}><option value="all">Semua Tahapan</option><option value="stage1">Tahap 1 · Sekda</option><option value="stage2">Tahap 2 · Pimpinan/APIP</option><option value="stage3">Tahap 3 · Penyusun</option><option value="stage4">Tahap 4 · Paket</option><option value="stage5">Tahap 5 · Integrasi</option></select></label><label>Status<select aria-label="Filter status" value={filterStatus} onChange={e=>setFilterStatus(e.target.value as FilterStatus)}>{filterStatusOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div><div className={s.editControl}><span>{viewingRecap?'Mode lihat':'Mode ubah'}</span><button type="button" className={editing?s.cancelButton:s.iconButton} aria-label={editing?'Simpan perubahan':'Ubah tabel'} title={viewingRecap?'Rekap tersimpan hanya untuk dilihat':editing?'Simpan perubahan':'Ubah tabel'} disabled={Boolean(busy)||Boolean(viewingRecap)||(editing&&!dirty)} onClick={()=>editing?void save():beginEdit()}>{editing?<><Check size={16}/>Simpan perubahan</>:<PencilSimple size={19}/>}</button>{editing&&<button type="button" className={s.cancelButton} onClick={cancelEdit} disabled={Boolean(busy)}><X size={16}/>Batal</button>}</div></div></div>
                <div className={s.statusLegend} aria-label="Legenda status"><span className={s.legendDone}><Check size={15}/>Ada / Selesai</span><span className={s.legendStageProcess}><Clock size={15}/>Proses Tahap 4</span><span className={s.legendRepair}><Warning size={15}/>Perbaikan</span><span className={s.legendWarning}><Warning size={15}/>T/C · tidak tercatat, perlu dilengkapi</span><span className={s.legendAbsent}><XCircle size={15}/>Tidak ada · sudah dikonfirmasi</span><span className={s.legendUnknown}><Minus size={15}/>N/D · belum ada data</span></div>
                <div className={s.resultCount}><span role="status">{rows.length} dari {document.provinces.length} provinsi</span>{filterActive&&<button type="button" className={s.textButton} onClick={resetFilters}>Hapus filter</button>}</div>
                <a className={s.skip} href="#report-after-table">Lewati tabel</a>
                <div className={s.tableScroll} role="region" aria-label="Tabel progres ASB. Geser ke samping untuk melihat tahapan lainnya." tabIndex={0}><fieldset className={s.tableFieldset} disabled={Boolean(busy)}><table className={s.reportTable}><caption className={s.srOnly}>Tabel progres ASB. Geser ke samping untuk melihat tahapan lainnya. Urutan mengutamakan provinsi dengan paket Aplikasi Utama, lalu jumlah peran dengan akun dan progres paket.</caption>
                  <thead>
                    <tr>
                      <th scope="col" rowSpan={2} className={s.numberHead}>No</th>
                      <th scope="col" rowSpan={2} className={s.provinceHead}><div className={s.provinceHeadContent}><span>Provinsi</span>{editing&&<button type="button" className={s.addProvinceButton} aria-label="Tambah provinsi" title="Tambah provinsi" disabled={Boolean(busy)} onClick={()=>{setNewProvinceLabel('');setAddProvinceError('');setError('');setModal({type:'addProvince'})}}><Plus size={17}/></button>}</div></th>
                      <th scope="col" rowSpan={2}>Nama Paket</th>
                      <th scope="colgroup" colSpan={1} className={s.stageOne}><span>Tahap 1</span>Akun Sekda</th><th scope="colgroup" colSpan={3} className={s.stageTwo}><span>Tahap 2</span>Pimpinan &amp; APIP</th><th scope="colgroup" colSpan={2} className={s.stageThree}><span>Tahap 3</span>Penyusun</th><th scope="colgroup" colSpan={4} className={s.stageFour}><span>Tahap 4</span>Proses ASB</th><th scope="colgroup" colSpan={2} className={s.stageFive}><span>Tahap 5</span>Integrasi SIPD</th><th scope="colgroup" colSpan={3}>Ringkasan</th></tr><tr>{['Status Akun','Kepala Dinas','Kepala BPKAD','APIP','Harga','ASB','PU','BPKAD','APIP','Perbaikan','Total paket','Siap integrasi','% integrasi','Progres keseluruhan','Posisi tahapan'].map((label,column)=><th scope="col" key={column}>{label}</th>)}</tr></thead>
                  {rows.map((p,index)=><ProvinceRows key={p.id} province={p} index={index} editing={editing} open={Boolean(expandedProvinces[p.id])} actions={rowActions}/>)}<tfoot><tr><th scope="row" colSpan={3}>Total semua provinsi · akun tercatat</th>{summary?.roles.map((count,index)=><td key={index}>{count}</td>)}<td colSpan={4}/><td>{summary?.totalPackages??'N/D'}</td><td>{summary?.integratedPackages??'N/D'}</td><td>{summary?.integrationPercent==null?'-':`${summary.integrationPercent}%`}</td><td>{summary?.overallProgressPercent==null?'-':`${summary.overallProgressPercent.toLocaleString('id-ID')}%`}</td><td>-</td></tr></tfoot>
                </table></fieldset>{rows.length===0&&<div className={s.emptyDetail}><p>Tidak ada provinsi yang cocok dengan pencarian atau filter.</p><button type="button" className={s.button} onClick={resetFilters}>Hapus filter</button></div>}</div>
                <p id="report-after-table" tabIndex={-1} className={s.quiet}>Jumlah paket dihitung dari paket aktif terkonfirmasi. Provinsi dengan paket terkonfirmasi di Aplikasi Utama berada di Tahap 4. Provinsi lainnya mengikuti tahap akun tertinggi.</p>
                {document.source&&<p className={s.source}>Sumber awal: {document.source.label}</p>}
              </>}
            </>}
            {tab==='chart'&&<ReportChart history={data.history} provinces={document?.provinces||[]} from={range.from} to={range.to} maxDate={maxDate} loading={chartLoading} onRange={(from,to)=>void loadHistory(from,to)} onOpenRecap={snapshotDate=>{setTab('table');void load(range.from,range.to,snapshotDate)}}/>}
            {tab==='history'&&role==='admin'&&<section className={s.history}><h2>Riwayat revisi · {dateLabel(date)}</h2>{data.changes.length?data.changes.map(change=><article key={change.id}><strong>Revisi {change.revision}</strong><p>{timeLabel(change.created_at)} | {change.actor_role==='admin'?'Admin':'Penginput'} | {change.source==='import'?'Impor data':change.source==='recap'?'Simpan rekap':change.source==='seed'?'Data sumber awal':'Ubah tabel'}</p><p>{change.reason||'Laporan diperbarui.'}</p>{change.changed_provinces.length>0&&<small>{change.changed_provinces.map(labelProvince).join(', ')}</small>}</article>):<p className={s.emptyDetail}>Belum ada perubahan tersimpan untuk tanggal ini.</p>}</section>}
          </>}
        </>}
      </main>
      {!loading&&<footer className={s.footer}>{data?.snapshot&&<span>Terakhir disimpan {timeLabel(data.snapshot.updated_at)}</span>}<button type="button" className={s.iconButton} aria-label="Muat ulang laporan" title="Muat ulang" onClick={()=>guard('muat ulang',()=>void load(range.from,range.to))} disabled={Boolean(busy)||loading}><ArrowClockwise size={17}/></button></footer>}
    </div>
            {(['save','recap'].includes(busy)&&!modal)&&<div className={s.savingOverlay} role="status" aria-live="polite"><span className={s.savingIndicator}>Menyimpan perubahan...</span></div>}
    {accountToggle&&toggleTarget&&<ConfirmDialog danger={toggleTarget.status==='ada'} title={toggleTarget.status==='ada'?'Ubah status menjadi T/C?':'Ubah status menjadi Ada?'} confirmLabel="Ubah status" onClose={()=>setAccountToggle(null)} onConfirm={()=>{toggleAccount(accountToggle.id,accountToggle.role);setAccountToggle(null)}}>
      <p>{toggleTarget.status==='ada'?`Jumlah akun${toggleTarget.details.length?` dan ${toggleTarget.details.length} rincian akun`:''} ${ROLE_LABELS[accountToggle.role]} di ${labelProvince(accountToggle.id)} akan dikosongkan dari draf.`:`${ROLE_LABELS[accountToggle.role]} di ${labelProvince(accountToggle.id)} sudah dikonfirmasi Tidak ada. Status ini akan diganti menjadi Ada.`}</p>
    </ConfirmDialog>}
    {discardNote&&<ConfirmDialog title="Buang catatan yang belum disimpan?" confirmLabel="Buang catatan" onClose={()=>setDiscardNote(false)} onConfirm={()=>{setDiscardNote(false);finishClose()}}><p>Catatan yang sudah diketik akan hilang. Untuk menyimpannya, pilih Batal lalu Simpan perubahan.</p></ConfirmDialog>}
    {importTarget&&<ReportImport target={importTarget} onClose={()=>setImportTarget(null)} onTemplate={()=>downloadTemplate(importTarget.document,importTarget.date)} onSave={saveImport}/>}
    {modal&&<ReportDialog
      title={modal.type==='access'?'Pengaturan PIN':modal.type==='addProvince'?'Tambah provinsi':modal.type==='account'?`${ROLE_LABELS[modal.role]} · ${provinceName(modal.id,selectedProvince?.name)}`:modal.type==='package'?'Detail Paket':modal.type==='workflow'?`Progres ${STEP_LABELS[modal.step]} · ${provinceName(modal.id,selectedProvince?.name)}`:modal.type==='export'?'Unduh laporan':provinceName(modal.id,selectedProvince?.name)}
      packageDialog={modal.type==='package'}
      onClose={closeModal}
      busy={Boolean(busy)}
      error={error}
      onDelete={modal.type==='province'&&selectedProvince&&canDeleteData?()=>clearProvinceData(selectedProvince.id):undefined}
      deletePrompt="Data akun dan catatan provinsi akan dikosongkan. Semua paket aktif dipindahkan ke arsip nonaktif; nama dan riwayatnya tetap tersimpan."
    >
      {modal.type==='access'?<AccessPanel onSave={body=>request('/access',{method:'PUT',body:JSON.stringify(body)})}/>
      :modal.type==='addProvince'?<form className={s.formFields} onSubmit={event=>{event.preventDefault();try{addProvince(newProvinceLabel)}catch(error){setAddProvinceError(error instanceof Error?error.message:'Provinsi belum dapat ditambahkan.')}}}><label>Nama provinsi<input autoFocus value={newProvinceLabel} maxLength={120} onChange={event=>{setNewProvinceLabel(event.target.value);setAddProvinceError('')}} placeholder="Masukkan nama provinsi" required/></label>{addProvinceError&&<p role="alert" className={s.error}>{addProvinceError}</p>}<button className={s.primaryButton} type="submit">Tambah provinsi</button></form>
      :modal.type==='export'?<div className={s.toolActions}><button className={s.button} type="button" disabled={Boolean(busy)} onClick={()=>void exportReport(modal.snapshot,'pdf')}>Unduh PDF</button><button className={s.primaryButton} type="button" disabled={Boolean(busy)} onClick={()=>void exportReport(modal.snapshot,'docx')}>Unduh Word</button></div>
      :selectedProvince&&selectedPackage&&modal.type==='package'?<PackagePanel pkg={selectedPackage} editable={canEditModal} canSave={dirty} onChange={update=>updateProvince(selectedProvince.id,province=>{const pkg=province.packages.find(item=>item.id===selectedPackage.id);if(pkg)update(pkg)})} onSave={saveModalChanges} onNoteDraft={setUnsavedNote}/>
      :selectedProvince&&modal.type==='workflow'?<WorkflowPanel province={selectedProvince} savedProvince={baseline?.provinces.find(province=>province.id===selectedProvince.id)} step={modal.step} packageId={modal.packageId} canTransition={!busy&&!viewingRecap} canDelete={canDeleteData} onAdvance={packageId=>advancePackage(selectedProvince.id,packageId)} onReturn={(packageId,note)=>returnPackage(selectedProvince.id,packageId,note)} onDelete={packageId=>resetWorkflow(selectedProvince.id,packageId)}/>
      :selectedProvince&&modal.type==='account'?<AccountPanel province={selectedProvince} role={modal.role} editable={canEditModal} canDelete={canDeleteData} canSave={dirty} onChange={update=>updateProvince(selectedProvince.id,update)} onSave={saveModalChanges}/>
      :selectedProvince&&modal.type==='province'?<ProvincePanel province={selectedProvince} editable={canEditModal} canDelete={canDeleteData} canSave={dirty} onChange={update=>updateProvince(selectedProvince.id,update)} onSaveNotes={saveProvinceNotes} onSaveChanges={saveModalChanges} onNoteDraft={setUnsavedNote}/>
      :<p className={s.emptyDetail}>Data yang diminta tidak tersedia.</p>}
    </ReportDialog>}
    {pending&&<ReportDialog title="Perubahan belum disimpan" onClose={()=>setPending(null)} busy={Boolean(busy)}><p>Simpan atau buang perubahan sebelum {pending.label} dilanjutkan.</p>{error&&<p className={s.error} role="alert">{error}</p>}<div className={s.guardActions}><button className={s.button} disabled={Boolean(busy)} onClick={()=>setPending(null)}>Kembali</button><button className={s.button} disabled={Boolean(busy)} onClick={()=>void resolvePending(false)}>Buang draf</button><button className={s.primaryButton} disabled={Boolean(busy)} onClick={()=>void resolvePending(true)}>{busy?'Menyimpan...':'Simpan & lanjut'}</button></div></ReportDialog>}
  </SuiteSurface>
}
