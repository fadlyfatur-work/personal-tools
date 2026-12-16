// Menyiapkan Generator surat: satu PIN + dua surat (Surat Tugas, Perjadin 2026), langsung terbit.
// Pakai: $env:GENERATOR_PIN='<5-12 digit>'; node scripts/seed-generator-surat.mjs [--email <akun-admin>] [--apply]
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

if(fs.existsSync('.env.local'))process.loadEnvFile('.env.local')
const args=process.argv.slice(2),apply=args.includes('--apply')
const emailIndex=args.indexOf('--email'),email=emailIndex>=0?args[emailIndex+1]?.trim().toLowerCase():undefined
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const check=({data,error})=>{if(error)throw new Error(`Operasi database gagal: ${error.message}`);return data}
let admins=db.from('tools_profiles').select('user_id,is_template_admin').eq('is_template_admin',true)
if(email)admins=admins.eq('email',email)
const found=check(await admins.limit(2))
if(found.length!==1)throw new Error(found.length?'Ada beberapa admin template. Tambahkan --email.':'Admin template tidak ditemukan.')
const profile=found[0]
const {hashPin,pinDigest,normalizePin}=loadSuiteModule('lib/documents/pin.ts')
const {inspectDocx,validateTemplateFields,validatePlaceholderCoverage}=loadSuiteModule('lib/documents/policy.ts')
const builtins=loadSuiteModule('lib/documentTemplates.ts').documentTemplates
const legacy=check(await db.from('templates').select('code,name,file_path,fields').eq('code','perjadin_2026').maybeSingle())
if(!legacy)throw new Error('Konfigurasi Perjadin lama tidak ditemukan.')

let tag=check(await db.from('documents_access_tags').select('id,revision').eq('normalized_name','generator surat').maybeSingle())
if(!tag){
  const pin=normalizePin(process.env.GENERATOR_PIN||'')
  console.log('Kelompok "Generator surat": akan dibuat')
  if(apply){
    const secret=process.env.DOCUMENTS_PIN_LOOKUP_SECRET
    tag=check(await db.rpc('documents_save_tag',{p_actor:profile.user_id,p_id:null,p_revision:null,p_data:{name:'Generator surat',kind:'surat',organization:'',division:''},p_hash:await hashPin(pin),p_digest:pinDigest(pin,secret),p_revoke:false}))
  }
}else console.log('Kelompok "Generator surat": sudah ada, PIN tidak diubah')

for(const source of [builtins.surat_tugas,legacy]){
  if(check(await db.from('documents_templates').select('id').eq('code',source.code).maybeSingle())){console.log(`${source.code}: sudah ada, dilewati`);continue}
  const bytes=fs.readFileSync(path.join('storage','data',path.basename(source.file_path)))
  const fields=validateTemplateFields(source.fields)
  validatePlaceholderCoverage(inspectDocx(bytes).placeholders,fields)
  if(!apply){console.log(`${source.code}: siap diimpor (dry run)`);continue}
  const versionId=randomUUID(),fileKey=`${profile.user_id}/${versionId}.docx`
  check(await db.storage.from('documents-private').upload(fileKey,bytes,{contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',upsert:false}))
  const saved=check(await db.rpc('documents_save_template',{p_actor:profile.user_id,p_id:null,p_revision:null,p_data:{code:source.code,name:source.name,kind:'Surat',organization:'',division:'',description:'',access_tag_id:tag.id},p_version:{id:versionId,fields,file_key:fileKey,file_name:path.basename(source.file_path),checksum:createHash('sha256').update(bytes).digest('hex')}}))
  check(await db.rpc('documents_validate_version',{p_actor:profile.user_id,p_template:saved.id,p_version:versionId}))
  const fresh=check(await db.from('documents_templates').select('revision').eq('id',saved.id).single())
  check(await db.rpc('documents_publish_template',{p_actor:profile.user_id,p_template:saved.id,p_version:versionId,p_revision:fresh.revision,p_reviewed:true}))
  console.log(`${source.code}: terbit`)
}
console.log(apply?'Selesai.':'Dry run selesai. Tambahkan --apply untuk menjalankan.')
