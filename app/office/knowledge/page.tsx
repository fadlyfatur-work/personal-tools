import { OfficeWorkspace } from '../workspace'
import { KnowledgeLibrary } from './library'

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (await searchParams).view === 'list' ? <OfficeWorkspace mode="knowledge" /> : <KnowledgeLibrary />
}
