import {tariffFor} from './tariff-book.js';
export {chargeV as CHARGEV_STANDARD} from './tariff-book.js';
/** Published tariff guidance, not a quote of a final checkout amount. */
export function chargerFee(catalog, station, charger, membership = 'member') {
  if (!catalog || !Array.isArray(catalog.operators) || !station?.operatorId || !charger) return null;
  if (!['member', 'nonmember'].includes(membership)) return null;
  const operators = catalog.operators.filter(item => item?.operatorId === String(station.operatorId).toUpperCase());
  if (operators.length !== 1 || !Array.isArray(operators[0].rates)) return null;
  const operator = operators[0];
  const kw = Number(charger.outputKw);
  if (!operator || !Number.isFinite(kw) || kw <= 0) return null;
  const rates = (operator.rates || []).filter(rate => {
    if (rate?.membership !== membership || !isPrice(rate.minPrice) || !isPrice(rate.maxPrice) || rate.maxPrice < rate.minPrice) return false;
    if (rate.minKw !== undefined && rate.minKw !== null) {
      return kw >= rate.minKw && (rate.maxKwExclusive === null || rate.maxKwExclusive === undefined || kw < rate.maxKwExclusive);
    }
    // Publisher averages may only identify fast/slow, never assign 30-49kW by guess.
    return kw < 30 ? rate.kind === 'slow' : kw >= 50 ? rate.kind === 'fast' : false;
  });
  if (!rates.length) return null;
  return {
    min: Math.min(...rates.map(rate => rate.minPrice)),
    max: Math.max(...rates.map(rate => rate.maxPrice)),
    name: operator.name,
    updatedAt: operator.updatedAt || null,
    source: catalog.source?.url || null,
    basis: rates.length === 1 && rates[0].basis === 'official_output_tier' ? 'official_tier' : 'published_tariff_range',
  };
}

export function summarizeFees(catalog, station, membership = 'member') {
  const quotes = (station?.chargers || []).map(charger => chargerFee(catalog, station, charger, membership)).filter(Boolean);
  if (!quotes.length) return null;
  return { ...quotes[0], min: Math.min(...quotes.map(q => q.min)), max: Math.max(...quotes.map(q => q.max)),
    matchedChargers: quotes.length, totalChargers: (station.chargers || []).length };
}

export function feeLabel(fee) {
  if (!fee) return '요금 정보 미확인';
  const format = value => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const value = fee.min === fee.max ? format(fee.min) : `${format(fee.min)}~${format(fee.max)}`;
  return `${value}원/kWh`;
}

const FACILITY_TYPES = Object.freeze({
  A0: '공공시설', B0: '주차시설', C0: '휴게시설', D0: '관광시설', E0: '상업시설',
  F0: '차량정비시설', G0: '기타시설', H0: '공동주택시설', I0: '근린생활시설',
  J0: '교육문화시설',
});
export function facilityName(station) {
  const kind = String(station?.facilityKind || '').toUpperCase();
  if (!kind) return '시설 구분 미확인';
  return FACILITY_TYPES[kind] || `시설 코드 ${kind}`;
}

/** KECO EvCharger OpenAPI facility detail codes; unknown new codes stay visible. */
const FACILITY_DETAILS = Object.freeze({
  A001:'관공서', A002:'주민센터', A003:'공공기관', A004:'지자체시설',
  B001:'공영주차장', B002:'공원주차장', B003:'환승주차장', B004:'일반주차장',
  C001:'고속도로 휴게소', C002:'지방도로 휴게소', C003:'쉼터',
  D001:'공원', D002:'전시관', D003:'민속마을', D004:'생태공원', D005:'홍보관', D006:'관광안내소', D007:'관광지', D008:'박물관', D009:'유적지',
  E001:'마트·쇼핑몰', E002:'백화점', E003:'숙박시설', E004:'골프장', E005:'카페', E006:'음식점', E007:'주유소', E008:'영화관',
  F001:'서비스센터', F002:'정비소',
  G001:'군부대', G002:'야영장', G003:'공중전화부스', G004:'기타', G005:'오피스텔', G006:'단독주택',
  H001:'아파트', H002:'빌라', H003:'사업장·사옥', H004:'기숙사', H005:'연립주택',
  I001:'병원', I002:'종교시설', I003:'보건소', I004:'경찰서', I005:'도서관', I006:'복지관', I007:'수련원', I008:'금융기관',
  J001:'학교', J002:'교육원', J003:'학원', J004:'공연장', J005:'관람장', J006:'동식물원', J007:'경기장',
});
export function facilityDetailName(station) {
  const code = String(station?.facilityDetailCode || '').toUpperCase();
  if (!code) return '';
  return FACILITY_DETAILS[code] || `상세 코드 ${code}`;
}

export function isChargeV(station) {
  const name = String(station.operatorName || '').replace(/\s+|㈜|\(주\)/g,'').toUpperCase();
  return name === 'GS차지비' || name === '지에스차지비';
}

// Reviewed KECO inventory, not the "no" column of the portal. See docs/CHARGER-FEES.md.
const ac = Object.freeze({type:'02',kw:7,band:'slow',location:'지상층 F1 10번기둥'});
const beomgye = new Map([
  ['01',ac], ['02',ac], ['03',ac], ['04',ac], ['05',ac], ['06',ac], ['07',ac], ['08',ac],
  ['09',{type:'04',kw:50,band:'fast50',location:'지상주차장 1층'}],
]);

const validTime = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s.replace('Z','.000Z');

function unitSource(source) {
  if (typeof source !== 'string') return false;
  try {
    const url = new URL(source);
    return url.origin === 'https://www.gschargev.co.kr' && source === url.origin + url.pathname &&
      /^\/[a-zA-Z0-9_./-]+$/.test(url.pathname) && !['/pricing.html','/mobile/mobile_cost_notice'].includes(url.pathname);
  } catch { return false; }
}

// Build one index per detail render. Missing prices never fall back to a standard rate.
export function chargeVPrices(catalog, station, now = Date.now()) {
  const result = new Map();
  if (station.id !== 'PI313875' || station.operatorId !== 'PI' || !isChargeV(station) ||
      station.regionCode !== '41' || station.address !== '경기도 안양시 동안구 시민대로109번길 29' ||
      station.summaryOnly || !Array.isArray(station.chargers)) return result;

  const ids = new Map();
  for (const c of station.chargers) ids.set(String(c.id), (ids.get(String(c.id)) || 0) + 1);
  const rates = catalog?.schemaVersion === 1 && catalog.currency === 'KRW' && catalog.unit === 'kWh' && Array.isArray(catalog.chargerRates)
    ? catalog.chargerRates.filter(r => r?.stationId === station.id && r.operatorId === station.operatorId) : [];
  for (const c of station.chargers) {
    const spec = beomgye.get(c.id);
    if (!spec || ids.get(c.id) !== 1 || c.method !== '단독' || c.type !== spec.type || c.outputKw !== spec.kw) continue;
    const item = {band:spec.band, locationMismatch:c.location !== spec.location, applied:null};
    result.set(c.id,item);
    if (item.locationMismatch || station.restricted !== false || station.restrictionReason || station.note) continue;
    const matches = rates.filter(r => r.chargerId === c.id);
    if (matches.length !== 1) continue;
    const rate = matches[0];
    // Only the operator's approved unit publication, never an operator average or a roaming quote.
    if (rate.basis !== 'operator_unit' || rate.reuseApproved !== true || rate.plan !== 'direct' ||
        rate.type !== c.type || rate.outputKw !== c.outputKw || rate.method !== c.method ||
        !unitSource(rate.source)) continue;
    if (!validTime(rate.validFrom) || !validTime(rate.validUntil) || !validTime(rate.checkedAt) ||
        !(Date.parse(rate.checkedAt) <= now && Date.parse(rate.validFrom) <= now && now < Date.parse(rate.validUntil))) continue;
    if (rate.exception === true) item.exception = true;
    if (rate.exception !== false) continue;
    const member = isPrice(rate.member) ? rate.member : null;
    const nonmember = isPrice(rate.nonmember) ? rate.nonmember : null;
    if (member !== null || nonmember !== null) item.applied = {member, nonmember, source:rate.source, checkedAt:rate.checkedAt};
  }
  return result;
}

// Unit verification and operator schedules have independent trust boundaries.
// One result per physical charger. A guest amount never fills a member gap.
const unknown = reason => ({badge:'미확인',reason});
const separate = reason => ({badge:'별도',reason});
const formatDay = time => new Date(time + 9 * 3600000).toISOString().slice(0,10);
function isPrice(n) { return Number.isFinite(n) && n > 0; }
const idOK = id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);

function standardQuote(book,station,charger,catalog,day) {
  const {operatorId:id,regionCode,facilityKind,facilityDetailCode} = station;
  const {type,method,outputKw:kw} = charger;
  if (book.use === 'variable') return separate(book.note);
  if (!['public_fact','public_schedule'].includes(book.use)) return unknown(book.use);
  if ((book.from && day < book.from) || (book.until && day >= book.until)) return unknown('기간');
  if (type === '11') return separate('버스 전용');
  if (!isPrice(kw) || !['01','02','03','04','05','06','07','08','09','10'].includes(type)) return unknown('출력·타입');
  const highway = facilityKind === 'C0' || facilityDetailCode === 'C001' || /고속도로|휴게소/.test(station.name);
  if (book.excludeHighway && highway) return separate('휴게소 요금');
  if (id === 'PI' && (regionCode === '11' || /^서울/.test(station.address))) return unknown('서울시 지원 여부');
  if (id === 'PI' && (!regionCode || kw <= 3)) return unknown('지원·과금형 확인');
  if (id === 'LU' && kw >= 50 && (facilityDetailCode === 'H001' || /아파트/.test(station.name))) return separate('아파트 급속 행사 확인');
  if (id === 'SF' && type !== '02') return unknown('AC 단자 확인');
  if (id === 'ER' && kw === 7) return separate('단지별 요금');
  if (id === 'HY' && /해피차저/.test(station.name)) return separate('제휴 요금');
  // A missing charging mode can only be immaterial for a genuine flat rate.
  if (!['단독','동시'].includes(method) && !(book.flat && (method == null || method === '')))
    return unknown('커넥터 출력');
  const multi = ['03','05','06','10'].includes(type);
  if (!book.flat && ((type === '02' && kw >= 50) || (kw < 30 && !['02','07','08'].includes(type))))
    return unknown('커넥터');
  if (!book.flat && (method === '동시' || multi)) {
    // The ordinary ST and BN tariffs price the fast charger class as a whole.
    // Only single-standard units qualify. Never divide the plant rating by arm count.
    const dcClass = ['ST','BN'].includes(id) && type === '04' && kw >= 50;
    const acClass = id === 'ST' && type === '02' && kw <= 30;
    if (!dcClass && !acClass) {
      // Explicit common nonmember price, even where the member tier is unknowable.
      const guest = book.bands[0]?.[3];
      if (book.commonGuest && isPrice(guest) && book.bands.every(row=>row[3] === guest))
        return {badge:'표준',member:null,nonmember:guest};
      return unknown(method === '동시' ? '커넥터 출력' : '커넥터');
    }
  }
  if (id === 'ME') {
    if (catalog?.unit !== 'kWh' || catalog.currency !== 'KRW' || catalog.mode !== 'public_reference') return unknown('공공요금 출처');
    const quote = chargerFee(catalog,station,charger);
    if (quote?.basis !== 'official_tier' || !isPrice(quote.min) || quote.min !== quote.max) return unknown('공공요금');
    return {badge:'표준',member:quote.min,nonmember:null};
  }
  const bands = book.bands.filter(([lo,hi]) => lo === hi ? kw === lo : kw >= lo && kw < hi);
  if (bands.length !== 1) return unknown('구간');
  const [,,member,nonmember] = bands[0];
  if (![member,nonmember].some(isPrice)) return unknown('단가');
  return {badge:'표준',member:isPrice(member)?member:null,nonmember:isPrice(nonmember)?nonmember:null};
}

export function stationPrices(catalog,station,{now=Date.now(),demo=false}={}) {
  const chargers = station.chargers || [];
  const book = tariffFor(station,catalog);
  const skip = reason => chargers.map(()=>unknown(reason));
  if (demo || station.summaryOnly || !idOK(station.id) || !Number.isFinite(now)) return skip('설비');
  if (!book || (station.id === 'PI313875' && station.operatorId !== 'PI')) return skip('사업자');
  const day = formatDay(now);
  const verified = chargeVPrices(catalog,station,now);
  const seen = new Set(), duplicates = new Set();
  for (const c of chargers) {
    if (seen.has(c.id)) duplicates.add(c.id);
    seen.add(c.id);
  }
  const special = /별도\s*(?:계약|단가|요금)|(?:회원|계약|입주민|특별)\s*(?:단가|요금)|충전\s*(?:무료|할인)|무료\s*충전|프로모션|서울시\s*지원사업|충전\s*요금\s*[:：]?\s*\d/.test([station.note,station.restrictionReason,station.name].join(' '));
  return chargers.map(c=>{
    if (!idOK(c.id) || duplicates.has(c.id)) return unknown('중복·ID');
    const item = verified.get(c.id);
    if (station.id === 'PI313875' && !item) return unknown('범계 설비 불일치');
    if (special || item?.exception) return separate('현장 요금 확인');
    if (item?.applied) return {badge:'적용',...item.applied};
    const price = standardQuote(book,station,c,catalog,day);
    if (item?.locationMismatch) price.locationMismatch = true;
    return price;
  });
}
