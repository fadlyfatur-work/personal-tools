import {cookies} from 'next/headers'
import {randomUUID} from 'node:crypto'
import {SignJWT,jwtVerify} from 'jose'
import {z} from 'zod'
import {supabaseAdmin} from '@/lib/supabaseAdmin'
import {getToolsContext,ToolsError,toolsJson} from '@/lib/tools/server'
import {sharedRateLimit,trustedSource} from '@/lib/tools/limits'
import {hashPin,normalizePin,verifyPin} from '@/lib/documents/pin'
import {documentSecret,readJson} from '@/lib/documents/server'
import {downloadName,renameSchema} from './names'

export const FILES_BUCKET='files-private'
export const MAX_FILE_BYTES=50*1024*1024
const GRANT_SECONDS=8*60*60
const ROOM_COLUMNS='id,name,description,active,revision,access_version,pin_hash'
// Hash used to keep PIN checks constant-time when the room has no PIN.
const DUMMY_HASH='$2b$12$7chF6UNhz5uJvJXud3tGV.OgSVS8aaij11kWZol9GnmUSx0QwiXfK'
const cookieName=(roomId:string)=>`file_room_${roomId}`
const cookieOptions=(maxAge:number)=>({httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/',maxAge})
const roomSchema=z.object({name:z.string().trim().min(1).max(100),description:z.string().trim().max(500).default(''),pin:z.string().optional(),active:z.boolean().optional(),revoke:z.boolean().optional(),revision:z.number().int().positive().optional()})
const itemSchema=z.object({name:z.string().trim().min(1).max(200),size:z.number().int().min(0).max(MAX_FILE_BYTES).default(0),mime:z.string().max(120).default(''),file_name:z.string().max(255).optional(),url:z.string().trim().max(2000).url().refine(value=>/^https?:\/\//i.test(value)).optional()})
let activePinChecks=0

type Room={id:string;name:string;description:string;active:boolean;revision:number;access_version:number;pin_hash:string|null}
const publicRoom=(room:Room)=>({id:room.id,name:room.name,description:room.description,active:room.active,revision:room.revision,pin_configured:Boolean(room.pin_hash)})
function dbError(error:{message?:string;code?:string}|null){
  if(!error)return
  if(error.code==='23505')throw new ToolsError(409,'Nama ruang sudah digunakan.','ALREADY_EXISTS')
  throw new ToolsError(503,'Penyimpanan berkas belum tersedia. Periksa penyiapan database atau coba kembali.','SERVICE_UNAVAILABLE')
}
function validId(value:string|undefined){if(!value||!/^[0-9a-f-]{36}$/i.test(value))throw new ToolsError(404,'Ruang tidak ditemukan.','NOT_FOUND');return value}
async function getRoom(id:string){
  const{data,error}=await supabaseAdmin.from('file_rooms').select(ROOM_COLUMNS).eq('id',validId(id)).maybeSingle();dbError(error)
  if(!data)throw new ToolsError(404,'Ruang tidak ditemukan.','NOT_FOUND')
  return data as Room
}
async function isAdmin(request:Request){
  try{return (await getToolsContext(request,{templateAdmin:true})).isTemplateAdmin===true}catch(error){if(error instanceof ToolsError&&[401,403].includes(error.status))return false;throw error}
}
async function hasGrant(room:Room){
  const token=(await cookies()).get(cookieName(room.id))?.value
  if(!token)return false
  try{
    const{payload}=await jwtVerify(token,new TextEncoder().encode(documentSecret('DOCUMENTS_SESSION_SECRET')),{algorithms:['HS256'],issuer:'personal-tools-files',audience:room.id})
    return payload.version===room.access_version&&room.active&&Boolean(room.pin_hash)
  }catch{return false}
}
// Admins skip the PIN so they can check what users see.
async function requireAccess(request:Request,roomId:string){
  const room=await getRoom(roomId)
  if(await isAdmin(request))return room
  if(!await hasGrant(room))throw new ToolsError(401,'Masukkan PIN ruang untuk membuka berkas.','ROOM_ACCESS_REQUIRED')
  return room
}
const itemColumns='id,name,size_bytes,mime,url,created_at'
async function listItems(roomId:string){
  const{data,error}=await supabaseAdmin.from('file_room_items').select(itemColumns).eq('room_id',roomId).eq('status','ready').order('created_at',{ascending:false}).limit(500);dbError(error)
  return data||[]
}
function parse<T>(schema:z.ZodType<T>,value:unknown):T{const result=schema.safeParse(value);if(!result.success)throw new ToolsError(400,'Isian tidak lengkap atau tidak valid.','VALIDATION_FAILED');return result.data}
function pinOf(value:string){try{return normalizePin(value)}catch{throw new ToolsError(400,'PIN harus berisi 5–12 digit angka.','PIN_FORMAT')}}

export async function handleFilesRequest(request:Request){
  const url=new URL(request.url),method=request.method
  let parts:string[]
  try{parts=url.pathname.replace(/^\/api\/files\/?/,'').split('/').filter(Boolean).map(decodeURIComponent)}catch{throw new ToolsError(400,'Alamat tidak valid.')}
  if(parts[0]==='rooms'){
    if(!parts[1]&&method==='GET'){
      // Admins see every room (inactive or without PIN too) and open them without a PIN.
      const admin=await isAdmin(request)
      let query=supabaseAdmin.from('file_rooms').select(ROOM_COLUMNS).order('name').limit(500)
      if(!admin)query=query.eq('active',true).not('pin_hash','is',null)
      const{data,error}=await query;dbError(error)
      const rooms=await Promise.all(((data||[]) as Room[]).map(async room=>({...publicRoom(room),unlocked:admin||await hasGrant(room)})))
      return toolsJson({admin,rooms})
    }
    const room=await getRoom(parts[1])
    if(parts[2]==='access'){
      const jar=await cookies()
      if(method==='DELETE'){jar.set(cookieName(room.id),'',cookieOptions(0));return toolsJson({success:true})}
      if(method!=='POST')throw new ToolsError(405,'Metode tidak didukung.')
      const pin=pinOf((await readJson(request,2048))?.pin)
      let browser=jar.get('files_attempt')?.value
      if(!browser||!/^[0-9a-f-]{36}$/i.test(browser)){browser=randomUUID();jar.set('files_attempt',browser,cookieOptions(86400))}
      const limits=await Promise.all([sharedRateLimit(`files:attempt:${browser}:${room.id}`,10,900),sharedRateLimit(`files:network:${trustedSource(request)}`,100,900),sharedRateLimit(`files:room:${room.id}`,30,900)])
      const blocked=limits.filter(item=>!item.allowed)
      if(blocked.length)return Response.json({error:'Terlalu banyak percobaan. Tunggu sebelum mencoba lagi.',code:'RATE_LIMITED'},{status:429,headers:{'Retry-After':String(Math.max(...blocked.map(item=>item.retry_after)))}})
      if(activePinChecks>=4)throw new ToolsError(429,'Pemeriksaan PIN sedang penuh. Tunggu sebentar lalu coba lagi.','RATE_LIMITED',5)
      activePinChecks++
      let valid:boolean
      try{valid=await verifyPin(pin,room.active&&room.pin_hash?room.pin_hash:DUMMY_HASH)}finally{activePinChecks--}
      if(!valid||!room.active||!room.pin_hash)throw new ToolsError(401,'PIN tidak sesuai untuk ruang ini.','PIN_INVALID')
      const token=await new SignJWT({version:room.access_version}).setProtectedHeader({alg:'HS256'}).setIssuer('personal-tools-files').setAudience(room.id).setIssuedAt().setExpirationTime(`${GRANT_SECONDS}s`).sign(new TextEncoder().encode(documentSecret('DOCUMENTS_SESSION_SECRET')))
      jar.set(cookieName(room.id),token,cookieOptions(GRANT_SECONDS))
      return toolsJson({id:room.id,name:room.name})
    }
    if(parts[2]==='items'&&method==='GET'){
      await requireAccess(request,room.id)
      if(!parts[3])return toolsJson({room:{id:room.id,name:room.name,description:room.description},items:await listItems(room.id)})
      if(parts[4]==='download'){
        const limit=await sharedRateLimit(`files:download:${trustedSource(request)}`,60,60);if(!limit.allowed)throw new ToolsError(429,'Batas unduh tercapai. Tunggu sebentar lalu coba lagi.','RATE_LIMITED')
        const{data:item,error}=await supabaseAdmin.from('file_room_items').select('name,storage_key,url').eq('id',validId(parts[3])).eq('room_id',room.id).eq('status','ready').maybeSingle();dbError(error)
        if(!item)throw new ToolsError(404,'Berkas tidak ditemukan.','NOT_FOUND')
        if(item.url)return toolsJson({url:item.url,external:true})
        const{data,error:signError}=await supabaseAdmin.storage.from(FILES_BUCKET).createSignedUrl(item.storage_key!,60,{download:downloadName(item.name,item.storage_key!)})
        if(signError||!data)throw new ToolsError(503,'Berkas belum dapat diunduh. Coba lagi.','FILE_UNAVAILABLE')
        return toolsJson({url:data.signedUrl})
      }
    }
    throw new ToolsError(404,'Halaman tidak ditemukan.')
  }
  if(parts[0]!=='admin'||parts[1]!=='rooms')throw new ToolsError(404,'Halaman tidak ditemukan.')
  const context=await getToolsContext(request,{templateAdmin:true})
  const id=parts[2]
  if(!id){
    if(method==='GET'){
      const[rooms,counts]=await Promise.all([supabaseAdmin.from('file_rooms').select(ROOM_COLUMNS).order('name').limit(500),supabaseAdmin.from('file_room_items').select('room_id').eq('status','ready').limit(10000)])
      dbError(rooms.error);dbError(counts.error)
      const total=new Map<string,number>();for(const row of counts.data||[])total.set(row.room_id,(total.get(row.room_id)||0)+1)
      return toolsJson(((rooms.data||[]) as Room[]).map(room=>({...publicRoom(room),file_count:total.get(room.id)||0})))
    }
    if(method==='POST'){
      const body=parse(roomSchema,await readJson(request,4096))
      if(!body.pin)throw new ToolsError(400,'Tetapkan PIN untuk ruang ini.','PIN_REQUIRED')
      const{data,error}=await supabaseAdmin.from('file_rooms').insert({name:body.name,description:body.description,pin_hash:await hashPin(pinOf(body.pin)),created_by:context.userId}).select(ROOM_COLUMNS).single();dbError(error)
      return toolsJson(publicRoom(data as Room),201)
    }
  }
  const room=await getRoom(id)
  if(!parts[3]){
    if(method==='PATCH'){
      const body=parse(roomSchema.partial(),await readJson(request,4096))
      if(body.revision!==room.revision)throw new ToolsError(409,'Data sudah berubah. Muat versi terbaru sebelum menyimpan.','REVISION_CONFLICT')
      const patch:Record<string,unknown>={revision:room.revision+1,updated_at:new Date().toISOString()}
      if(body.name!==undefined)patch.name=body.name
      if(body.description!==undefined)patch.description=body.description
      if(body.active!==undefined)patch.active=body.active
      // PIN change, revoke, or deactivation ends every open access.
      if(body.pin){patch.pin_hash=await hashPin(pinOf(body.pin))}
      if(body.revoke)patch.pin_hash=null
      if(body.pin||body.revoke||body.active===false)patch.access_version=room.access_version+1
      const{data,error}=await supabaseAdmin.from('file_rooms').update(patch).eq('id',room.id).eq('revision',room.revision).select(ROOM_COLUMNS).maybeSingle();dbError(error)
      if(!data)throw new ToolsError(409,'Data sudah berubah. Muat versi terbaru sebelum menyimpan.','REVISION_CONFLICT')
      return toolsJson(publicRoom(data as Room))
    }
    if(method==='DELETE'){
      const{data:items,error}=await supabaseAdmin.from('file_room_items').select('storage_key').eq('room_id',room.id);dbError(error)
      const keys=(items||[]).map(item=>item.storage_key).filter((key):key is string=>Boolean(key))
      if(keys.length)await supabaseAdmin.storage.from(FILES_BUCKET).remove(keys)
      const{error:deleteError}=await supabaseAdmin.from('file_rooms').delete().eq('id',room.id);dbError(deleteError)
      return toolsJson({success:true})
    }
  }
  if(parts[3]==='items'){
    if(method==='GET'&&!parts[4])return toolsJson(await listItems(room.id))
    if(method==='POST'&&!parts[4]){
      const limit=await sharedRateLimit(`files:upload:${context.userId}`,60,60);if(!limit.allowed)throw new ToolsError(429,'Terlalu banyak unggahan. Tunggu sebentar.','RATE_LIMITED')
      const body=parse(itemSchema,await readJson(request,4096))
      if(body.url){
        const{data,error}=await supabaseAdmin.from('file_room_items').insert({room_id:room.id,name:body.name,url:body.url,status:'ready',uploaded_by:context.userId}).select(itemColumns).single();dbError(error)
        return toolsJson(data,201)
      }
      // Keep the original extension so downloads named after the document title still open correctly.
      const ext=/\.[a-z0-9]{1,10}$/i.exec(body.file_name||'')?.[0].toLowerCase()||''
      const itemId=randomUUID(),key=`${room.id}/${itemId}${ext}`
      const{data:signed,error:signError}=await supabaseAdmin.storage.from(FILES_BUCKET).createSignedUploadUrl(key)
      if(signError||!signed)throw new ToolsError(503,'Unggahan belum dapat disiapkan. Pastikan bucket files-private sudah dibuat.','UPLOAD_FAILED')
      const{error}=await supabaseAdmin.from('file_room_items').insert({id:itemId,room_id:room.id,name:body.name,storage_key:key,size_bytes:body.size,mime:body.mime,status:'pending',uploaded_by:context.userId});dbError(error)
      return toolsJson({id:itemId,path:key,token:signed.token,signedUrl:signed.signedUrl},201)
    }
    if(method==='POST'&&parts[5]==='complete'){
      const{data:item,error}=await supabaseAdmin.from('file_room_items').select('storage_key').eq('id',validId(parts[4])).eq('room_id',room.id).maybeSingle();dbError(error)
      if(!item)throw new ToolsError(404,'Berkas tidak ditemukan.','NOT_FOUND')
      const{data:found}=await supabaseAdmin.storage.from(FILES_BUCKET).list(room.id,{search:(item.storage_key||'').split('/')[1],limit:1})
      if(!item.storage_key||!found?.length)throw new ToolsError(409,'File belum terunggah. Coba unggah ulang.','UPLOAD_MISSING')
      const{error:updateError}=await supabaseAdmin.from('file_room_items').update({status:'ready'}).eq('id',parts[4]);dbError(updateError)
      return toolsJson({success:true})
    }
    if(method==='PATCH'&&parts[4]&&!parts[5]){
      const{name}=parse(renameSchema,await readJson(request))
      const{data:item,error}=await supabaseAdmin.from('file_room_items').update({name}).eq('id',validId(parts[4])).eq('room_id',room.id).select('id,name').maybeSingle();dbError(error)
      if(!item)throw new ToolsError(404,'Berkas tidak ditemukan.','NOT_FOUND')
      return toolsJson(item)
    }
    if(method==='DELETE'&&parts[4]){
      const{data:item,error}=await supabaseAdmin.from('file_room_items').select('storage_key').eq('id',validId(parts[4])).eq('room_id',room.id).maybeSingle();dbError(error)
      if(!item)throw new ToolsError(404,'Berkas tidak ditemukan.','NOT_FOUND')
      if(item.storage_key)await supabaseAdmin.storage.from(FILES_BUCKET).remove([item.storage_key])
      const{error:deleteError}=await supabaseAdmin.from('file_room_items').delete().eq('id',parts[4]);dbError(deleteError)
      return toolsJson({success:true})
    }
  }
  throw new ToolsError(404,'Halaman tidak ditemukan.')
}
