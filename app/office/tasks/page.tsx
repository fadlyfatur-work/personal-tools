import { OfficeWorkspace } from '../workspace'
import { TaskBoard } from './board'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (await searchParams).view === 'list' ? <OfficeWorkspace mode="tasks" /> : <TaskBoard />
}
