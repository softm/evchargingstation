// Injected only in the local PR browser. No network, map key or actual charging session.
const fixtureStation = {
  id:'ZZ000001', name:'시험 충전소', operatorId:'ZZ', operatorName:'시험 사업자',
  address:'경기도 안양시', regionCode:'41', lat:37.39, lng:126.96, restricted:true,
  chargers:Array.from({length:9}, (_,i)=>({
    id:String(i+1).padStart(2,'0'), type:i?'02':'04', outputKw:i?7:50,
    status:'2', observedAt:i===1?null:'2000-01-01T00:00:00Z', location:'지하 1층'
  }))
};
window.detailFixture = {
  root:'#detailContent', scroller:()=>$('stationDialog').closest('.hn-content'),
  badge:'.visit-checks > span', target:'.charger-more > summary',
  expected:[['.visit-checks','이용 대상 제한'],['.charger-status','확인 지연'],
    ['.charger-status','현재 확인 필요'],['.tariff-unavailable','회원·비회원 요금 미확인'],
    ['.public-card-rates','기후부 회원카드 기준']],
  async open(){
    state.fees=await (await fetch('./data/fees.json')).json();
    state.region='41';
    state.activeCodes=['41'];
    state.regions.set('41',{regionCode:'41',stations:[fixtureStation]});
    await selectStation(fixtureStation.id);
  },
  prepare(){
    if(document.querySelectorAll('#ev-units > article').length!==5)throw Error('first five');
    document.querySelector(this.target).click();
  },
  refresh(){renderDetails({...fixtureStation,parkingFree:false});},
  verify(root){
    if(root.querySelectorAll('.rate-tiers > div').length!==5 ||
       root.querySelectorAll('.rate-tiers .has-output').length!==2 ||
       root.querySelector('.charger-prices'))throw Error('reference and operator prices mixed');
    if(root.querySelectorAll('.charger-more article').length!==4 ||
       (root.innerText.includes('주차 유료') && !root.querySelector('.charger-more').open))throw Error('more chargers');
  }
};
