export const MEETING_HEADINGS=['PEMBAHASAN','TANYA JAWAB','TINDAK LANJUT','KEPUTUSAN'] as const
export const MEETING_TEMPLATE=MEETING_HEADINGS.map(head=>`${head}\n\n`).join('\n')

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

export function tidyPrompt(text:string,instruction=MEETING_TIDY_PROMPT){return composePrompt(instruction,text)}

export function parseTidy(raw:string,input:string){
  const text=raw.trim().replace(/^```[a-z]*\s*\n?/i,'').replace(/\n?```$/,'').trim()
  if(!text)throw new Error('AI tidak mengembalikan teks. Coba lagi.')
  for(const head of MEETING_HEADINGS){
    const inInput=new RegExp(`^${head}\\s*$`,'m').test(input)
    if(inInput&&!new RegExp(`^${head}\\s*$`,'m').test(text))throw new Error(`Hasil AI menghilangkan bagian ${head}. Teks tidak diubah.`)
  }
  return text
}
