'use client'
import {Fragment,createContext,useContext,useRef,useState,useSyncExternalStore,type ReactNode} from 'react'
import Link from 'next/link'
import {usePathname,useRouter} from 'next/navigation'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {BookOpen,Briefcase,ChatCircleText,ClipboardText,Files,FolderOpen,GitBranch,Heartbeat,List,Notebook,Plugs,SidebarSimple,SignIn,SignOut,Users,X,type Icon} from '@phosphor-icons/react'
import {toolsRequest,useTools} from '@/lib/tools/client'
import {SuiteSurface,ThemePicker} from '@/app/tools/components/suite-theme'
import {OFFICE_ITEMS,isCurrent,officeNav} from '../nav'
import {EmptyState,Skeleton,ui} from './index'
import s from './shell.module.css'

const icons:Record<string,Icon>={BookOpen,Briefcase,ChatCircleText,ClipboardText,Files,FolderOpen,GitBranch,Heartbeat,Notebook,Plugs,Users}
type Office=ReturnType<typeof useTools>&{queryClient:QueryClient}
const OfficeContext=createContext<Office|null>(null)

export function useOffice():Office{
  const value=useContext(OfficeContext)
  if(!value)throw new Error('useOffice must be used inside OfficeShell')
  return value
}

const COLLAPSED='office:nav-collapsed'
function subscribeCollapsed(listener:()=>void){window.addEventListener('storage',listener);window.addEventListener(COLLAPSED,listener);return()=>{window.removeEventListener('storage',listener);window.removeEventListener(COLLAPSED,listener)}}

function loginHref(pathname:string){return `/tools/login?next=${encodeURIComponent(pathname)}`}

export function RequireAccount({feature,children}:{feature:string;children:ReactNode}){
  const {context,loading}=useOffice()
  const pathname=usePathname()
  if(loading&&!context)return <Skeleton rows={6}/>
  if(!context)return <EmptyState title={`Masuk untuk membuka ${feature}.`} action={<Link className={ui.button} href={loginHref(pathname)}>Masuk</Link>}/>
  return <>{children}</>
}

// Loading keeps the current scope; the first resolved scope is adopted as is; any later change starts a new generation.
export function nextScope<T extends {scope:string|null;gen:number}>(prev:T,tools:{context:{userId:string}|null;workspaceId:string;loading:boolean}):T|{scope:string;gen:number}{
  if(tools.loading&&!tools.context)return prev
  const scope=officeScope(tools)
  if(scope===prev.scope)return prev
  return {scope,gen:prev.scope===null?prev.gen:prev.gen+1}
}
export const officeScope=(tools:{context:{userId:string}|null;workspaceId:string})=>`${tools.context?.userId??'guest'}:${tools.workspaceId||''}`
const newClient=()=>new QueryClient({defaultOptions:{queries:{staleTime:30_000,refetchOnWindowFocus:true}}})

export function OfficeShell({children}:{children:ReactNode}){
  const tools=useTools()
  // Query keys carry the workspace but not the user, so each account+workspace scope gets a fresh cache and remounted pages.
  const [client,setClient]=useState(()=>({scope:null as string|null,gen:0,queryClient:newClient()}))
  const next=nextScope(client,tools)
  if(next!==client)setClient({...next,queryClient:next.gen===client.gen?client.queryClient:newClient()})
  const queryClient=client.queryClient
  const pathname=usePathname(),router=useRouter()
  const collapsed=useSyncExternalStore(subscribeCollapsed,()=>window.localStorage.getItem(COLLAPSED)==='1',()=>false)
  const [menuOpen,setMenuOpen]=useState(false),[leaving,setLeaving]=useState(false)
  const menuButton=useRef<HTMLButtonElement>(null)
  const account=Boolean(tools.context)
  const groups=officeNav({account,suiteAdmin:Boolean(tools.context?.isSuiteAdmin)})
  function toggleCollapsed(){window.localStorage.setItem(COLLAPSED,collapsed?'0':'1');window.dispatchEvent(new Event(COLLAPSED))}
  async function logout(){
    setLeaving(true)
    try{await toolsRequest('/api/tools/auth/logout',{method:'POST'});queryClient.clear();router.replace(loginHref(pathname));router.refresh()}
    finally{setLeaving(false)}
  }
  return <SuiteSurface className={s.root}>
    <OfficeContext.Provider value={{...tools,queryClient}}>
      <QueryClientProvider client={queryClient}>
        <a className={s.skip} href="#office-content">Lewati ke konten</a>
        <div className={s.layout} data-collapsed={collapsed||undefined} onKeyDown={event=>{if(event.key==='Escape'&&menuOpen){setMenuOpen(false);menuButton.current?.focus()}}}>
          <div className={s.mobileBar}>
            <button ref={menuButton} type="button" className={ui.ghost} aria-controls="office-navigation" aria-expanded={menuOpen} aria-label="Menu" onClick={()=>setMenuOpen(value=>!value)}>{menuOpen?<X size={18} aria-hidden="true"/>:<List size={18} aria-hidden="true"/>}</button>
            <span>Office Tools</span>
          </div>
          <aside id="office-navigation" className={s.sidebar} data-open={menuOpen||undefined} aria-label="Navigasi Office Tools">
            <div className={s.brand}>
              <span>Office Tools</span>
              <button type="button" className={`${ui.ghost} ${s.collapse}`} aria-label="Ciutkan menu" aria-expanded={!collapsed} onClick={toggleCollapsed}><SidebarSimple size={16} aria-hidden="true"/></button>
            </div>
            <nav className={s.nav} aria-label="Menu aplikasi">
              {groups.map(group=><section key={group.title}>
                <h2>{group.title}</h2>
                <ul>{group.items.map(item=>{const ItemIcon=icons[item.icon];return <li key={item.href}><Link href={item.href} prefetch title={item.label} onClick={()=>setMenuOpen(false)} aria-current={isCurrent(pathname,item.href)?'page':undefined}><ItemIcon size={16} aria-hidden="true"/><span>{item.label}</span></Link></li>})}</ul>
              </section>)}
            </nav>
            <div className={s.foot}>
              {tools.context&&tools.context.workspaces.length>1&&<select aria-label="Ruang kerja aktif" className={ui.input} value={tools.workspaceId} onChange={event=>{queryClient.clear();tools.setWorkspaceId(event.target.value)}}>{tools.context.workspaces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>}
              <div className={s.account}>
                <ThemePicker/>
                {tools.context
                  ?<><span className={s.name} title={tools.context.email}>{tools.context.name}</span><button type="button" className={ui.ghost} disabled={leaving} onClick={logout} aria-label="Keluar"><SignOut size={16} aria-hidden="true"/><span className={s.label}>Keluar</span></button></>
                  :<Link className={ui.secondary} href={loginHref(pathname)}><SignIn size={16} aria-hidden="true"/><span className={s.label}>Masuk</span></Link>}
              </div>
            </div>
          </aside>
          <main id="office-content" className={s.main} data-bottom-nav={account||undefined} tabIndex={-1}><Fragment key={client.gen}>{children}</Fragment></main>
          {account&&<nav className={s.bottomNav} aria-label="Navigasi cepat Office"><ul>{OFFICE_ITEMS.map(item=>{const ItemIcon=icons[item.icon];return <li key={item.href}><Link href={item.href} aria-current={isCurrent(pathname,item.href)?'page':undefined}><ItemIcon size={20} aria-hidden="true"/><span>{item.label}</span></Link></li>})}</ul></nav>}
        </div>
      </QueryClientProvider>
    </OfficeContext.Provider>
  </SuiteSurface>
}
