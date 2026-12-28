from pathlib import Path
import re
source=Path('../../attachments/mini-atoms/frontend')
markup=(source/'index.html').read_text().split('<body>')[1].split('</body>')[0]
markup=re.sub(r'<select id="mode".*?</select>', '<span id="mode">单页网页</span>',markup,flags=re.S).replace('Codex','gpt-5.4').replace('<button data-action="logs" hidden>接口记录</button>', '')
Path('src/workbench.html').write_text(markup)
original=(source/'src/app.js').read_text()
def part(a,b):
    return original[original.index(a):original.index(b,original.index(a))]
ui=part('function element','function save')+part('function showExamples','function openProject')+part('function setTab','function sources')+'''function sources() { return version() ? {'index.html':version().html} : {} }
''' +part('function selectFile','function storageLabel')+'''function renderViewer() {
  stopPicking()
  const item = version()
  $('#storage').textContent = '隔离单页 · 重载后页面内临时数据会重置'
  $('#projectTitle').textContent = project.title
  $('#preview').replaceChildren(...(item ? [makeFrame(item.html)] : []))
'''+part('  renderFiles()\n','function commit')+part('function previewVersion','  projects() {')+'''  async projects() {
    if (!signedIn) return login()
    if (job) return notice('请等待生成完成。')
    try {
      const items = await api('projects')
      const entries = items.map(item=>entry(item.title,formatDate(item.updated),()=>load(item.id)))
      showDialog('最近项目', entries.length ? entries : [element('p','暂无项目，生成后会自动保存到云端。')])
    } catch(error) { notice(error.message) }
  },
'''+part('  versions() {','  restore() {')+'''  restore() { submit('恢复 V'+selected,undefined,selected) },
  help() {
    showDialog('使用 Mini Atoms', [
      element('p','登录后可在云端保存项目、对话和版本。生成时会将需求、当前源码和选区发送给 gpt-5.4，请勿输入敏感信息。'),
      element('p','单页模式只生成独立 HTML。页面内的数据重载后会清空。点击框选反馈，选中元素后输入修改意见。'),
      element('p','生成和反馈共享调用限额，默认每日 20 次、每分钟 3 次，同时 1 次。')
    ])
  },
'''+part('  shuffle()','document.querySelectorAll(\'[data-action]')
ui=re.sub('  mode.value = .*\n','',ui).replace("unsaved.has(project.id) ? '保存失败' : '已保存到本机'", "'已保存到云端'").replace('window.addEventListener(', 'listen(').replace('submit(previous.text,previous.selection)', 'submit(previous.text,previous.selection,project.messages.at(-1).restore)')
p=Path('src/workbench.js')
p.write_text(p.read_text().replace('  // ORIGINAL',ui))
original=(source/'src/preview.js').read_text()
preview=part('import { installRegionPicker','export function updateFrame')+part('function monitor()', '  if (route) routes.set')+'''  const script = checked ? monitor : installRegionPicker
  const scripts = '<script>(' + script.toString() + ')()</script>'
'''+part('  frame.srcdoc =','    let ready =')+'''    let loaded = false
    let settle
'''+original[original.index('    const frame = makeFrame(artifact.html'):]
preview=preview.replace('allow-scripts allow-forms','allow-scripts').replace('makeFrame(artifact.html, route, true)','makeFrame(artifact.html, null, true)').replace('ready && loaded && mounted','loaded').replace("ready ? '预览启动超时，请重试。' : '页面未能加载 GET /api/state，请重新生成。'", "'预览启动超时，请重试。'")
preview=re.sub('^.*mounted = true.*\n','',preview,flags=re.M)
Path('src/preview.js').write_text(preview)
