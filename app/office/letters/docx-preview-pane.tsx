'use client'
import {useEffect,useRef,useState} from 'react'
import styles from './documents.module.css'

// Renders the generated DOCX in the page so the user can check it before downloading.
export function DocxPreview({blob}:{blob:Blob}){
  const container=useRef<HTMLDivElement>(null)
  const[error,setError]=useState(false)
  useEffect(()=>{
    let cancelled=false
    import('docx-preview').then(({renderAsync})=>{
      if(cancelled||!container.current)return
      container.current.replaceChildren()
      return renderAsync(blob,container.current,undefined,{className:'docx',inWrapper:true,ignoreLastRenderedPageBreak:true})
    }).catch(()=>{if(!cancelled)setError(true)})
    return()=>{cancelled=true}
  },[blob])
  if(error)return <p className={styles.notice} role="status">Pratinjau belum dapat ditampilkan. Unduh Word untuk memeriksa hasilnya.</p>
  return <div ref={container} className={styles.preview} aria-label="Pratinjau dokumen Word"/>
}
