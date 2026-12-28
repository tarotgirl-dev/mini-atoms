import { Window } from 'happy-dom'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const source = name => readFileSync('src/'+name,'utf8')
const code = source('workbench.js').replace("import markup from './workbench.html?raw'",()=>`const markup=${JSON.stringify(source('workbench.html'))}`).replaceAll("from './",`from '${pathToFileURL(process.cwd()+'/src/')}`)
const { mount } = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
for (const signedIn of [false,true]) {
 const window = new Window({url:'https://example.test/',settings:{disableJavaScriptEvaluation:true,disableCSSFileLoading:true,disableJavaScriptFileLoading:true}})
 const {document,location,history,sessionStorage}=window
 Object.assign(globalThis,{window,document,location,history,sessionStorage})
 document.head.innerHTML='<style>'+source('style.css')+'</style>'
 document.body.innerHTML='<div id="root"></div>'
 const $=s=>document.querySelector(s)
 const calls=[]
 const unmount=mount($('#root'),{auth:{toLogin:()=>calls.push('login')},apiCall:{invoke:({url})=>{calls.push(url);throw Error('测试终止')}}},signedIn)
 $('textarea').value='保留输入'
 assert.equal($('#mode,#modeWarning,.mode-option'),null)
 assert(!$('#send').disabled)
 assert($('[data-action=pick]'))
 $('.help').click();assert($('dialog').open); $('[data-action=close]').click(); assert(!$('dialog').open)
 $('#composer').requestSubmit();await new Promise(r=>setTimeout(r,10))
 assert.deepEqual(calls,[signedIn?'/api/v1/mini/generate':'login'])
 console.log(signedIn?'已登录组件':'未登录组件','无模式入口、帮助弹窗、单页分支通过')
 unmount();await window.happyDOM.close()
}
