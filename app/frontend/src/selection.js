// Serialized into the isolated preview. Keep all dependencies inside this function.
export function installRegionPicker() {
  let layer, outline, session, pointer, start
  const clamp = (value, limit) => Math.max(0, Math.min(value, limit))
  const point = event => ({
    x: clamp(event.clientX, innerWidth),
    y: clamp(event.clientY, innerHeight)
  })
  const rect = (a, b) => ({
    left: Math.min(a.x,b.x), top: Math.min(a.y,b.y),
    width: Math.abs(a.x-b.x), height: Math.abs(a.y-b.y)
  })
  const send = (type, selection) => parent.postMessage({type,session,selection}, '*')

  function close() {
    layer?.remove()
    layer = outline = session = pointer = start = null
  }

  function elementAt(x, y) {
    layer.style.pointerEvents = 'none'
    try {
      const hit = document.elementFromPoint(clamp(x,innerWidth-1),clamp(y,innerHeight-1))
      return hit?.closest('button, a, input, textarea, select, label, h1, h2, h3, p, li, article') || hit
    } finally {
      layer.style.pointerEvents = 'auto'
    }
  }

  function locate(element) {
    const parts = []
    for (let node = element; node && node !== document.body && parts.length < 5; node = node.parentElement) {
      const tag = node.localName
      if (node.id) {
        parts.unshift(tag + '#' + CSS.escape(node.id.slice(0,64)))
        break
      }
      const classes = Array.from(node.classList).slice(0,2).map(name => '.' + CSS.escape(name.slice(0,48))).join('')
      let index = 1
      for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.localName === tag) index++
      }
      parts.unshift(tag + classes + ':nth-of-type(' + index + ')')
    }
    return parts.join(' > ').slice(0,240)
  }

  function describe(node) {
    if (!node || node === document.body || node === document.documentElement) return null
    const selector = locate(node)
    const leaf = node.matches('button, a, label, h1, h2, h3, h4, p, li, span, strong, small')
    // Never read form values. Prefer a visible label or placeholder on interactive fields.
    const label = node.getAttribute('aria-label') ||
      node.getAttribute('placeholder') ||
      ((!node.isContentEditable && leaf) ? node.innerText : '')
    return {selector, text:String(label || '').replace(/\s+/g,' ').trim().slice(0,100)}
  }

  function draw(box) {
    Object.assign(outline.style, {
      left:box.left + 'px', top:box.top + 'px',
      width:box.width + 'px', height:box.height + 'px', display:'block'
    })
  }

  function complete(event) {
    if (!event.isTrusted || event.pointerId !== pointer) return
    let box = rect(start,point(event))
    const clicked = box.height < 6 && box.width < 6
    const targets = new Map()
    const add = node => {
      const item = describe(node)
      if (item?.selector) targets.set(item.selector, item)
    }
    if (clicked) {
      const hit = elementAt(start.x,start.y)
      add(hit)
      if (hit) {
        const bounds = hit.getBoundingClientRect()
        box = rect(
          {x:clamp(bounds.left,innerWidth),y:clamp(bounds.top,innerHeight)},
          {x:clamp(bounds.right,innerWidth),y:clamp(bounds.bottom,innerHeight)}
        )
      }
    } else {
      // Small labels can fall between sample points, so include visible semantic elements first.
      const labels = document.querySelectorAll('h1,h2,h3,h4,button,label,input,textarea,select,p')
      for (const node of Array.from(labels).slice(0,500)) {
        const bounds = node.getBoundingClientRect()
        const left = Math.max(box.left,bounds.left)
        const top = Math.max(box.top,bounds.top)
        const right = Math.min(box.left+box.width,bounds.right)
        const bottom = Math.min(box.top+box.height,bounds.bottom)
        if (right-left < 4 || bottom-top < 4) continue
        const hit = elementAt((left+right)/2,(top+bottom)/2)
        if (hit && (node.contains(hit) || hit.contains(node))) add(node)
        if (targets.size >= 8) break
      }
      // Sample the selected region at fixed intervals and prioritize readable elements.
      for (const y of [.1,.3,.5,.7,.9]) {
        for (const x of [.1,.3,.5,.7,.9]) {
          add(elementAt(box.left + box.width * x,box.top + box.height * y))
        }
      }
    }
    const items = [...targets.values()].sort((a,b)=>Number(Boolean(b.text))-Number(Boolean(a.text))).slice(0,8)
    send('mini-atoms:region-selected', {
      area:{
        x:Math.round(box.left * 100 / innerWidth), y:Math.round(box.top * 100 / innerHeight),
        width:Math.round(box.width * 100 / innerWidth), height:Math.round(box.height * 100 / innerHeight)
      },
      targets:items
    })
    close()
  }

  function open(token) {
    close()
    session = token
    layer = document.createElement('div')
    layer.setAttribute('aria-hidden','true')
    // Reset generated page styles on the selection layer.
    layer.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:none;background:rgb(79 70 229 / .04)'
    outline = document.createElement('div')
    outline.style.cssText = 'all:initial;display:none;position:fixed;box-sizing:border-box;border:2px solid #6452df;background:rgb(100 82 223 / .14);pointer-events:none'
    layer.append(outline)
    layer.addEventListener('pointerdown',event=>{
      if (!event.isTrusted || event.button !== 0 || pointer !== null) return
      pointer = event.pointerId
      start = point(event)
      layer.setPointerCapture(pointer)
      draw(rect(start,start))
    })
    layer.addEventListener('pointermove',event=>{
      if (event.pointerId === pointer) draw(rect(start,point(event)))
    })
    layer.addEventListener('pointerup', complete)
    layer.addEventListener('pointercancel', cancel)
    document.documentElement.append(layer)
  }

  function cancel() {
    if (!session) return
    send('mini-atoms:region-cancelled')
    close()
  }

  addEventListener('keydown', event=>{
    if (event.key === 'Escape') cancel()
  }, true)
  addEventListener('message', event=>{
    if (event.source !== parent || event.data?.type !== 'mini-atoms:pick-region') return
    if (typeof event.data.session === 'string') open(event.data.session)
    else close()
  })
}
