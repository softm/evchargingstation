// Opt in after mountDiscoveryRail. Own placement only, never a second filter state.
export const MAP_LIST_HEADER = Object.freeze({
  profile: 'care',
  rows: Object.freeze(['search', 'results', 'switches']),
  viewSelector: 'list-only',
  resetPlacement: 'before-chips',
})

export function mountMapListHeader(ui, {total, filterButton, switches, infoLabel, unit = '곳'} = {}) {
  const root = ui?.root
  const sidebar = root?.querySelector('.hn-sidebar-controls')
  const form = root?.querySelector('form.hn-search')
  const submit = form?.querySelector('button[type=submit]')
  const sort = root?.querySelector('.hn-tools .hn-discovery-select')
  if (!sidebar || !sort || !submit || !total?.nodeType ||
      !filterButton?.parentNode || filterButton.type !== 'button' || !Array.isArray(switches) || !switches.length ||
      switches.some(b => !b?.parentNode || b.type !== 'button' || !b.hasAttribute('aria-pressed')) ||
      new Set([filterButton,...switches]).size !== switches.length + 1 ||
      root.hasAttribute('data-hn-map-list'))
    throw new TypeError('지도 목록의 검색, 전체 건수, 정렬, 필터 버튼과 주요 스위치를 확인하세요.')

  const doc = root.ownerDocument, win = doc.defaultView
  const mobile = win.matchMedia('(max-width:1000px)')
  const [search, results, toggles] = MAP_LIST_HEADER.rows
  const summary = doc.createElement('div'), quick = doc.createElement('div')
  summary.dataset.hnListRow = results
  quick.dataset.hnListRow = toggles
  quick.setAttribute('role', 'group')
  quick.setAttribute('aria-label', '주요 검색 조건')
  const count = doc.createElement('strong')
  count.setAttribute('aria-live', 'polite')
  count.setAttribute('aria-atomic', 'true')
  summary.append(count)
  const info = doc.createElement('button')
  if (infoLabel) {
    info.type = 'button'
    info.title = infoLabel
    info.setAttribute('aria-label', infoLabel)
    info.setAttribute('aria-expanded', 'false')
    info.textContent = 'ⓘ'
    info.onclick = () => setInfo(!sidebar.hasAttribute('data-hn-info'))
    summary.append(info)
  }
  function setInfo(open) {
    sidebar.toggleAttribute('data-hn-info', open)
    info.setAttribute('aria-expanded', String(open))
  }
  function updateCount() {
    const value = '검색 결과 ' + total.textContent.trim() + unit
    if (count.textContent !== value) count.textContent = value
  }
  const anchors = new Map()
  function move(node, target) {
    const anchor = doc.createComment('map list header')
    node.before(anchor)
    anchors.set(node, anchor)
    target.append(node)
  }
  const label = submit.textContent
  function restore() {
    if (!anchors.size) return
    for (const [node, anchor] of anchors) anchor.replaceWith(node)
    anchors.clear()
    summary.remove()
    quick.remove()
    submit.textContent = label
    delete form.dataset.hnListRow
    delete filterButton.dataset.hnListFilter
    root.removeAttribute('data-hn-split-header')
    setInfo(false)
  }
  function layout() {
    const {mode, workspace, surface} = root.dataset
    if (mobile.matches || mode !== 'map' || workspace !== 'search' || surface === 'focus') {
      restore()
      return
    }
    if (anchors.size) return
    root.setAttribute('data-hn-split-header','')
    form.dataset.hnListRow = search
    submit.textContent = '조회'
    filterButton.dataset.hnListFilter = ''
    move(filterButton, form)
    move(sort, summary)
    for (const button of switches) move(button, quick)
    form.after(summary, quick)
    updateCount()
  }
  const stateObserver = new win.MutationObserver(layout)
  const countObserver = new win.MutationObserver(updateCount)
  root.dataset.hnMapList = MAP_LIST_HEADER.profile
  stateObserver.observe(root, {attributes:true, attributeFilter:['data-mode','data-workspace','data-surface']})
  countObserver.observe(total, {subtree:true, childList:true, characterData:true})
  mobile.addEventListener('change', layout)
  layout()
  return {
    showInfo() { if (anchors.size && infoLabel) setInfo(true) },
    destroy() {
      mobile.removeEventListener('change', layout)
      stateObserver.disconnect()
      countObserver.disconnect()
      restore()
      delete root.dataset.hnMapList
    }
  }
}
