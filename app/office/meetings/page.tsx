import { RequireAccount } from '../ui/shell'
import { MeetingNotes } from './notes'

export default function Page() {
  return <RequireAccount feature="Rapat"><MeetingNotes /></RequireAccount>
}
