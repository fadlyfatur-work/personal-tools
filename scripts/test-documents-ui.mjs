import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
const state=[];let cursor=0;const effects=[];const visibilityHandlers=[];let handler
const react={...React,useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v}]},useEffect(fn){if(!handler)effects.push(fn)},useCallback:fn=>fn,useRef(initial){const i=cursor++;if(!(i in state))state[i]={current:initial};return state[i]}}
const context={AbortController,exports:{},require(name){if(name==='react')return react;if(name==='react/jsx-runtime')return jsxRuntime;if(name==='next/link')return{default:'a'};if(name==='@/app/office/ui')return{Toolbar:()=>null,Skeleton:()=>null,PasswordInput:()=>null};if(name.endsWith('.module.css'))return{default:{}};if(name==='@/lib/tools/client')return{toolsRequest:(...args)=>handler(...args),ToolsRequestError:class extends Error{}};throw Error(name)},document:{addEventListener(_event,fn){visibilityHandlers.push(fn)},removeEventListener(){},visibilityState:'visible'}}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/office/letters/document-access.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,context)
const flatten=node=>!node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(flatten):[node,...flatten(node.props?.children)]
const render=()=>{cursor=0;return flatten(context.exports.DocumentAccess({children:access=>jsxRuntime.jsx('article',{children:access.tag?.name||'admin'})}))}
render();handler=async()=>({tag:null,admin:false});for(const fn of effects)fn();await new Promise(setImmediate)
let nodes=render();assert.ok(nodes.find(n=>n.props?.id==='documents-pin'));assert.ok(!nodes.find(n=>n.type==='article'))
nodes.find(n=>n.props?.id==='documents-pin').props.onChange({target:{value:'12345'}})
handler=async()=>{throw Error('PIN tidak valid')};render().find(n=>n.type==='form').props.onSubmit({preventDefault(){}});await new Promise(setImmediate);assert.ok(!render().find(n=>n.type==='article'))
handler=async()=>({tag:{id:'tag-a',name:'Koleksi A',kind:'instansi'},admin:false,userId:null});render().find(n=>n.type==='form').props.onSubmit({preventDefault(){}});await new Promise(setImmediate)
const originalScope=render()[0].key
render().find(n=>n.type==='article')
handler=async()=>({tag:{id:'tag-a',name:'Koleksi A',kind:'instansi'},admin:false,userId:'another-account'})
visibilityHandlers[0]();await new Promise(setImmediate)
assert.notEqual(render()[0].key,originalScope,'account change must remount the collection scope')
console.log('Documents PIN gate: failed PIN keeps the gate, success opens the collection, account change resets scope.')



// Exercise the existing letter form with protected metadata and generation errors.
const formState=[];let formCursor=0;let effect;let resetCount=0;let requestedBody
const config={single:[{key:'nama',label:'Nama'}],groups:[]}
class RequestError extends Error{constructor(message,status){super(message);this.status=status}}
const formReact={...React,useState(initial){const i=formCursor++;if(!(i in formState))formState[i]=typeof initial==='function'?initial():initial;return[formState[i],v=>{formState[i]=typeof v==='function'?v(formState[i]):v}]},useEffect(fn){effect=fn},useMemo:fn=>fn()}
const formContext={exports:{},AbortController,console,setTimeout,require(name){if(name==='react')return formReact;if(name==='react/jsx-runtime')return jsxRuntime;if(name==='next/link')return{default:'a'};if(name==='next/dynamic')return{default:()=>()=>null};if(name==='next/navigation')return{useParams:()=>({code:'surat_tugas'})};if(name==='@/app/tools/components/suite-frame')return{SuiteFrame:'main'};if(name==='@/lib/tools/client')return{toolsRequest:async()=>({name:'Surat Uji',version_id:'version-42',fields:config}),ToolsRequestError:RequestError};if(name==='./docx-preview-pane')return{DocxPreview:()=>null};if(name==='@phosphor-icons/react')return new Proxy({},{get:(_,key)=>key});if(name==='@/lib/dateHelper')return{};if(name.endsWith('.module.css'))return{default:{}};throw Error(name)},fetch:async(_url,init)=>{requestedBody=JSON.parse(init.body);return{ok:false,status:409,json:async()=>({error:'Versi berubah'})}}}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/office/letters/template-form.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,formContext)
const formComponent={type:formContext.exports.TemplateForm,props:{code:'surat_tugas',reset:()=>resetCount++,onBack(){}}}
const renderForm=()=>{formCursor=0;return flatten(formComponent.type(formComponent.props))}
renderForm();effect();await new Promise(setImmediate)
assert.ok(renderForm().find(node=>node.props?.children==='Surat Uji'))
renderForm().find(node=>node.props?.id==='single-nama').props.onChange({target:{value:'Contoh'}})
renderForm().find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await new Promise(setImmediate)
assert.equal(requestedBody.version_id,'version-42');assert.equal(requestedBody.single.nama,'Contoh')
assert.ok(renderForm().find(node=>node.type==='button'&&node.props.children==='Muat versi terbaru'))
formContext.fetch=async()=>({ok:false,status:401,json:async()=>({error:'Akses berakhir'})})
renderForm().find(node=>node.type==='form').props.onSubmit({preventDefault(){}});await new Promise(setImmediate)
assert.equal(resetCount,1);assert.ok(!renderForm().find(node=>node.props?.children==='Surat Uji'));assert.ok(!renderForm().find(node=>node.props?.id==='single-nama'))
console.log('Documents letter form: protected version sent, changed-version reload, and expired-session metadata clearing verified.')

