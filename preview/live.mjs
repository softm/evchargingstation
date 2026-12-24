// Show the inventory and per-station API separately. Never infer availability from health.
export function monitor(client) {
  const banner=document.createElement('div')
  banner.className='ev-preview-state'
  banner.setAttribute('role','status')
  document.querySelector('.search-panel').append(banner)
  let api='확인 중',source='운영 자료 요청 중'
  function paint(){banner.textContent=source+' · 직접 조회 '+api}
  paint()
  client.health().then(data=>{
    api=data.ready?'연결 가능':data.configured?'일시 중단':'미설정'
    paint()
  }).catch(()=>{api='연결 미확인';paint()})
  return manifest=>{
    if(!manifest)return
    const at=Date.parse(manifest.statusCoverageAt||manifest.generatedAt)
    source=(manifest.previewSubset?'서울 일부 저장본':'수집 자료')+(Number.isFinite(at)?' '+new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+' KST':'')
    paint()
  }
}
