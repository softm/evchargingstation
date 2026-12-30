// Independently recorded public unit-price facts, KRW/kWh. No portal imports.
// A reference is never a licence for a feed or evidence of a site-specific price.
// [inclusive kW, exclusive kW, member, guest]; null is unknown, never zero.
export const reviewedOn = '2026-12-29';
export const chargeV = Object.freeze({
  member:Object.freeze({outlet:259,slow:295,medium:307,fast50:325,fast100:345,ultra:345}),
  nonmember:470, source:'https://www.gschargev.co.kr/pricing.html',
});
const ac = (member,guest) => [0,30,member,guest];
const dc = (member,guest) => [50,Infinity,member,guest];
const exact = (kw,member,guest) => [kw,kw,member,guest];
const fact = (names,source,note,bands,extra={}) =>
  ({names,source,note,bands,use:'public_fact',...extra});
const hold = (names,source,note,use='unresolved') => ({names,source,note,use,bands:[]});
const g = chargeV.member, v = chargeV.nonmember;

export const tariffs = {
  ME:{names:['기후에너지환경부','기후부','환경부'],use:'public_schedule',from:'2026-08-01',
    source:'https://ev.or.kr/nportal/board/generalView.do?ARTC_ID=24873&boardType=notice',
    note:'기후부 회원카드',bands:[]}, // prices from the existing public fees.json
  PI:fact(['GS차지비','차지비','지에스차지비'],chargeV.source,'최소 정격 기준 · 서울시 지원사업 제외',[
    ac(g.slow,v),[30,50,g.medium,v],[50,100,g.fast50,v],[100,200,g.fast100,v],[200,Infinity,g.ultra,v]
  ],{from:'2026-08-01',commonGuest:true}),
  EV:fact(['에버온'],'https://everon.co.kr/pricing','베이직 기준 · 스마트·시간 할인 제외',
    [[0,Infinity,296,380]],{flat:true}),
  LU:fact(['LG유플러스볼트업','엘지유플러스볼트업','엘지유플러스','LG유플러스'],
    'https://voltup.kr/faq','일반 회원 · 아파트 급속 행사 제외',[ac(295,null),dc(350,null)]),
  ST:fact(['SK일렉링크'],'https://skelectlink.co.kr/membership/charge','일반 생활권 · 구독 제외',
    [ac(295,590),exact(30,295,590),dc(391,590)],{excludeHighway:true,commonGuest:true}),
  HM:fact(['휴맥스이브이','HUMAXEV'],'https://humaxmobility.com/global/faq/','투루차저 기본 단가',
    [exact(7,280,480),exact(50,320,480),exact(100,340,480)]),
  CV:fact(['채비'],'https://chaevi.com/kr/service/price.php','일반 회원 · 휴게소·구독 제외',
    [ac(289,590),[30,50,315,590],[50,100,410,590],[100,Infinity,430,590]],{excludeHighway:true,commonGuest:true}),
  HY:fact(['현대엔지니어링'],'https://www.e-pit.co.kr/e-pit/traffic-guide','E-pit 일반 · 미출차 수수료 제외',
    [[0,50,290,400],[50,200,350,500],[200,Infinity,390,500]]),
  NT:fact(['NICE인프라','한국전자금융'],'https://www.nicecharger.co.kr/pages/info/pay.jsp',
    '나이스차저 일반 단가 · 개별 계약 제외',[ac(295,null),[50,100,320,null],[100,Infinity,350,null]]),
  SF:fact(['스타코프','스타코프스타코프'],'https://www.starkoff.co.kr/price','AC 표준형 · 3.5 kW 콘센트형 구분',
    [exact(3.5,260,null),exact(7,294,370),exact(11,294,370)]),
  PC:fact(['아이파킹','파킹클라우드'],'https://www.iparkingev.co.kr/kr/service/price.php',
    '비회원 결제 지원 모델에 한함',[ac(299,400),exact(50,345,450),exact(100,345,450)]),
  BN:fact(['블루네트웍스'],'https://kblue.co.kr/home/sub.php?menukey=486','회원 구분 없는 기본 단가',
    [ac(324.4,324.4),dc(347.2,347.2)]),
  GS:fact(['GS칼텍스'],'https://www.gscev.com/kr/information/','GS칼텍스 직접 결제',
    [[0,Infinity,347,448]],{flat:true}),
  ER:fact(['위브이'],'https://www.wev-charger.com/en/wev/service/fee','7 kW 아파트 회원가는 현장별 상이',
    [exact(30,280,480),exact(50,320,480),exact(100,320,480),exact(200,340,480)]),
  PK:fact(['펌프킨'],'https://www.e-bab.com/ebab-service/charge-fee/','eBAB 일반 충전 · 버스 전용 제외',
    [[7,100,324.4,400],[100,Infinity,347.2,400]]),
  PW:hold(['파워큐브','파워큐브코리아','파워큐브(SP)','파워큐브코리아(SP)'],
    'https://www.powercube.co.kr/noticedetail.php?idx=14229','계약 전압·시간대별 요금','variable'),
  KL:hold(['클린일렉스'],'https://www.klinelex.com/default/sub/charging/page01.php','브랜드·시간대별 요금','variable'),
  TE:hold(['테슬라코리아'],'https://www.tesla.com/ko_kr/support/charging/supercharging','지점·시간대별 요금','variable'),
  PL:hold(['플러그링크'],'https://pluglink.kr/charge','공식 요금표에서 확인','permission'),
  HE:hold(['한국전기차충전서비스'],'https://tweb.happecharger.com/happecharger/membership','공식 요금표에서 확인','permission'),
  EC:hold(['이지차저'],'https://www.ezcharger.co.kr/32','공식 요금표에서 확인','permission'),
  TS:hold(['태성콘텍'],'https://www.tscontech.com/kr/index.html','공시 출처 간 단가 차이'),
  RE:hold(['레드이엔지'],'https://redeng.cafe24.com/?page_id=4688','공시 출처 간 단가 차이'),
  BE:fact(['브라이트에너지파트너스'],'https://www.watercharging.com/charging-fee',
    '워터 회원 · 지점별 비회원가 확인 필요',[ac(295,null),dc(347,null)]),
  EP:hold(['이카플러그'],'https://evrang.co.kr/','공시 출처 간 단가 차이'),
  BT:hold(['보타리에너지'],'https://www.botari.co.kr/Notice/?bmode=view&idx=16060144','2023년 안내 · 현행 여부 미확인'),
  SG:hold(['SK시그넷'],'https://servicem.sksignet.com/mobile/vocPage/boardDetail?searchId=47','휴게소별 계약 구분 필요'),
  EL:hold(['엔라이튼'],'https://support.enlighten.kr/hc/ko/articles/12733591784729','2022년 안내 · 현행 여부 미확인'),
  CO:hold(['한전KDN'],'https://www.data.go.kr/data/15163630/fileData.do','요금 스케줄과 기기 연결 미확인','open_unmapped'),
};

const normalize = name => String(name ?? '').replace(/주식회사|㈜|\(주\)|\s/g,'').toUpperCase();
export function tariffFor(station,catalog) {
  const key = station.operatorId;
  if (!Object.hasOwn(tariffs,key)) return null;
  const book = tariffs[key];
  if (!book.names.some(name => normalize(station.operatorName) === normalize(name))) return null;
  const update = catalog?.standards instanceof Map && catalog.standards.get(key);
  return update && book.use === 'public_fact' ? {...book,...update} : book;
}
