import { installRegionPicker } from './selection.js'
const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"


function monitor() {
  let problem = ''
  const check = message => {
    problem = message
    parent.postMessage({type:'startup',problem}, '*')
  }
  addEventListener('error', () => check('网页启动时发生脚本错误。'))
  addEventListener('unhandledrejection', () => check('网页启动时发生异步错误。'))
  addEventListener('securitypolicyviolation', () => check('网页尝试使用预览不支持的资源。'))
  addEventListener('load', () => setTimeout(() => {
    if (!document.body.innerText.trim() && !document.body.querySelector('svg, canvas, img, input, button'))
      problem ||= '网页没有可见内容。'
    parent.postMessage({type:'startup',problem}, '*')
  }, 120))
}

export function makeFrame(html, route, checked = false) {
  const frame = document.createElement('iframe')
  frame.title = checked ? '候选版本启动检查' : '应用预览'
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  const script = checked ? monitor : installRegionPicker
  const scripts = '<script>(' + script.toString() + ')()</script>'
  frame.srcdoc = html.replace(/<head\b[^>]*>/i, () =>
    `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">${scripts}`)
  return frame
}

export function checkPreview(artifact, projectId, signal) {
  return new Promise((resolve, reject) => {
    let loaded = false
    let settle
    const frame = makeFrame(artifact.html, null, true)
    frame.className = 'candidate'
    function finish(problem) {
      clearTimeout(timer)
      clearTimeout(settle)
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
      frame.remove()
      if (problem) reject(new Error(problem))
      else resolve()
    }
    function complete() {
      if (loaded) settle ??= setTimeout(() => finish(), 100)
    }
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return
      if (event.data?.type !== 'startup') return
      if (event.data.problem) return finish(String(event.data.problem))
      loaded = true
      complete()
    }
    const abort = () => finish('已取消生成。')
    const timer = setTimeout(() => finish('预览启动超时，请重试。'), 12000)
    window.addEventListener('message', receive)
    signal.addEventListener('abort', abort)
    document.body.append(frame)
  })
}
