import {summarizeStation,chargerState,typeInfo,isOpen24,hasCoordinates,safePhone,distanceKm} from './domain.js'
import {stationPrices,feeLabel} from './fees.js'

export function connect({mountEntityWorkspace,metric,badge,group,row,link,action},
  {workspace,comparison,$,state,stationRegion,threshold,liveStatus,demo,formatTime,favorite}){
  const rate=v=>v==null?'미확인':feeLabel({min:v,max:v})
  function describe(s,full){
    const now=Date.now(),region=stationRegion(s),ttl=threshold()
    const stats=state.summaries.get(s.id)??summarizeStation(s,region,state.filters,now,ttl)
    const units=s.chargers||[],partial=stats.matching!==stats.total
    const connectors=[...new Set(units.map(c=>typeInfo(c.type).name))]
    const km=distanceKm(state.center,s)
    const range=Number.isFinite(km)?km<1?Math.round(km*1000)+'m':km.toFixed(1)+'km':''
    const common={title:s.name,subtitle:[range,s.address,connectors.join(' · ')].filter(Boolean).join(' · '),address:s.address,category:s.operatorName||'전기차 충전소',
      selected:state.selectedId===s.id,favorite:state.favorites.has(s.id),compared:comparison.ids.includes(s.id),
      badges:[badge(demo&&'가상 예시','warning'),badge(s.restricted===true&&'이용 제한','warning'),
        badge(stats.stale&&'확인 지연','warning'),badge(stats.hasBusOnly&&'버스 전용 포함','warning'),
        badge(connectors[0]),badge(isOpen24(s)&&'24시간','positive'),badge(s.parkingFree===true&&'주차 무료 등록')],
      metrics:[
        metric('waiting','충전 대기',stats.available?stats.available+'기':stats.unknown||!stats.matching?'확인 필요':'0기'),
        metric('units',partial?'조건 일치 / 전체':'전체 충전기',partial?stats.matching+' / '+stats.total+'기':stats.total+'기'),
        metric('kw','최대 출력',stats.maxPower?stats.maxPower+' kW':null,'조건 일치 충전기 기준')]}
    if(!full||s.summaryOnly)return common
    const direct=liveStatus.state(s.id),tel=safePhone(s.phone)
    const prices=stationPrices(state.fees,s,{now,demo})
    const fees=prices.flatMap((price,i)=>price.badge==='미확인'?[]:
      [row(units[i].id+'번 · '+price.badge,price.badge==='별도'?price.reason:'회원 '+rate(price.member)+' · 비회원 '+rate(price.nonmember))])
    const devices=units.map(c=>{
      const status=chargerState(c,region,now,ttl)
      return row(c.id+'번 · '+typeInfo(c.type).name,[status.label,c.outputKw&&c.outputKw+' kW',
        status.confirmedAt!=null&&formatTime(status.confirmedAt,true),c.location].filter(Boolean).join(' · '))
    })
    const nav=hasCoordinates(s)&&!demo?'https://map.naver.com/p/directions/-/'+s.lng+','+s.lat+','+encodeURIComponent(s.name)+',0,PLACE_POI/-/car':null
    return {...common,sections:[
      group('home','홈','이용 안내',[row('운영사',s.operatorName),row('운영시간',s.useTime),row('연락처',s.phone),
        row('이용 제한',s.restrictionReason||({true:'있음',false:'없음'}[s.restricted]??'미확인')),
        row('주차료',({true:'무료 등록',false:'유료 등록'}[s.parkingFree]??'미확인')),row('커넥터',connectors.join(' · '))],
        [demo&&'가상 예시',direct.pending?'상태 확인 중':direct.error||'한국환경공단',direct.data?.observedAt&&'최근 확인 '+formatTime(direct.data.observedAt,true),!fees.length&&'요금 미확인'].filter(Boolean).join(' · ')),
      group('chargers','충전기','충전기별 상태',devices),
      group('prices','요금','충전기별 요금',fees),
      group('location','위치','주차 위치',[row('주소',s.address),row('설치 위치',s.location||s.detailAddress)])
    ],actions:[tel&&!demo&&link('전화','phone','tel:'+tel.replace(/[^+0-9]/g,'')),
      action('공유','share',()=>$('detailContent').querySelector('[data-action="share"]')?.click()),link('길찾기','directions',nav,true)]}
  }
  return mountEntityWorkspace({list:$('listContent'),port:workspace.scroller,dialog:workspace.ui.root.querySelector('.hn-detail'),
    primary:'.station-name',describe,change:(kind,s)=>kind==='favorite'?favorite(s.id):comparison.toggle(s.id,s.name),
    close:()=>workspace.ui.closeDetail(),shortcuts:[
      {label:'요금 계산',selector:'#costEnergy',icon:'price'},
      {label:'주변 충전소',selector:'#ev-nearby',icon:'locate'},
      {label:'충전기 상세',selector:'#ev-units',icon:'list'},
      {label:'요금 기준',selector:'#ev-fees',icon:'report'},
      {label:'주소 복사',selector:'[data-action="copy-address"]',icon:'copy',click:true},
      {label:'카카오 길찾기',selector:'a[href^="https://map.kakao.com/"]',icon:'directions',click:true}
    ],more:'요금 계산 · 주변 충전소 · 상세 정보'})
}
