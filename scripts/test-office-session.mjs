import assert from 'node:assert/strict'
import fs from 'node:fs'
import {suiteIcons as icons} from './helpers/suite-icons.mjs'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

// Switching account or workspace drops every page and cached query of the previous scope;
// loading states and the first sign-in keep the same cache, so nothing mounts twice.
const shell=loadSuiteModule('app/office/ui/shell.tsx',{'@phosphor-icons/react':icons,'next/navigation':{usePathname:()=>'/office/tasks',useRouter:()=>({})}})
const step=(prev,context,workspaceId,loading)=>JSON.parse(JSON.stringify(shell.nextScope(prev,{context,workspaceId,loading})))
const a={userId:'account-a'},b={userId:'account-b'}
let s={scope:null,gen:0}
s=step(s,null,'',true);assert.deepEqual(s,{scope:null,gen:0},'first load waits')
s=step(s,a,'shared',false);assert.deepEqual(s,{scope:'account-a:shared',gen:0},'first sign-in adopts the scope without a remount')
s=step(s,null,'shared',true);assert.equal(s.gen,0,'reloading keeps the page')
s=step(s,b,'shared',false);assert.equal(s.gen,1,'another user in the same workspace remounts')
s=step(s,b,'other',false);assert.equal(s.gen,2,'workspace change remounts')
s=step(s,null,'other',false);assert.deepEqual(s,{scope:'guest:other',gen:3},'signed out remounts as guest')
const src=fs.readFileSync('app/office/ui/shell.tsx','utf8')
assert.ok(/<Fragment key=\{client\.gen\}>\{children\}<\/Fragment>/.test(src),'content keyed by scope generation')
// a failed background re-check keeps the signed-in context unless the session is really gone
const client=fs.readFileSync('lib/tools/client.ts','utf8')
assert.ok(/status === 401 \|\| err\.status === 403\) setContext\(null\)/.test(client),'only 401/403 clear the context')
