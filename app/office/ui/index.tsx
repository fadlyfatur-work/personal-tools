'use client'
import {useEffect,useId,useRef,type ReactNode} from 'react'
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

export function SidePanel({title,open,onClose,children}:{title:ReactNode;open:boolean;onClose():void;children:ReactNode}){
  const id=useId()
  const ref=useRef<HTMLElement>(null)
  useReturnFocus(open)
  useEffect(()=>{
    if(!open)return
    ref.current?.focus()
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!(event.target as HTMLElement)?.closest?.('dialog'))onClose()}
    document.addEventListener('keydown',onKey)
    return()=>document.removeEventListener('keydown',onKey)
  },[open,onClose])
  if(!open)return null
  return <aside ref={ref} className={s.panel} role="dialog" aria-modal="false" aria-labelledby={id} tabIndex={-1}>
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
