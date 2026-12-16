import {RequireAccount} from '../../ui/shell'
import {AiSettings} from './ai-settings'

export default function Page(){
  return <RequireAccount feature="Pengaturan AI"><AiSettings/></RequireAccount>
}
