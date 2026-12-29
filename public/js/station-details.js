// SOFTM-DETAIL-GUIDE 날짜:20261021 : 공식 지도 상세의 정보 구조를 참고한 쉬운 안내.
import { chargerState, chargerSpeed, chargerMatches, summarizeStation, typeInfo } from './domain.js';
import { chargerFee, feeLabel, CHARGEV_STANDARD, isChargeV, chargeVPrices } from './fees.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export const OUTPUT_TIERS = Object.freeze([
  {key:'slow',name:'완속',range:'30 kW 미만',kw:7},
  {key:'medium',name:'중속',range:'30~49 kW',kw:30},
  {key:'fast50',name:'급속',range:'50~99 kW',kw:50},
  {key:'fast100',name:'급속+',range:'100~199 kW',kw:100},
  {key:'ultra',name:'초급속',range:'200 kW 이상',kw:200},
]);

export function stationStatusCounts(station, region, now = Date.now(), threshold = 600) {
  const counts = {available:0,charging:0,unavailable:0,unknown:0,total:0};
  for (const charger of station.chargers || []) {
    const check = chargerState(charger, region, now, threshold);
    const key = !check.fresh ? 'unknown' : check.code === '2' ? 'available' : check.code === '3' ? 'charging'
      : ['4','5','6'].includes(check.code) ? 'unavailable' : 'unknown';
    counts[key]++;
    counts.total++;
  }
  return counts;
}

export function floorLabel(charger = {}) {
  const raw = String(charger.floorNumber ?? '').trim();
  const type = String(charger.floorType ?? '').trim().toUpperCase();
  if (!raw) return type === 'B' ? '지하 · 층수 미확인' : type === 'F' ? '지상 · 층수 미확인' : '';
  const basement = /^(?:B|지하)\s*(\d+)(?:층)?$/i.exec(raw) || /^-(\d+)$/.exec(raw);
  if (basement && Number(basement[1]) > 0) return `지하 ${Number(basement[1])}층`;
  const above = /^(?:F|지상)\s*(\d+)(?:층)?$/i.exec(raw);
  if (above && Number(above[1]) > 0) return `지상 ${Number(above[1])}층`;
  if (/^\d+(?:층)?$/.test(raw)) {
    const n = Number(raw.replace('층',''));
    if (n > 0) return type === 'B' ? `지하 ${n}층` : type === 'F' ? `지상 ${n}층` : `${n}층 · 지상/지하 미확인`;
  }
  return `층수 원문: ${raw}${type && !['F','B'].includes(type) ? ` (구분 ${type})` : ''}`;
}

export function stationFloors(station) {
  const floors = [...new Set((station.chargers || []).map(floorLabel).filter(Boolean))];
  if (floors.length) return floors.join(' · ');
  return station.floorNumbers ? `층수 원문: ${station.floorNumbers}` : '설치 층수 미확인';
}

export function chargerLocation(station, charger) {
  // Station-level locations can combine several different charger positions.
  // Never assign that combined text to an individual charger as an exact position.
  const own = String(charger.location || '').trim();
  const shared = String(station.location || '').trim();
  const location = own || (!shared.includes(' / ') ? shared : '');
  const floor = floorLabel(charger);
  return [...new Set([location, String(charger.detailAddress || '').trim(), floor].filter(Boolean))].join(' · ') || '충전기별 위치 미확인';
}

const hasChargerFilter = filters => Boolean(filters?.connector || filters?.speed || Number(filters?.minPower) > 0 || filters?.available);

export function statusSummaryHTML(station, region, {now = Date.now(), threshold = 600, filters = {}, liveStatus = null, formatTime = value => new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} = {}) {
  const c = stationStatusCounts(station, region, now, threshold);
  if (!c.total) return '<p class="detail-status-lead unknown"><strong>등록된 충전기 정보가 없어요</strong></p>';
  const filtered = hasChargerFilter(filters);
  const {maxPower}=summarizeStation(station,region,filters,now,threshold);
  // Availability is a result, not evidence that incompatible equipment is absent.
  // Keep unknown compatible chargers in this message even with the waiting filter on.
  const selected = filtered ? stationStatusCounts({chargers:(station.chargers || []).filter(charger => chargerMatches(charger,{...filters,available:false},region,now,threshold))},region,now,threshold) : c;
  const message = !selected.total ? '선택한 커넥터·출력에 맞는 충전기가 없어요'
    : selected.unknown === selected.total ? '현재 충전 상태를 확인할 수 없어요'
    : selected.available ? `최근 확인된 대기 충전기 ${selected.available}기`
    : selected.unknown ? '확인된 상태에서 대기 충전기가 없어요' : '최근 확인된 대기 충전기가 없어요';
  const items = [['available','충전 대기'],['charging','충전 중'],['unavailable','중지·점검·예약'],['unknown','확인 필요']];
  const confirmations = (station.chargers || []).map(charger => chargerState(charger,region,now,threshold).confirmedAt).filter(value => value !== null);
  const latest = confirmations.length ? Math.max(...confirmations) : null;
  const minutes = latest === null ? null : Math.max(0,Math.floor((now - latest) / 60000));
  const age = minutes === null ? '시각 미제공' : minutes < 1 ? '방금 확인' : minutes < 60 ? `${minutes}분 전 확인` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분 전 확인`;
  return `<div class="detail-status-lead ${selected.available ? 'available' : 'unknown'}"><span>${filtered ? `커넥터·출력 조건 일치 ${selected.total}기 / 전체 ${c.total}기` : `충전소 전체 ${c.total}기 기준`}${filters.available && !selected.available ? ` · 충전 대기 필터 일치 0기` : ''}</span><strong>${message}</strong>${selected.unknown ? `<small>${selected.total}기 중 ${selected.unknown}기는 현재 상태를 다시 확인해 주세요.</small>` : ''}</div>
    ${maxPower ? `<p class="detail-status-scope">${filtered?'조건 일치':'전체'} 최대 출력 ${maxPower} kW</p>` : ''}
    ${selected.total !== c.total ? `<p class="detail-status-scope">충전소 전체 ${c.total}기 · 검색 조건 밖 충전기도 포함</p>` : ''}
    <div class="detail-status-grid" aria-label="충전소 전체 충전기 상태 요약">${items.map(([key,label]) => `<div class="detail-status ${key}${c[key] === 0 ? ' is-zero' : ''}"><span>${label}</span><strong>${c[key]}<small>기</small></strong></div>`).join('')}</div>
    <div class="detail-status-update"><p><span class="detail-confirmed">가장 최근 상태 확인 <strong>${latest === null ? '시각 미제공' : esc(formatTime(latest,true))}</strong></span>${latest === null ? '' : age}${latest !== null && now - latest > threshold * 1000 ? ' · 상태 수집 지연' : ''}</p><button class="button" type="button" data-action="refresh-status"${liveStatus?.pending ? ' disabled aria-busy="true"' : ''}>${liveStatus ? liveStatus.pending ? '충전 상태 확인 중…' : '충전 상태 다시 확인' : '게시된 최신 자료 확인'}</button></div>
    ${liveStatus ? `<p class="detail-explanation" role="status"><span data-hn-badge="${liveStatus.error ? 'caution' : 'info'}">${esc(liveStatus.pending ? '상태 확인 중' : liveStatus.error || (liveStatus.data?.scheduled ? '정기 수집 자료' : liveStatus.data ? '직접 조회' : '조회 준비 중'))}</span></p>` : ''}`;
}

export function stationFeeCoverage(catalog, station, {demo = false} = {}) {
  const chargers = station.chargers || [];
  const count = membership => demo ? 0 : chargers.filter(charger => chargerFee(catalog,station,charger,membership)).length;
  return {total:chargers.length, member:count('member'), nonmember:count('nonmember')};
}

function priceHTML(quote, label) {
  return `<div><dt>${label}</dt><dd>${quote ? `<strong>${esc(feeLabel(quote))}</strong><small>${quote.basis === 'official_tier' ? '공표 요금' : '공시 범위'}</small>` : '<span class="price-unknown">미확인</span>'}</dd></div>`;
}

function chargeVPriceHTML(item) {
  if (!item) return '<p class="charger-fee-missing">충전기 정보 대조 필요 · 적용가 미확인</p>';
  const {applied,band,locationMismatch} = item;
  const standard = CHARGEV_STANDARD.member[band];
  const source = applied ? `<a class="official-fee" href="${esc(applied.source)}" target="_blank" rel="noopener noreferrer">운영사 확인 · ${esc(applied.checkedAt.slice(0,10))} UTC</a>` : '';
  const cell = (label, value) => `<div><dt>${label}</dt><dd>${value == null ? '미확인' : esc(feeLabel({min:value,max:value}))}</dd></div>`;
  return `${locationMismatch ? '<span data-hn-badge="caution">설치 위치 재확인</span>' : ''}
    ${applied ? `<strong>직접 결제 적용가</strong><dl class="charger-prices" aria-label="직접 결제 적용가">${cell('회원',applied.member)}${cell('비회원',applied.nonmember)}</dl>${source}`
      : '<p class="charger-fee-missing">적용가 미확인</p>'}
    <p class="charger-standard">표준요금 · 회원 ${standard}원 · 비회원 ${CHARGEV_STANDARD.nonmember}원/kWh</p>`;
}

export function chargerRowsHTML(station, region, catalog, {now = Date.now(), threshold = 600, demo = false, filters = {}, formatTime = value => value || '미확인'} = {}) {
  const time = value => esc(formatTime(value, true));
  const chargeV = !demo && (isChargeV(station) || station.id === 'PI313875') ? chargeVPrices(catalog,station,now) : null;
  const coverage = chargeV ? null : stationFeeCoverage(catalog,station,{demo});
  const hasStationPrices = coverage?.member || coverage?.nonmember;
  const rows = (station.chargers || []).map(charger => {
    const check = chargerState(charger, region, now, threshold);
    const connector = typeInfo(charger.type);
    const tier = OUTPUT_TIERS.find(item => item.key === chargerSpeed(charger));
    const member = demo || chargeV ? null : chargerFee(catalog, station, charger, 'member');
    const guest = demo || chargeV ? null : chargerFee(catalog, station, charger, 'nonmember');
    const tone = !check.fresh || !['2','3','4','5','6'].includes(check.code) ? 'unknown'
      : check.available ? 'available' : check.code === '3' ? 'charging' : 'unavailable';
    const technical = [charger.manufacturer ? `제조사 ${charger.manufacturer}` : '',
      charger.installationYear ? `${charger.installationYear}년 설치` : '',
      charger.method ? `충전방식 ${charger.method}` : '', charger.powerType ? `전원 ${charger.powerType}` : ''].filter(Boolean);
    const currentStart = check.fresh && check.code === '3' && Number.isFinite(Date.parse(charger.currentStartedAt)) && Date.parse(charger.currentStartedAt) <= now;
    return `<article class="charger-detail" data-hn-card aria-label="${esc(charger.id)}번 충전기">
      <div class="charger-detail-heading"><h4>${esc(charger.id)}번 충전기</h4><span class="charger-status ${tone}" data-hn-badge>${esc(check.label)}</span></div>
      ${hasChargerFilter(filters) ? `<p class="charger-filter-match${chargerMatches(charger,filters,region,now,threshold) ? ' matches' : ''}">${chargerMatches(charger,filters,region,now,threshold) ? '현재 충전기 조건 일치' : '현재 충전기 조건 밖'}</p>` : ''}
      <p class="charger-connector">${esc(connector.name)}${connector.busOnly ? '<b class="bus-only">버스 전용</b>' : ''}</p>
      <div class="charger-spec"><strong>${tier ? `${tier.name} · ${esc(charger.outputKw)} kW` : '출력 미확인'}</strong>${tier ? `<span>${tier.range}</span>` : ''}</div>
      <p class="charger-position">설치 위치 <strong>${esc(chargerLocation(station, charger))}</strong></p>
      ${chargeV ? chargeVPriceHTML(chargeV.get(charger.id)) : member || guest ? `<dl class="charger-prices" aria-label="${esc(charger.id)}번 충전기 요금">${priceHTML(member,'회원')}${priceHTML(guest,'비회원')}</dl>` : hasStationPrices ? '<p class="charger-fee-missing">요금 자료 미확인</p>' : ''}
      <p class="charger-confirmed">상태 확인 <time>${check.confirmedAt !== null ? time(check.confirmedAt) : '시각 미제공'}</time>${!check.fresh ? `<br><span>마지막 보고: ${esc(check.sourceLabel)} · 현재 상태는 재확인 필요</span>` : ''}</p>
      <details class="charger-technical" data-detail-section="charger-${esc(charger.id)}"><summary>충전기 상세 기록</summary>
        ${technical.length ? `<p>${esc(technical.join(' · '))}</p>` : ''}<dl><dt>상태 변경 시각</dt><dd>${time(charger.statusChangedAt)}</dd>
        ${currentStart ? `<dt>현재 충전 시작</dt><dd>${time(charger.currentStartedAt)}</dd>` : ''}
        <dt>마지막 충전 시작</dt><dd>${time(charger.lastStartedAt)}</dd><dt>마지막 충전 종료</dt><dd>${time(charger.lastEndedAt)}</dd></dl>
        </details>
    </article>`;
  });
  if (!rows.length) return '<p class="detail-explanation">등록된 충전기 정보가 없습니다.</p>';
  const limit = 5;
  if (rows.length <= limit) return rows.join('');
  return rows.slice(0,limit).join('') + `<details class="charger-more" data-detail-section="more-chargers">
    <summary><span>더보기 (${rows.length-limit})</span><span>접기</span></summary>${rows.slice(limit).join('')}</details>`;
}

// A power match says nothing about a private operator's contract or payment method.
export function publicCardRatesHTML(catalog, station, {demo = false} = {}) {
  if (demo || !Array.isArray(catalog?.operators)) return '';
  const tiers = OUTPUT_TIERS.map(tier => ({...tier, quote:chargerFee(catalog,{operatorId:'ME'},{outputKw:tier.kw})}));
  if (!tiers.every(({quote}) => quote?.basis === 'official_tier' && quote.min === quote.max)) return '';
  const installed = new Set((station.chargers || []).map(chargerSpeed));
  return `<section class="public-card-rates" aria-label="기후에너지환경부 회원카드 참고 단가">
    <h4>기후부 회원카드 기준 <small>원/kWh</small></h4>
    <div class="rate-tiers">${tiers.map(tier => `<div${installed.has(tier.key) ? ' class="has-output"' : ''}>
      <span>${tier.name}</span><strong>${tier.quote.min.toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:2})}</strong>
      <small>${tier.range}</small>${installed.has(tier.key) ? '<b>설치 출력</b>' : ''}</div>`).join('')}</div>
    <p>기후부 공공충전기·제휴 로밍 기준 · 현장 결제가는 다를 수 있어요.</p></section>`;
}

// GS ChargeV publishes a separate schedule for Seoul-supported sites and prices
// per connector. Never infer a station quote from its plant rating or address.
function chargeVStandard(station) {
  if (!isChargeV(station)) return '';
  const {member,nonmember,source} = CHARGEV_STANDARD;
  const tiers = [{key:'outlet',name:'과금형',range:'3 kW'}, ...OUTPUT_TIERS];
  const installed = new Set((station.chargers || []).map(charger => charger.outputKw === 3 ? 'outlet' : chargerSpeed(charger)));
  return `<section class="chargev-standard">
    <h4>GS차지비 표준요금 <small>원/kWh</small></h4>
    <table><thead><tr><th scope="col">커넥터 출력</th><th scope="col">회원</th><th scope="col">비회원</th></tr></thead>
      <tbody>${tiers.map(t => `<tr${installed.has(t.key) ? ' class="has-output"' : ''}>
        <th scope="row">${t.name}<small>${t.range}</small></th>
        <td>${member[t.key]}</td><td>${nonmember}</td></tr>`).join('')}</tbody>
    </table>
    <small>커넥터당 최소 정격 기준 · 서울시 지원사업·할인 등 예외</small>
    <a class="official-fee" href="${source}" target="_blank" rel="noopener noreferrer">GS차지비 요금표 · 2026.08.01 기준 ↗</a>
  </section>`;
}

export function tariffGuideHTML(catalog, station, {demo = false, now = Date.now()} = {}) {
  if (demo) return '';
  const standard = chargeVStandard(station);
  if (standard) {
    const applied = [...chargeVPrices(catalog,station,now).values()].filter(item => item.applied);
    const label = applied.length ? `적용가 확인 · 회원 ${applied.filter(i=>i.applied.member !== null).length}기 · 비회원 ${applied.filter(i=>i.applied.nonmember !== null).length}기` : '충전기별 적용 요금 미확인';
    return standard + `<p class="charger-fee-missing">${label}</p>`;
  }
  if (station.id === 'PI313875') return '<p class="charger-fee-missing">운영사 대조 필요 · 적용가 미확인</p>';
  const coverage = stationFeeCoverage(catalog,station);
  const hasPrices = coverage.member || coverage.nonmember;
  const operator = catalog?.operators?.find(item => item.operatorId === String(station.operatorId).toUpperCase());
  const source = catalog?.mode === 'licensed_publisher' ? 'https://chargeinfo.ksga.org/front/fee/feeTable'
    : 'https://ev.or.kr/nportal/evcarInfo/initEvcarChargePriceV2.do';
  const label = hasPrices ? `충전기 ${coverage.total}기 중 회원 요금 ${coverage.member}기 · 비회원 요금 ${coverage.nonmember}기`
    : '회원·비회원 요금 미확인';
  return `<div class="tariff-guidance${hasPrices ? '' : ' tariff-unavailable'}">
    <strong>${esc(station.operatorName || '운영사 미확인')} · ${label}</strong>
    ${hasPrices ? `<p>공시 참고가 · 실시간 결제단가 미제공 · 갱신일 ${esc(operator?.updatedAt || '미확인')}</p>` : ''}
    <a class="official-fee" href="${source}" target="_blank" rel="noopener noreferrer">사업자별 요금·로밍 확인 ↗</a></div>`;
}
