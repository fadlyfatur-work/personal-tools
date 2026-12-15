import {redirect} from 'next/navigation'
// Tautan lama ke satu surat dialihkan ke halaman generator.
export default async function LegacyDocumentPage({params}:{params:Promise<{code:string}>}){
  const {code}=await params
  redirect(`/documents?surat=${encodeURIComponent(code)}`)
}
