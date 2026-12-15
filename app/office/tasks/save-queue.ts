export type SaveState='idle'|'saving'|'saved'|'error'|'conflict'
type Send=(patch:Record<string,unknown>,revision:number)=>Promise<{revision:number}>

// Collects field edits and sends them as one patch at a time, each with the revision the previous save returned.
export function createSaveQueue(send:Send,initialRevision:number){
  let revision=initialRevision
  let patch:Record<string,unknown>={}
  let chain:Promise<void>=Promise.resolve()
  const listeners=new Set<(state:SaveState)=>void>()
  const emit=(state:SaveState)=>listeners.forEach(listener=>listener(state))
  async function sendSnapshot(sending:Record<string,unknown>){
    if(!Object.keys(sending).length)return
    emit('saving')
    try{revision=(await send(sending,revision)).revision;emit(Object.keys(patch).length?'saving':'saved')}
    catch(error){
      patch={...sending,...patch}
      emit((error as {code?:string})?.code==='OFFICE_CONFLICT'?'conflict':'error')
      throw error
    }
  }
  return {
    set(field:string,value:unknown){patch={...patch,[field]:value}},
    flush(){const sending=patch;patch={};const run=chain.then(()=>sendSnapshot(sending));chain=run.catch(()=>{});return run},
    pending(){return Object.keys(patch).length>0},
    revision(){return revision},
    reset(nextRevision:number){revision=nextRevision;patch={}},
    onState(listener:(state:SaveState)=>void){listeners.add(listener);return()=>{listeners.delete(listener)}},
  }
}
