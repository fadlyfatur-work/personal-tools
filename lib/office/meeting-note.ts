export const MEETING_HEADINGS=['PEMBAHASAN','TANYA JAWAB','TINDAK LANJUT','KEPUTUSAN'] as const
// Description is rich text (Quill HTML); headings are <h2> so the editor shows them as section titles.
export const MEETING_TEMPLATE=MEETING_HEADINGS.map(head=>`<h2>${head}</h2><p><br></p>`).join('')

const escapeHtml=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const isHtml=(value:string)=>/^\s*<(h[1-6]|p|ol|ul|div|blockquote)[\s>]/i.test(value)

// Notes saved before the rich editor are plain text: section lines become headings, other lines paragraphs.
export function toEditorHtml(value:string){
  if(!value||isHtml(value))return value
  return value.split('\n').map(line=>(MEETING_HEADINGS as readonly string[]).includes(line.trim())?`<h2>${line.trim()}</h2>`:line.trim()?`<p>${escapeHtml(line)}</p>`:'<p><br></p>').join('')
}

export function htmlToPlain(value:string){
  if(!isHtml(value))return value
  return value.replace(/<li[^>]*>/gi,'- ').replace(/<br\s*\/?>(?=<\/(p|h[1-6]|li)>)/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/(p|h[1-6]|li|div|blockquote)>/gi,'\n').replace(/<[^>]+>/g,'')
    .replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\n+$/,'')
}

export type MeetingDraft={title:string;date:string;description:string}

export function meetingDraft(today:string):MeetingDraft{return {title:'',date:today,description:MEETING_TEMPLATE}}

export function meetingDate(iso:string){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso))
}

// Notes store only a date; 09:00 WIB keeps the day stable in every timezone.
export function toMeetingRecord(draft:MeetingDraft,previous:Record<string,unknown>={}){
  // New notes are shared with the workspace; an existing note keeps its visibility.
  return {visibility:'workspace',...previous,title:draft.title.trim(),held_at:`${draft.date}T09:00:00+07:00`,discussion:draft.description}
}

export function meetingDirty(initial:MeetingDraft,draft:MeetingDraft){
  return initial.title!==draft.title||initial.date!==draft.date||initial.description!==draft.description
}

export const MEETING_TIDY_PROMPT=[
  'Anda penyunting notulen rapat instansi pemerintah di Indonesia.',
  'Rapikan teks notulen yang diberikan:',
  '- perbaiki salah ketik dan ejaan sesuai PUEBI/EYD;',
  '- parafrasekan kalimat menjadi kalimat formal yang lazim dalam laporan dinas;',
  '- pakai pilihan kata baku, ringkas, dan jelas;',
  '- pertahankan semua kepala bagian (PEMBAHASAN, TANYA JAWAB, TINDAK LANJUT, KEPUTUSAN) persis seperti tertulis, beserta urutannya;',
  '- jangan menambah fakta, nama, angka, atau tanggal yang tidak ada di teks asli, dan jangan membuang informasi;',
  '- bagian yang kosong tetap kosong.',
  'Balas hanya dengan teks notulen yang sudah dirapikan, tanpa pengantar dan tanpa markdown.',
].join('\n')

export function composePrompt(instruction:string,text:string){return `${instruction}\n\n--- TEKS ASLI ---\n${text}`}

// Fixed after the admin-editable instruction, so an edited prompt cannot break the editor's markup.
const HTML_RULE='Format: teks notulen berupa HTML dari editor. Pertahankan tag HTML dan strukturnya (h2, p, strong, em, u, ol, ul, li); ubah hanya isi kalimatnya. Balas hanya dengan HTML.'
export function tidyPrompt(text:string,instruction=MEETING_TIDY_PROMPT){return composePrompt(isHtml(text)?`${instruction}\n${HTML_RULE}`:instruction,text)}

export function parseTidy(raw:string,input:string){
  const text=raw.trim().replace(/^```[a-z]*\s*\n?/i,'').replace(/\n?```$/,'').trim()
  if(!text)throw new Error('AI tidak mengembalikan teks. Coba lagi.')
  for(const head of MEETING_HEADINGS){
    const inInput=new RegExp(`^${head}\\s*$`,'m').test(htmlToPlain(input))
    if(inInput&&!new RegExp(`^${head}\\s*$`,'m').test(htmlToPlain(text)))throw new Error(`Hasil AI menghilangkan bagian ${head}. Teks tidak diubah.`)
  }
  return text
}
