import {mountFilterSummary} from '../vendor/hannun-map/filter-popup.mjs'

export function mountStationFilters({defaults,change,reset}){
  const select={connector:'connectorSelect',operator:'operatorSelect',speed:'speedSelect'}
  const flags={available:'충전 대기',favorites:'즐겨찾기',open24:'24시간',freeParking:'무료 주차',unrestricted:'이용 제한 없음'}
  const view=mountFilterSummary(document.querySelector('.search-panel'),{reset})
  return (filters,district,clearDistrict,province,clearProvince,clearArea)=>{
    const chips=[]
    if(clearArea)chips.push({label:'지도 영역',remove:clearArea})
    if(province)chips.push({label:province,remove:clearProvince})
    if(district)chips.push({label:district,remove:clearDistrict})
    for(const key of ['query','connector','minPower','operator','speed',...Object.keys(flags)]){
      const value=filters[key]
      if(!value)continue
      const label=select[key]?document.getElementById(select[key]).selectedOptions[0]?.textContent:
        key==='minPower'?value+'kW 이상':flags[key]||value
      chips.push({label:label||String(value),remove:()=>change({[key]:defaults[key]})})
    }
    view.update(chips)
    return chips.length>0
  }
}
