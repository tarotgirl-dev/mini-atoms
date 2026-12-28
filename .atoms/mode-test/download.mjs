import {Window} from 'happy-dom'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const source = name => readFileSync('src/'+name,'utf8')
const code = source('workbench.js').replace("import markup from './workbench.html?raw'",()=>`const markup=${JSON.stringify(source('workbench.html'))}`).replaceAll("from './",`from '${pathToFileURL(process.cwd()+'/src/')}`)
const {mount}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const html=n=>`<!doctype html><html><head><style>body{color:red}</style></head><body>看板 ${n}<script>const n=${n}</script></body></html>`
for(const count of [0,2]){
 const window=new Window({url:'https://example.test/#test',settings:{disableJavaScriptEvaluation:true,disableIframePageLoading:true}})
 const {document,location,history,sessionStorage}=window
 Object.assign(globalThis,{window,document,location,history,sessionStorage})
 document.body.innerHTML='<div id="root"></div>'
 const $=s=>document.querySelector(s)
 let blob,filename,requests=0
 URL.createObjectURL=b=>{blob=b;return 'blob:test'}
 window.HTMLAnchorElement.prototype.click=function(){filename=this.download}
 const project={id:'test',title:'../任务:看板*?',messages:[],versions:Array.from({length:count},(_,i)=>({html:html(i+1),summary:'版本'+i,created:Date.now()}))}
 const unmount=mount($('#root'),{apiCall:{invoke:async()=>{requests++;return {data:project}}}},true)
 await new Promise(r=>setTimeout(r,10))
 const btn=$('[data-action=download]')
 assert.equal(btn.disabled,!count)
 if(!count){btn.click();assert.equal(blob,undefined);console.log('空项目禁用通过')}
 else {
   for(const n of [2,1,2]){
     if(n===1){$('[data-action=versions]').click();$('#dialogBody .entry:last-child').click();$('[data-tab=code]').click()}
     else if(!$('#past').hidden) $('[data-action=latest]').click()
     const label=$('#versionLabel').textContent
     btn.click();assert.equal(filename,`任务 看板-V${n}.html`);assert.equal(await blob.text(),html(n));assert.equal(blob.type,'text/html;charset=utf-8');assert.equal($('#versionLabel').textContent,label);assert.equal($('#past').hidden,n===2);assert.equal(requests,1)
     console.log(filename,'原文、版本及无额外请求通过')
   }
 }
 unmount();await window.happyDOM.close()
}
process.exit(0)
