import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const config=loadSuiteModule('next.config.ts',{'next':{}}).default
const redirects=await config.redirects()
const expected={
  '/files':'/office/files','/files/:path*':'/office/files',
  '/documents':'/office/letters','/document':'/office/letters','/documents/:code':'/office/letters?surat=:code',
  '/monitoring':'/office/monitoring','/deployments':'/office/deployments',
  '/tools/users':'/office/settings/users','/tools/workspaces':'/office/settings/workspaces',
}
for(const [source,destination] of Object.entries(expected)){
  const hit=redirects.find(item=>item.source===source)
  assert.ok(hit,`redirect for ${source}`)
  assert.equal(hit.destination,destination,source)
  assert.equal(hit.permanent,true,source)
}

const old=/(["'`])\/(documents|document|files|monitoring|deployments|tools\/users|tools\/workspaces)(?=[/?"'`#$]|\1)/
const offenders=[]
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,entry.name)
  if(entry.isDirectory()){if(!['api','node_modules'].includes(entry.name))walk(full);continue}
  if(!/\.(tsx?|mjs)$/.test(entry.name))continue
  fs.readFileSync(full,'utf8').split('\n').forEach((line,index)=>{if(old.test(line)&&!line.includes('/api/'))offenders.push(`${full}:${index+1}`)})
}}
walk('app');walk('lib')
assert.deepEqual(offenders,[],'old route literals remain')

for(const dir of ['app/files','app/documents','app/monitoring','app/deployments','app/tools/users','app/tools/workspaces'])assert.ok(!fs.existsSync(dir),`${dir} moved`)
assert.match(fs.readFileSync('app/office/letters/page.tsx','utf8'),/get\('surat'\)/)
