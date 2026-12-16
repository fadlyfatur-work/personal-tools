'use client'
import {useState} from 'react'
import {toolsRequest} from '@/lib/tools/client'
import {Modal,PasswordInput,Wizard,ui} from '@/app/office/ui'
import {AddItemForm} from './add-item'
import {json,message,pinInput,roomWizardCanNext,type Room} from './files'

const STEPS=['Nama ruang','PIN','Isi pertama']

export function RoomWizard({onClose,onCreated}:{onClose():void;onCreated(room:Room):void}){
  const[step,setStep]=useState<0|1|2>(0),[draft,setDraft]=useState({name:'',description:'',pin:''}),[room,setRoom]=useState<Room|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
  // Closing after the room exists still opens it, so nothing created is lost.
  const close=()=>{if(room)onCreated(room);else onClose()}
  async function next(){
    if(step===0){setStep(1);return}
    if(step===1){
      setBusy(true);setError('')
      try{const created=await toolsRequest<Room>('/api/files/admin/rooms',json({name:draft.name,description:draft.description,pin:draft.pin}));setRoom({...created,unlocked:true});setStep(2)}
      catch(err){setError(message(err))}finally{setBusy(false)}
      return
    }
    close()
  }
  return <Modal title="Ruang baru" open onClose={close} busy={busy}>
    <Wizard steps={STEPS} step={step} canNext={roomWizardCanNext(step,draft)} busy={busy} canBack={step===1} onBack={()=>setStep(0)} onNext={next} nextLabel="Selesai tanpa isi">
      {step===0&&<>
        <label className={ui.label}>Nama ruang<input className={ui.input} required maxLength={100} autoFocus value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
        <label className={ui.label}>Keterangan (opsional)<input className={ui.input} maxLength={500} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
      </>}
      {step===1&&<>
        <label className={ui.label}>PIN ruang (5–12 digit angka)<PasswordInput what="PIN" {...pinInput} autoComplete="new-password" autoFocus value={draft.pin} onChange={event=>setDraft({...draft,pin:event.target.value.replace(/\D/g,'')})}/></label>
        <p className={ui.muted}>Bagikan PIN ini hanya kepada orang yang boleh mengunduh isi ruang.</p>
      </>}
      {step===2&&room&&<>
        <p className={ui.success} role="status">Ruang &quot;{room.name}&quot; dibuat. Tambahkan isi pertama, atau selesai dulu.</p>
        <AddItemForm roomId={room.id} onBusy={setBusy} onAdded={()=>onCreated(room)}/>
      </>}
      {error&&<p className={ui.error} role="alert">{error}</p>}
    </Wizard>
  </Modal>
}
