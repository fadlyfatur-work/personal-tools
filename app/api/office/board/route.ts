import { toolsJson, toolsRoute } from '@/lib/tools/server'
import { officeBoard, officeMove } from '@/lib/office/server'
export const dynamic = 'force-dynamic'
export function GET(request: Request) { return toolsRoute(request, async () => toolsJson(await officeBoard(request))) }
export function POST(request: Request) { return toolsRoute(request, async () => toolsJson(await officeMove(request))) }
