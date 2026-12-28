import { normalizeRegion } from './normalize.js'
import { icon, paint, examples } from './art.js'
import { makeFrame, checkPreview } from './preview.js'
import markup from './workbench.html?raw'

export function mount(root, client, signedIn) {
  root.innerHTML = markup
  const scope = new AbortController()
  const listen = (name, handler) => window.addEventListener(name, handler, {signal:scope.signal})
  const $ = selector => root.querySelector(selector)
  const action = name => $(`[data-action="${name}"]`)
  const input = $('textarea'), form = $('#composer'), dialog = $('dialog')
  let file = 'index.html', project, selected, tab, job, noticeTimer, page = 0, picker
  let navigation = 0
  const version = () => project?.versions[selected - 1]
  function downloadSource() {
    const html = version()?.html
    return typeof html === 'string' && html.trim() ? html : null
  }
  const inPast = () => selected !== project.versions.length
  const formatDate = time => new Date(time).toLocaleString('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'})

  async function api(path, data={}) {
    try {
      const response = await client.apiCall.invoke({url:'/api/v1/mini/'+path, method:'POST', data, options:{timeout:600000}})
      return response.data
    } catch(error) {
      const detail = error?.data?.detail || error?.response?.data?.detail
      throw new Error(typeof detail === 'string' ? detail : '云端请求失败，请检查登录状态并刷新重试。')
    }
  }

  async function login() {
    try {
      if (input.value) sessionStorage.setItem('mini:draft', input.value)
    } catch { /* 不阻止登录 */ }
    try { await client.auth.toLogin() } catch { notice('登录暂时不可用，请稍后重试。') }
  }

  function controls() {
    const past = project && inPast()
    input.disabled = !!job || !!past
    $('#send').disabled = !!job || !!past
    $('#send').innerHTML = job ? '生成中…' : (!signedIn ? '登录后生成' : project ? '发送' : '开始生成') + icon('arrow')
    $('#send').formNoValidate = !signedIn
    action('versions').disabled = !!job || !project?.versions.length
    const download = action('download')
    download.disabled = !downloadSource()
    download.title = download.disabled ? '暂无可下载的源码' : `下载 V${selected} 的 HTML 文件`
    action('pick').disabled = !!job || !!past || !project?.versions.length
    action('restore').disabled = !!job
  }

  function openProject(item) {
    if (job) return notice('请等待生成完成。')
    navigation++
    dialog.close()
    history.pushState(null, '', item ? '#'+item.id : location.pathname)
    screen(item)
  }

  async function load(id) {
    if (!signedIn) return login()
    const token = ++navigation
    dialog.close()
    try {
      const item = await api('progress',{projectId:id})
      if (token !== navigation || job || scope.signal.aborted) return
      if (location.hash !== '#'+id) history.pushState(null,'','#'+id)
      screen(item)
      if (item.active) await work(item)
    } catch(error) { notice(error.message) }
  }

  async function submit(prompt, selection, restore) {
    if (!signedIn) return login()
    if (job || (!restore && project && inPast())) return
    if (!prompt.trim()) return notice('请先描述你的想法。')
    if (!project) openProject({id:crypto.randomUUID(), title:prompt.slice(0,18), messages:[], versions:[]})
    if (restore) previewVersion(project.versions.length)
    stopPicking()
    input.value = ''
    $('#studio').classList.remove('view')
    const request = {projectId:project.id, baseRevision:project.versions.length, prompt, selection, restore}
    project.messages.push({role:'user',text:prompt,selection})
    await work(null, request)
  }

  async function work(initial, request) {
    const start = Date.now()
    const projectId = project.id
    const before = project.versions.length
    job = {label:request?.restore ? '正在读取历史版本' : 'gpt-5.4 正在生成网页'}
    controls()
    messages()
    $('#saved').textContent = '正在同步'
    const tick = setInterval(()=>{
      const time = $('.progress small')
      if (time) time.textContent = Math.floor((Date.now()-start)/1000)+'s'
    },1000)
    try {
      let state = initial || await api('generate',request)
      while (state.active && !scope.signal.aborted) {
        const task = state.active
        if (task.status === 'candidate') {
          $('.progress span').textContent = '正在检查隔离预览'
          let passed = true
          try { await checkPreview(task.artifact,projectId,scope.signal) }
          catch { passed = false }
          if (scope.signal.aborted) return
          state = await api('review',{projectId,jobId:task.id,passed})
        } else {
          await new Promise(resolve=>setTimeout(resolve,2500))
          state = await api('progress',{projectId})
        }
      }
      if (scope.signal.aborted) return
      project = state
      $('#saved').textContent = '已保存到云端'
      if (state.versions.length > before) {
        selected = state.versions.length
        renderViewer()
        $('#studio').classList.add('view')
      } else if (before) notice('未生成新版本，已保留当前网页。')
    } catch(error) {
      project.messages.push({role:'error', text:error.message, restore:request?.restore})
      $('#saved').textContent = '请刷新核对云端状态'
    } finally {
      clearInterval(tick)
      job = null
      if (!scope.signal.aborted) { controls(); messages() }
    }
  }

function element(tag, text, className = '') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  return el
}

function notice(message) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  $('#notice').hidden = false
  noticeTimer = setTimeout(() => $('#notice').hidden = true, 3200)
}

function showExamples() {
  examples(page, prompt => {
    input.value = prompt
    input.focus()
  })
}

function screen(item) {
  stopPicking()
  project = item
  const active = !!project
  $('#home').hidden = active
  $('#studio').hidden = !active
  $('#projectTitle').hidden = !active
  $('.new').hidden = !active
  input.value = ''
  input.placeholder = active ? '描述你想修改的内容…' : '描述你想创建的网页或应用…'
  $(active ? '#edit' : '#start').append(form)
  $('#preview').replaceChildren()
  $('#code').textContent = ''
  $('#studio').classList.remove('view')
  if (active) {
    selected = project.versions.length
    $('#saved').textContent = '已保存到云端'
    renderViewer()
    messages()
    if (selected) $('#studio').classList.add('view')
  }
  controls()
  window.scrollTo(0, 0)
}

function setTab(value) {
  if (value !== 'preview') stopPicking()
  tab = value
  for (const btn of document.querySelectorAll('[data-tab]')) btn.classList.toggle('active', btn.dataset.tab === tab)
  $('#preview').hidden = tab !== 'preview'
  $('#editor').hidden = tab !== 'code'
  action('reload').hidden = tab !== 'preview'
  action('copy').hidden = tab !== 'code'
  action('pick').hidden = tab !== 'preview'
}

function stopPicking() {
  picker?.frame.contentWindow?.postMessage({type:'mini-atoms:pick-region'}, '*')
  picker = undefined
  action('pick').setAttribute('aria-pressed','false')
  $('#pick-help').hidden = true
}

function startPicking() {
  if (picker) return stopPicking()
  const frame = $('#preview iframe')
  if (!frame || job || inPast()) return
  const session = crypto.randomUUID()
  picker = {frame,session}
  action('pick').setAttribute('aria-pressed','true')
  $('#pick-help').hidden = false
  frame.contentWindow.postMessage({type:'mini-atoms:pick-region',session}, '*')
}

function regionLabel(selection) {
  const labels = [...new Set(selection.targets.map(target => target.text).filter(Boolean))]
  return labels.slice(0,3).join('、').slice(0,100) ||
    selection.targets[0]?.selector.slice(0,100) || '预览中的选区'
}

function showRegionFeedback(selection) {
  const feedbackForm = document.createElement('form')
  const field = document.createElement('textarea')
  field.required = true
  field.maxLength = 3000
  field.placeholder = '例如：把这个标题改成「我的待办」'
  field.setAttribute('aria-label','选区修改意见')
  const send = element('button','发送反馈','primary')
  const cancel = element('button','取消')
  cancel.type = 'button'
  cancel.onclick = () => dialog.close()
  const buttons = element('div','','feedback-actions')
  buttons.append(cancel,send)
  feedbackForm.append(field,buttons)
  feedbackForm.onsubmit = event=>{
    event.preventDefault()
    if (!field.value.trim()) return field.focus()
    dialog.close()
    submit(field.value.trim(),selection)
  }
  const location = element('p',regionLabel(selection),'region-label')
  const hint = element('p','反馈会连同选区位置、元素标识和识别到的文字一起发送给模型。','region-hint')
  showDialog('反馈所选区域',[location, hint, feedbackForm])
  field.focus()
}

listen('message',event=>{
  const data = event.data
  if (!picker || event.source !== picker.frame.contentWindow || event.origin !== 'null' || data?.session !== picker.session) return
  if (data.type === 'mini-atoms:region-cancelled') return stopPicking()
  if (data.type !== 'mini-atoms:region-selected') return
  stopPicking()
  const selection = normalizeRegion(data.selection)
  if (selection && !job && !inPast() && !dialog.open) showRegionFeedback(selection)
})
listen('keydown',event=>{ if (event.key === 'Escape' && picker) stopPicking() })

function sources() { return version() ? {'index.html':version().html} : {} }
function selectFile(name) {
  file = name
  $('#filename').textContent = name || ''
  $('#code').textContent = sources()[name] || ''
  $('#code').scrollTop = 0
  for (const button of document.querySelectorAll('[data-file]'))
    button.classList.toggle('active', button.dataset.file === name)
}

function renderFiles() {
  const tree = $('#files')
  tree.replaceChildren()
  const folders = new Map([['',tree]])
  const paths = Object.keys(sources())
  for (const path of paths) {
    const parts = path.split('/')
    const name = parts.pop()
    let dir = ''
    for (const segment of parts) {
      const next = dir + segment + '/'
      if (!folders.has(next)) {
        const folder = document.createElement('details')
        folder.open = segment !== 'dist'
        folder.append(element('summary',segment))
        folders.get(dir).append(folder)
        folders.set(next,folder)
      }
      dir = next
    }
    const button = element('button',name)
    button.dataset.file = path
    button.onclick = () => selectFile(path)
    folders.get(dir).append(button)
  }
  selectFile(paths[0])
}

function renderViewer() {
  stopPicking()
  const item = version()
  $('#storage').textContent = '隔离单页 · 重载后页面内临时数据会重置'
  $('#projectTitle').textContent = project.title
  $('#preview').replaceChildren(...(item ? [makeFrame(item.html)] : []))
  renderFiles()
  $('#empty').hidden = !!item
  $('#versionLabel').textContent = item ? 'V' + selected + ' · 历史' : '版本'
  $('#past').hidden = !inPast()
  $('#past span').textContent = '预览 V' + selected + '，当前 V' + project.versions.length
  for (const name of ['copy', 'reload']) action(name).disabled = !item
  for (const btn of document.querySelectorAll('[data-tab]')) btn.disabled = !item
  setTab('preview')
  controls()
}

function messages() {
  const container = $('#messages')
  container.replaceChildren()
  for (const {role, text, number, selection} of project.messages) {
    const row = element('div', '', role)
    if (role !== 'user') row.append(element('strong', 'Mini Atoms'))
    if (selection) row.append(element('small','选区 · ' + regionLabel(selection),'message-region'))
    row.append(element('p', text))
    if (number) {
      const link = element('button', '查看 V' + number)
      link.disabled = !!job
      link.onclick = () => previewVersion(number)
      row.append(link)
      const steps = project.versions[number-1]?.steps
      if (steps?.length) {
        const details = element('button','执行记录')
        details.onclick = () => showDialog('Agent 执行记录', steps.map(({action,detail})=>element('p', action+' '+detail)))
        row.append(details)
      }
    }
    container.append(row)
  }
  if (job) {
    const status = element('div', '', 'progress')
    status.append(element('span', job.label), element('small', '0s'))
    container.append(status)
  } else if (project.messages.at(-1)?.role === 'error') {
    const retry = element('button', '重新生成', 'retry')
    retry.disabled = inPast()
    retry.onclick = () => {
      const previous = project.messages.at(-2)
      submit(previous.text,previous.selection,project.messages.at(-1).restore)
    }
    container.lastElementChild.append(retry)
  }
  container.scrollTop = container.scrollHeight
}

function previewVersion(number) {
  dialog.close()
  if (selected !== number) {
    selected = number
    renderViewer()
    messages()
  } else setTab('preview')
  $('#studio').classList.add('view')
}

function showDialog(title, entries) {
  $('dialog h2').textContent = title
  $('#dialogBody').replaceChildren(...entries)
  dialog.showModal()
}

function entry(title, detail, onClick) {
  const button = element('button', '', 'entry')
  button.append(element('strong', title), element('small', detail))
  button.onclick = onClick
  return button
}

const actions = {
  home: () => openProject(null),
  pick: startPicking,
  async projects() {
    if (!signedIn) return login()
    if (job) return notice('请等待生成完成。')
    try {
      const items = await api('projects')
      const entries = items.map(item=>entry(item.title,formatDate(item.updated),()=>load(item.id)))
      showDialog('最近项目', entries.length ? entries : [element('p','暂无项目，生成后会自动保存到云端。')])
    } catch(error) { notice(error.message) }
  },
  versions() {
    showDialog('版本历史', project.versions.map(({created,summary}, i) =>
      entry('V' + (i+1) + (i === project.versions.length-1 ? ' · 当前版本' : '') + '　' + formatDate(created),
        summary, () => previewVersion(i+1))).reverse())
  },
  latest: () => previewVersion(project.versions.length),
  restore() { submit('恢复 V'+selected,undefined,selected) },
  help() {
    showDialog('使用 Mini Atoms', [
      element('p','登录后可在云端保存项目、对话和版本。生成时会将需求、当前源码和选区发送给 gpt-5.4，请勿输入敏感信息。'),
      element('p','单页模式只生成独立 HTML。页面内的数据重载后会清空。点击框选反馈，选中元素后输入修改意见。'),
      element('p','生成和反馈共享调用限额，默认每日 20 次、每分钟 3 次，同时 1 次。')
    ])
  },
  shuffle() { page = 1 - page; showExamples() },
  reload: () => renderViewer(),
  download() {
    const html = downloadSource()
    if (!html) return notice('暂无可下载的源码。')
    const name = Array.from((project.title || '').normalize('NFKC')
      .replace(/[^\p{L}\p{N}\p{M}_ -]+/gu, ' ').replace(/ +/g, ' ').trim())
      .slice(0, 50).join('').trim() || 'Mini-Atoms'
    const link = document.createElement('a')
    link.download = `${name}-V${selected}.html`
    let url
    try {
      url = URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'}))
      link.href = url
      document.body.append(link)
      link.click()
    } catch {
      notice('无法启动下载，请到代码页复制源码。')
    } finally {
      link.remove()
      if (url) setTimeout(() => URL.revokeObjectURL(url), 30000)
    }
  },
  async copy() {
    try { await navigator.clipboard.writeText(sources()[file]); notice('已复制 ' + file) }
    catch { notice('无法访问剪贴板，请手动复制。') }
  },
  close: () => dialog.close(),
  chat() {
    stopPicking()
    $('#studio').classList.remove('view')
  },
  view: () => $('#studio').classList.add('view')
}



  document.querySelectorAll('[data-action]').forEach(button => button.onclick = actions[button.dataset.action])
  document.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => setTab(button.dataset.tab))
  form.onsubmit = event => { event.preventDefault(); submit(input.value.trim()) }
  input.onkeydown = event => {
    if (!event.isComposing && (event.metaKey || event.ctrlKey) && event.key==='Enter') form.requestSubmit()
  }
  listen('popstate',()=>{
    if (job) { history.pushState(null,'','#'+project.id); return notice('请等待生成完成。') }
    navigation++
    dialog.close()
    if (location.hash && signedIn) load(location.hash.slice(1)); else screen(null)
  })
  paint()
  showExamples()
  screen(null)
  if (signedIn && location.hash) load(location.hash.slice(1))
  else if (signedIn) {
    try { input.value=sessionStorage.getItem('mini:draft') || ''; sessionStorage.removeItem('mini:draft') } catch { input.focus() }
  }
  return ()=>{ scope.abort(); clearTimeout(noticeTimer); root.replaceChildren() }
}
