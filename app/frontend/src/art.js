const icons = {
  history: 'M3 11a9 9 0 1 1 2.6 7M3 5v6h6m3-4v5l3 2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3c-1 .8-2 1-2 2.7m0 3h.01',
  refresh: 'M3 10a9 9 0 0 1 15.6-4L21 9m0-6v6h-6M21 14a9 9 0 0 1-15.6 4L3 15m0 6v-6h6',
  terminal: 'M8 8l4 4-4 4m5-1h3M10 2h4l8 8v4l-8 8h-4l-8-8v-4z',
  bulb: 'M9 18c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9zm1 3h4m-2-4v-6m-2-1 2 2 2-2',
  down: 'M6 9l6 6 6-6', arrow: 'M5 12h14m-6-6 6 6-6 6',
  plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M18 6 6 18',
  code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  chat: 'M20 15a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3zM7 9h9m-9 4h5',
  copy: 'M8 8h13v13H8zM4 16H3V3h13v1',
  screen: 'M4 3h16q2 0 2 2v11H2V5q0-2 2-2M12 16v5m-4 0h8',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5',
  diagonal:'M6 18 18 6M6 6h12v12'
}
export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`

export function paint() {
  for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon)
  // Each strand follows the same two Bézier segments, with a gradually shifted phase.
  const strands = Array.from({length: 68}, (_, i) => {
    const t = i / 67
    return `<path d="M-80 ${130 + t*240} C 155 ${105 + t*250} 190 ${600 - t*140} 665 ${485 - t*50} S 1185 ${345 - t*315} 1520 ${375 - t*240}"/>`
  }).join('')
  document.querySelector('#waves').innerHTML = `<svg viewBox="0 0 1440 650" preserveAspectRatio="none">
    <defs><linearGradient id="haze"><stop stop-color="#9395ff"/><stop offset=".28" stop-color="#b498ff" stop-opacity="0"/><stop offset=".68" stop-color="#b498ff" stop-opacity="0"/><stop offset=".88" stop-color="#ae83ff"/><stop offset="1" stop-color="#ec9add"/></linearGradient></defs>
    <g fill="none" stroke="url(#haze)" stroke-width=".8" opacity=".49">${strands}</g></svg>`
}

const ideas = [
  ['任务看板','安排任务，跟踪进度','做一个任务看板，可以添加任务、完成任务和按状态筛选。','board'],
  ['番茄专注钟','专注工作，定时休息','做一个 25 分钟的番茄钟，支持开始、暂停、重置和 5 分钟休息。','timer'],
  ['记账本','记录收支，查看统计','做一个简洁的记账本，可以添加收支、分类统计和查看余额。','bars'],
  ['习惯打卡','记录每日好习惯','制作一个每周习惯打卡表，能添加习惯、勾选每天的进度和统计完成率。','grid'],
  ['计算器','轻松完成日常计算','做一个简约计算器，支持四则运算、小数、清空和退格。','calc'],
  ['心情日记','写下今天的心情','做一个心情日记应用，可以选择心情、写日记、按心情筛选和删除记录。','diary']
]

const tiles = {
  board: '<div class="board"><b></b><b></b><b></b></div>',
  timer: '<div class="timer"><b>25:00</b></div>',
  bars: '<div class="bars"><b></b><b></b><b></b><b></b><b></b><b></b></div>',
  grid: '<div class="grid">' + '<b></b>'.repeat(28) + '</div>',
  calc: '<div class="calc">＋ −<br>× ＝</div>',
  diary: '<div class="diary">◡</div>'
}

export function examples(page, select) {
  const cards = ideas.slice(page*3, page*3+3).map(([title, description, prompt, type]) => {
    const button = document.createElement('button')
    button.innerHTML = `<div class="art ${type}Art" aria-hidden="true">${tiles[type]}</div>
      <div class="caption"><div><strong>${title}</strong><small>${description}</small></div>${icon('diagonal')}</div>`
    button.onclick = () => select(prompt)
    return button
  })
  document.querySelector('#examples').replaceChildren(...cards)
}
