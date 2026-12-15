import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadSuiteModule} from './helpers/load-suite-module.mjs'

const signedUp=[],signedIn=[]
let signUpError=null,signUpSession=null,loginError=null,limited=false
const auth={auth:{
  signUp:async input=>{signedUp.push(input);return{data:{user:signUpError?null:{id:'new-user'},session:signUpSession},error:signUpError}},
  signInWithPassword:async credentials=>{signedIn.push(credentials);return{data:{session:loginError?null:{access_token:'private-token'}},error:loginError}},
}}
const {POST}=loadSuiteModule('app/api/tools/auth/[action]/route.ts',{
  'next/headers':{cookies:async()=>({set(){}})},
  '@/lib/tools/auth':{getToolsAuth:async()=>auth},
  '@/lib/tools/limits':{trustedSource:()=> 'test',sharedRateLimit:async()=>({allowed:!limited,retry_after:60})},
})
const request=(action,body,origin='https://app.test')=>POST(new Request(`https://app.test/api/tools/auth/${action}`,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{params:Promise.resolve({action})})
const credentials={email:'user@example.invalid',password:'password-for-test',next:'/tools/invitation?token=invite-test',is_template_admin:true,email_confirm:false}
let response=await request('register',credentials)
assert.equal(response.status,200)
let result=await response.json()
assert.equal(result.data.authenticated,undefined,'Registration must not open a session before the email is confirmed')
assert.match(result.data.message,/email/i)
assert.equal(signedIn.length,0,'Registration must not sign in with an unverified email')
assert.deepEqual(Object.keys(signedUp[0]).sort(),['email','options','password'])
assert.equal(signedUp[0].options.data.name,'user')
assert.equal(signedUp[0].options.data.is_template_admin,undefined)
assert.equal(signedUp[0].email_confirm,undefined,'Client input must never mark an email as confirmed')
assert.equal(signedUp[0].options.emailRedirectTo,`https://app.test/tools/auth/callback?next=${encodeURIComponent(credentials.next)}`)

signUpSession={access_token:'private-token'}
response=await request('register',credentials)
result=await response.json()
assert.equal(result.data.authenticated,true,'When the project needs no confirmation, the session from signUp is used')
assert.equal(result.data.next,credentials.next)
assert.ok(!JSON.stringify(result).includes('private-token'),'Session tokens belong in the existing cookie client, not JSON')
signUpSession=null

signUpError={code:'weak_password',message:'internal-provider-detail'}
response=await request('register',credentials)
assert.equal(response.status,400)
assert.ok(!(await response.text()).includes('internal-provider-detail'))
signUpError=null
response=await request('login',credentials)
assert.equal(response.status,200)
loginError={message:'credentials invalid'}
response=await request('login',credentials)
assert.equal(response.status,401)
assert.ok(!(await response.text()).includes('diverifikasi'))

const count=signedUp.length
response=await request('register',{...credentials,password:'short'})
assert.equal(response.status,400)
response=await request('register',credentials,'https://other.test')
assert.equal(response.status,403)
limited=true;response=await request('register',credentials)
assert.equal(response.status,429)
assert.equal(signedUp.length,count,'Invalid, cross-origin, and rate-limited requests must not create accounts')
assert.equal(response.headers.get('Retry-After'),'60')

const {AuthForm}=loadSuiteModule('app/tools/components/auth-form.tsx',{
  'next/link':{default:({children,...props})=>React.createElement('a',props,children),__esModule:true},
  '@/lib/tools/client':{toolsRequest:async()=>({})},
  './tools-shell':{ToolsShell:({children})=>React.createElement('main',null,children)},'../tools.module.css':{},
})
const html=renderToStaticMarkup(React.createElement(AuthForm,{mode:'register'}))
assert.equal((html.match(/<input /g)||[]).length,2,'Registration must require only email and password')
console.log('PASS: registration verifies email via signUp, no client-side email_confirm, no role injection, provider errors hidden, origin/limiter guards, and two-field form.')
