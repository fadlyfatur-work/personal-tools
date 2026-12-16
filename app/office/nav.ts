export type NavItem={href:string;label:string;icon:string}
export type NavGroup={title:string;items:NavItem[]}

export const GUEST_ROUTES=['/office/letters','/office/files']

const letters:NavItem={href:'/office/letters',label:'Generator surat',icon:'Files'}
const files:NavItem={href:'/office/files',label:'Ruang berkas',icon:'FolderOpen'}
export const OFFICE_ITEMS:NavItem[]=[
  {href:'/office/tasks',label:'Papan tugas',icon:'ClipboardText'},
  {href:'/office/followups',label:'Tindak lanjut',icon:'ChatCircleText'},
  {href:'/office/meetings',label:'Rapat',icon:'Notebook'},
  {href:'/office/knowledge',label:'Pengetahuan',icon:'BookOpen'},
]

export function officeNav(role:{account:boolean;suiteAdmin:boolean}):NavGroup[]{
  if(!role.account)return [{title:'Dokumen',items:[letters,files]}]
  const manage:NavItem[]=[{href:'/office/settings/workspaces',label:'Ruang kerja',icon:'Briefcase'}]
  if(role.suiteAdmin)manage.push({href:'/office/settings/users',label:'Pengguna',icon:'Users'},{href:'/office/settings/ai',label:'Pengaturan AI',icon:'Plugs'})
  return [
    {title:'Office',items:OFFICE_ITEMS},
    {title:'Dokumen & layanan',items:[letters,files,{href:'/office/monitoring',label:'Monitoring',icon:'Heartbeat'},{href:'/office/deployments',label:'Change Tracker',icon:'GitBranch'}]},
    {title:'Pengelolaan',items:manage},
  ]
}

export function isCurrent(pathname:string,href:string){return pathname===href||pathname.startsWith(`${href}/`)}
