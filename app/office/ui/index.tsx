'use client'
import {useEffect,useId,useRef,useState,type InputHTMLAttributes,type ReactNode} from 'react'
import s from './ui.module.css'

export const ui=s

export function Toolbar({title,children}:{title:ReactNode;children?:ReactNode}){
  return <div className={s.toolbar}><h1 className={s.toolbarTitle}>{title}</h1>{children&&<div className={s.toolbarActions}>{children}</div>}</div>
}

export function SearchBox({value,onChange,label}:{value:string;onChange(v:string):void;label:string}){
  return <input className={`${s.input} ${s.search}`} type="search" aria-label={label} placeholder={`${label}…`} value={value} onChange={event=>onChange(event.target.value)}/>
}

export function Spinner({label}:{label?:string}){
  return <span className={s.spinner} role="status" aria-label={label??'Memuat'}/>
}

export function Skeleton({rows=4}:{rows?:number}){
  return <div className={s.skeleton} aria-hidden="true">{Array.from({length:rows},(_,index)=><span key={index}/>)}</div>
}

export function EmptyState({title,action}:{title:string;action?:ReactNode}){
  return <div className={s.empty}><p>{title}</p>{action}</div>
}

export function Tabs({tabs,value,onChange}:{tabs:{id:string;label:string}[];value:string;onChange(id:string):void}){
  return <div className={s.tabs} role="tablist">{tabs.map(tab=><button key={tab.id} type="button" role="tab" aria-selected={tab.id===value} className={s.tab} onClick={()=>onChange(tab.id)}>{tab.label}</button>)}</div>
}

function useReturnFocus(open:boolean){
  useEffect(()=>{
    if(!open)return
    const trigger=document.activeElement as HTMLElement|null
    return()=>{trigger?.focus?.()}
  },[open])
}

export function SidePanel({title,open,onClose,wide=false,children}:{title:ReactNode;open:boolean;onClose():void;wide?:boolean;children:ReactNode}){
  const id=useId()
  const ref=useRef<HTMLElement>(null)
  useReturnFocus(open)
  // Callers often pass a new onClose each render; keep it in a ref so typing (a re-render) never re-runs the focus below.
  const close=useRef(onClose)
  useEffect(()=>{close.current=onClose})
  useEffect(()=>{
    if(!open)return
    ref.current?.focus()
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!(event.target as HTMLElement)?.closest?.('dialog'))close.current()}
    document.addEventListener('keydown',onKey)
    return()=>document.removeEventListener('keydown',onKey)
  },[open])
  if(!open)return null
  return <aside ref={ref} className={wide?`${s.panel} ${s.panelWide}`:s.panel} role="dialog" aria-modal="false" aria-labelledby={id} tabIndex={-1}>
    <header className={s.panelHead}><h2 id={id}>{title}</h2><button type="button" className={s.ghost} onClick={onClose} aria-label="Tutup panel">×</button></header>
    <div className={s.panelBody}>{children}</div>
  </aside>
}

export function Modal({title,open,onClose,busy=false,wide=false,children}:{title:ReactNode;open:boolean;onClose():void;busy?:boolean;wide?:boolean;children:ReactNode}){
  const id=useId()
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{if(open&&ref.current&&!ref.current.open)ref.current.showModal()},[open])
  if(!open)return null
  return <dialog ref={ref} className={`${s.modal} ${wide?s.modalWide:''}`} aria-labelledby={id} onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
    <header className={s.panelHead}><h2 id={id}>{title}</h2><button type="button" className={s.ghost} onClick={onClose} disabled={busy} aria-label="Tutup">×</button></header>
    <div className={s.modalBody}>{children}</div>
  </dialog>
}

export function Wizard({steps,step,canNext,onBack,onNext,nextLabel,canBack=true,busy=false,children}:{steps:string[];step:number;canNext:boolean;onBack():void;onNext():void;nextLabel?:string;canBack?:boolean;busy?:boolean;children:ReactNode}){
  const last=step===steps.length-1
  return <div className={s.wizard}>
    <ol className={s.steps}>{steps.map((label,index)=><li key={label} aria-current={index===step?'step':undefined} data-done={index<step||undefined}>{label}</li>)}</ol>
    <p className={s.muted}>Langkah {step+1} dari {steps.length}</p>
    <div className={s.wizardBody}>{children}</div>
    <footer className={s.wizardFoot}>
      {step>0&&canBack&&<button type="button" className={s.secondary} disabled={busy} onClick={onBack}>Kembali</button>}
      <button type="button" className={s.button} disabled={!canNext||busy} onClick={onNext}>{last?(nextLabel??'Simpan'):'Lanjut'}</button>
    </footer>
  </div>
}

const eye=<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
const eyeOff=<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>

// Password/PIN field that starts hidden; the eye button reveals the value. `what` names it for screen readers.
export function PasswordInput({what='kata sandi',className=s.input,id,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'type'>&{what?:string}){
  const auto=useId(),inputId=id??auto
  const [shown,setShown]=useState(false)
  return <span className={s.password}>
    <input {...props} id={inputId} className={className} type={shown?'text':'password'}/>
    <button type="button" className={s.eye} aria-controls={inputId} aria-pressed={shown} aria-label={`${shown?'Sembunyikan':'Tampilkan'} ${what}`} title={`${shown?'Sembunyikan':'Tampilkan'} ${what}`} onClick={()=>setShown(value=>!value)}>{shown?eyeOff:eye}</button>
  </span>
}
