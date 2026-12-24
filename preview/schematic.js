// Demo coordinates only. No geolocation, external tiles, or SDK access.
const previewPoint=document.getElementById('map')
previewPoint.setAttribute('aria-label','예시 충전소 위치도')
map={
  resize(){},focus(){},getCenter(){return state.center},getZoom(){return 15},
  getBounds(){return null},setCenter(){},supportsMapType(){return false},getMapType(){return 'normal'},
  setStations(stations,{selectedId,summaries}){
    previewPoint.replaceChildren()
    stations.forEach(station=>{
      const pin=document.createElement('button')
      pin.type='button'
      pin.textContent=station.name.replace('예시 · ','').split(' ')[0]+' · '+summaries.get(station.id).available+'대'
      pin.style.left=(50+(station.lng-126.977)*2050)+'%'
      pin.style.top=(50-(station.lat-37.565)*3100)+'%'
      pin.setAttribute('aria-pressed',String(station.id===selectedId))
      pin.onclick=()=>selectStation(String(station.id),{origin:'map'})
      previewPoint.append(pin)
    })
  }
}
