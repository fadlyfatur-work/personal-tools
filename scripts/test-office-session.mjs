import assert from 'node:assert/strict'
import fs from 'node:fs'
import {suiteIcons as icons} from './helpers/suite-icons.mjs'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

// Switching account or workspace must drop every page and cached query of the previous scope.
const shell=loadSuiteModule('app/office/ui/shell.tsx',{'@phosphor-icons/react':icons,'next/navigation':{usePathname:()=>'/office/tasks',useRouter:()=>({})}})
const a=shell.officeScope({context:{userId:'account-a'},workspaceId:'shared-office'})
const b=shell.officeScope({context:{userId:'account-b'},workspaceId:'shared-office'})
const c=shell.officeScope({context:{userId:'account-b'},workspaceId:'another-workspace'})
assert.notEqual(a,b,'switching users in the same workspace changes scope')
assert.notEqual(b,c,'switching workspace changes scope')
assert.equal(shell.officeScope({context:null,workspaceId:''}),'guest:')
const src=fs.readFileSync('app/office/ui/shell.tsx','utf8')
assert.ok(/<Fragment key=\{scope\}>\{children\}<\/Fragment>/.test(src),'content remounts per scope')
assert.ok(/client\.scope!==scope/.test(src),'query cache is rebuilt per scope')
