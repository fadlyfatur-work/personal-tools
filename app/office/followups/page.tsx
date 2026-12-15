import { OfficeWorkspace } from '../workspace'
import { FollowupRadar } from './radar'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (await searchParams).view === 'list' ? <OfficeWorkspace mode="followups" /> : <FollowupRadar />
}
