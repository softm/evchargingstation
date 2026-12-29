// Injected only in the local PR browser. No network, map key or actual charging session.
const fixtureStation = {
  id:'PI313875', name:'시험 충전소', operatorId:'PI', operatorName:'GS차지비',
  address:'경기도 안양시 동안구 시민대로109번길 29', regionCode:'41', lat:37.39, lng:126.96, restricted:true,
  chargers:Array.from({length:9}, (_,i)=>({
    id:String(i+1).padStart(2,'0'), type:i===8?'04':'02', outputKw:i===8?50:7, method:'단독',
    status:'2', observedAt:i===7?null:'2000-01-01T00:00:00Z', location:'지상층 F1 10번기둥'
  })).reverse()
};
window.detailFixture = {
  root:'#detailContent', scroller:()=>$('stationDialog').closest('.hn-content'),
  badge:'.visit-checks > span', target:'.charger-more > summary',
  expected:[['.visit-checks','이용 대상 제한'],['.charger-status','확인 지연'],
    ['.charger-status','현재 확인 필요'],['.price-badge','표준'],
    ['.chargev-standard','GS차지비 표준요금'],['.chargev-standard td','470'],
    ['.public-card-rates','기후부 회원카드 기준']],
  async open(){
    state.fees=await (await fetch('./data/fees.json')).json();
    state.region='41';
    state.activeCodes=['41'];
    state.regions.set('41',{regionCode:'41',stations:[fixtureStation]});
    await selectStation(fixtureStation.id);
    const deadline=performance.now()+5000;
    while(!this.scroller()){
      if(performance.now()>deadline)throw Error('station detail not mounted');
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  },
  prepare(){
    if(document.querySelectorAll('#ev-units > article').length!==5)throw Error('first five');
    document.querySelector(this.target).click();
  },
  refresh(){renderDetails({...fixtureStation,parkingFree:false});},
  verify(root){
    const ac=root.querySelector('article[aria-label="01번 충전기"]');
    const dc=root.querySelector('article[aria-label="09번 충전기"]');
    if(!ac.querySelector('.charger-prices')?.textContent.includes('295원') ||
       !dc.querySelector('.charger-prices')?.textContent.includes('325원') ||
       !dc.innerText.includes('설치 위치 재확인') ||
       root.querySelectorAll('article .price-badge').length!==9 || root.innerText.includes('적용가 미확인'))throw Error('charger ID/rate mismatch');
    if(root.querySelectorAll('.rate-tiers > div').length!==5 ||
       root.querySelectorAll('.rate-tiers .has-output').length!==2 ||
       root.querySelectorAll('.charger-prices').length!==9 || root.querySelector('.charger-prices')?.textContent.includes('325.6'))throw Error('reference and operator prices mixed');
    if(root.querySelectorAll('.charger-more article').length!==4 ||
       (root.innerText.includes('주차 유료') && !root.querySelector('.charger-more').open))throw Error('more chargers');
  }
};
