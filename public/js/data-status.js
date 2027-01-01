import { publishedRates } from './tariff-refresh.js';
import { DataClient } from './data.js';
import { summarizeCollection, verifyRegionCounts, collectionAttemptStatus } from './data-status-model.js';
import { LiveStatusClient } from './live-status.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const client = new DataClient(window.EV_CONFIG || {});
const statusClient = new LiveStatusClient(window.EV_CONFIG || {});
const number = value => value === null || value === undefined ? '미확인' : Number(value).toLocaleString('ko-KR');
const bytes = value => value === null || value === undefined ? '미확인' : value < 1000 ? `${value} B` : value < 1e6 ? `${(value / 1000).toFixed(1)} KB` : `${(value / 1e6).toFixed(2)} MB`;
const time = value => !value || !Number.isFinite(Date.parse(value)) ? '미확인' : new Intl.DateTimeFormat('ko-KR', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value));
let currentManifest;

async function buildInfo() {
  try {
    const response = await fetch('./build-info.json', {cache:'no-store',signal:AbortSignal.timeout(10000)});
    return response.ok ? await response.json() : {};
  } catch { return {}; }
}

function render(manifest, build, fees, attempt, health) {
  const result = summarizeCollection(manifest);
  const warnings = (manifest.warnings || []).map(warning => `수집 알림: ${warning.code || 'UNKNOWN'}`);
  const latestAttempt = collectionAttemptStatus(manifest, attempt);
  const attemptLabel = latestAttempt.state === 'error' ? `실패 · ${latestAttempt.code === 'NETWORK_ERROR' ? '수집 API 통신 오류' : '원본 수집 오류'}`
    : latestAttempt.state === 'success' ? '성공'
    : latestAttempt.state === 'stale' ? '최신 기록 미확인 · 이전 기록 응답'
    : latestAttempt.state === 'invalid' ? '최신 기록 미확인 · 기록 검증 필요' : '기록 미등록';
  const attemptWarning = latestAttempt.state === 'error'
    ? `최근 원본 수집 시도 ${attemptLabel}. 이전 정상 자료와 원래 확인 시각을 유지합니다.`
    : latestAttempt.state === 'stale' ? '게시 기준보다 오래된 수집 시도 기록을 받았습니다. 최신 시도의 성공·실패는 확인되지 않았습니다. 현황 새로고침으로 확인해 주세요.'
    : latestAttempt.state === 'invalid' ? '수집 시도 기록의 형식 또는 시각을 확인할 수 없습니다. 게시 자료와는 별개입니다.' : null;
  const problems = [...result.problems, ...warnings, ...(attemptWarning ? [attemptWarning] : [])];
  const notice = $('loadStatus');
  notice.className = `notice${problems.length || (result.hasData && !result.statusFresh) ? ' warning' : ''}`;
  notice.textContent = !result.hasData ? '아직 게시된 수집 데이터가 없습니다.' : problems.length ? '수집된 데이터를 표시합니다. 아래 확인 항목을 살펴보세요.' : result.statusFresh ? '수집 결과가 게시되어 있습니다. 최근 상태 수집 범위를 확인했습니다.' : '수집 결과가 게시되어 있습니다. 충전기 상태 갱신이 오래되어 현재 상태는 확인이 필요합니다.';
  const cards = [['충전소', result.stationTotal, '곳'], ['충전기', result.chargerTotal, '기'], ['수집 지역', result.regionCount, '개'], ['집계 대조', result.problems.length ? '확인 필요' : result.hasData ? '일치' : '대기', '']];
  $('dataSummary').innerHTML = cards.map(([label,value,unit]) => `<div class="metric"><p>${label}</p><strong>${typeof value === 'number' ? number(value) : esc(value ?? '미확인')}</strong><small>${unit}</small></div>`).join('');
  const minute=health?.minute;
  const schedule=minute?.fresh&&health?.groupEnabled?'변경분 연동 중 · 시설 정보는 별도 수집':'Worker 저장소의 실행 이력 확인 · 예약 시각은 지연될 수 있음';
  if(minute?.last?.result==='failed')problems.push('변경분 수집 실패 · '+minute.last.error);
  if(minute?.fresh&&health?.groupEnabled&&!problems.length&&result.hasData){
    notice.className='notice';
    notice.textContent='전국 게시 자료와 변경분을 구분해 표시합니다. 그룹별 조회 시각은 화면에서 확인하세요.';
  }
  const details = [
    ['제공 방식', {snapshot:'수집 시점 스냅샷',live:'수집 서버 연결',unconfigured:'데이터 연결 준비',demo:'가상 예시'}[manifest.mode] || '미확인'],
    ['시설 전체 수집 완료', time(result.collectedAt)],
    ['결과 파일 생성', time(manifest.generatedAt)],
    ['상태 연속 수집 기준', time(manifest.statusCoverageAt)],
    ['충전기 상태 신선도', result.statusFresh ? '최근 수집 범위 확인 · 개별 충전기 상태는 상세에서 확인' : '현재 상태 재확인 필요'],
    ['예약 자동 수집', schedule],
    ['변경분 조회', health?.groupEnabled?'사용 가능':'기존 게시 자료와 직접 조회 사용'],
    ['변경분 연속 확인 범위', minute?.coverageAt?time(minute.coverageAt):'미연결'],
    ['변경분 최근 시도', minute?.last?time(new Date(minute.last.minute*60000).toISOString())+' · '+({ok:'성공',failed:'실패',running:'처리 중'}[minute.last.result]||'확인 필요')+' · '+(minute.last.error||'오류 기록 없음'):'이력 없음'],
    ['변경분 처리량', minute?.last?number(minute.last.changes)+'건 · 누락 '+number(minute.last.missed)+'건 · 당일 호출 '+number(minute.last.used)+'회':'미확인'],
    ['최근 원본 수집 시도', `${time(latestAttempt.attemptedAt)} · ${attemptLabel}`],
    ['화면 자동 확인', '1분마다 게시된 자료 확인 · 원본 수집 실행과 별개'],
    ['충전소 직접 상태 조회 서버', health?.ready ? '연결 · 선택한 충전소 직접 조회 가능' : health?.code === 'UNCONFIGURED' ? '서버 배포됨 · API 인증키 연결 필요' : health?.code === 'URL_UNCONFIGURED' ? '서버 주소 미등록' : health?.code === 'DAILY_LIMIT' ? 'API 일일 조회 한도 초과' : '직접 조회 불가 · 기존 게시 자료 유지'],
    ['직접 조회 방식', '전국 상태 지연 시 지도 중심에서 가까운 미확인 충전소를 5분 간격으로 최대 3곳씩 조회합니다. 상세 화면에서는 1분마다 확인하며 같은 충전소의 응답을 최대 2분간 공유합니다.'],
    ['직접 조회 최근 시도', health?.lastAttempt ? `${time(health.lastAttempt.attemptedAt)} · ${health.lastAttempt.status === 'success' ? `성공 · ${health.lastAttempt.chargerCount}기` : `실패 · ${health.lastAttempt.code || 'UNKNOWN'}`}` : '조회 기록 없음 · 서버 연결만으로 상태 확인 성공을 뜻하지 않음'],
    ['직접 조회 마지막 성공', time(health?.lastSuccess?.observedAt)],
    ['전국 검색 자료', manifest.searchIndex ? `${number(manifest.searchIndex.stationCount)}곳 · ${number(manifest.searchIndex.chargerCount)}기 · JSON.gz ${bytes(manifest.searchIndex.publishedBytes)}` : '아직 게시되지 않음'],
    ['사이트 배포', time(build.builtAt)],
    ['시간 기준', '한국 시간 (Asia/Seoul)'],
  ];
  $('collectionDetails').innerHTML = details.map(([label,value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join('');
  $('storageSummary').innerHTML = [['JSON 원본',bytes(result.original)],['게시 파일',bytes(result.published)],['전송 절감',result.saving === null ? '미확인' : `${result.saving.toFixed(1)}%`],['gzip 지역',`${number(manifest.regionStorage?.gzipRegions)} / ${number(result.regionCount)}`]].map(([label,value]) => `<p><span>${label}</span><strong>${esc(value)}</strong></p>`).join('');
  $('regionRows').innerHTML = manifest.regions.length ? manifest.regions.map((entry,index) => `<tr><td><a href="${location.pathname.endsWith('/new/data-status.html')?'./new/':'./'}?region=${encodeURIComponent(String(entry.code))}">${esc(entry.name)}</a></td><td>${number(entry.stationCount)}</td><td>${number(entry.chargerCount)}</td><td>${bytes(entry.originalBytes)}</td><td>${bytes(entry.compressedBytes)}</td><td>${entry.encoding === 'gzip' ? 'JSON.gz' : 'JSON'}</td><td><button type="button" data-region-index="${index}" aria-label="${esc(entry.name)} 파일 검사">파일 검사</button><span class="file-result" role="status">아직 검사하지 않음</span></td></tr>`).join('') : '<tr><td colspan="7">수집된 지역이 없습니다.</td></tr>';
  $('manifestLink').href = new URL('manifest.json', client.base).href;
  $('warningsPanel').hidden = !problems.length;
  $('warningsList').innerHTML = problems.map(problem => `<li>${esc(problem)}</li>`).join('');
  $('pageCheckedAt').textContent = `이 화면에서 결과를 읽은 시각: ${time(new Date().toISOString())}`;
  const rates = (fees?.operators || []).flatMap(operator => operator.rates || []);
  const day = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const active = publishedRates().operators.map(b=>fees?.standards?.get(b.id) || b)
    .filter(b=>b.from <= day && (!b.until || day < b.until));
  const latest = active.map(b=>b.reviewedOn).sort().at(-1);
  const source = fees?.operators?.length
    ? `<p>외부 요금 자료 ${number(fees.operators.length)}개 운영사 · 회원 ${number(rates.filter(r=>r.membership==='member').length)}건 · 비회원 ${number(rates.filter(r=>r.membership==='nonmember').length)}건</p>
      <p class="hint">${esc(fees.source?.name || '미확인')} · ${fees.collectedAt ? time(fees.collectedAt) : '수집 확인 시각 미등록'}</p>`
    : '<p>외부 요금 자료 미확인</p>';
  $('tariffSummary').innerHTML = `<p>표준요금표 <strong>${active.length}개 운영사</strong> · 최근 개별 검토 ${esc(latest || '미확인')}</p>
    ${source}<p class="hint">표준요금은 결제 참고용입니다. <a href="https://github.com/softm/evchargingstation/actions/workflows/tariff-watch.yml" target="_blank" rel="noopener noreferrer">출처 변경 점검 기록 ↗</a></p>`;
  $('statusContent').hidden = false;
}

async function refresh() {
  $('refreshStatus').disabled = true;
  $('regionRows').querySelectorAll('button').forEach(button => {button.disabled = true;});
  $('loadStatus').textContent = '게시된 수집 결과를 다시 확인하고 있습니다.';
  try {
    const [manifest, build, fees, attempt, health] = await Promise.all([client.manifest(), buildInfo(), client.fees().catch(() => null), client.collectionAttempt().catch(() => null), statusClient.health().catch(()=>({code:'UNREACHABLE'}))]);
    currentManifest = manifest;
    render(manifest, build, fees, attempt, health);
  } catch {
    $('loadStatus').className = 'notice error';
    $('loadStatus').textContent = currentManifest ? '최신 결과를 읽지 못했습니다. 아래에는 이전에 읽은 결과를 유지합니다. 현황 새로고침을 다시 눌러 주세요.' : '수집 결과를 읽지 못했습니다. 연결 상태를 확인하고 현황 새로고침을 눌러 주세요.';
    $('regionRows').querySelectorAll('button').forEach(button => {button.disabled = false;});
  } finally { $('refreshStatus').disabled = false; }
}

$('refreshStatus').addEventListener('click', refresh);
$('regionRows').addEventListener('click', async event => {
  const button = event.target.closest('button[data-region-index]');
  if (!button || button.disabled) return;
  const manifest = currentManifest;
  const entry = manifest?.regions[Number(button.dataset.regionIndex)];
  if (!entry) return;
  const output = button.nextElementSibling;
  button.disabled = true;
  output.className = 'file-result';
  output.textContent = '파일을 받아 해제하고 건수를 확인하는 중…';
  try {
    const region = await client.region(entry, {force:true});
    const result = verifyRegionCounts(entry, region);
    output.className = `file-result ${result.valid ? 'pass' : 'fail'}`;
    output.textContent = `${result.valid ? '일치' : '불일치 · 확인 필요'} · ${number(result.stations)}곳 / ${number(result.chargers)}기 · ${time(new Date().toISOString())}`;
  } catch {
    output.className = 'file-result fail';
    output.textContent = '파일을 읽거나 해제하지 못했습니다. 현황 새로고침 후 다시 검사해 주세요.';
  } finally { button.disabled = false; }
});
refresh();
