import { OfficeWorkspace } from '../workspace'
import { MeetingNotes } from './notes'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (await searchParams).view === 'list' ? <OfficeWorkspace mode="meetings" /> : <MeetingNotes />
}
