import{toolsRoute}from '@/lib/tools/server'
import{handleFilesRequest}from '@/lib/files/api'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const handle=(request:Request)=>toolsRoute(request,()=>handleFilesRequest(request))
export const GET=handle
export const POST=handle
export const PATCH=handle
export const DELETE=handle
