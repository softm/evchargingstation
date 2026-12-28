# 충전소 상태 API 연동

> 운영 경로 변경 · 2026-12-28 KST
> [Worker 저장소의 수집 작업](https://github.com/softm/evchargingstation-worker/actions/workflows/collect-and-deploy.yml)이 전국 원본, 검색 인덱스, 요금, 256개 등록부를 [전용 데이터 주소](https://softm.github.io/evchargingstation-worker/data/manifest.json)에 게시한다. 웹의 deploy-web.yml은 UI와 SEO만 게시한다. 이전 웹 수집 경로와 실행 이력은 과거 운영 기록이다.

Cloudflare Worker 구현, 설정, 직접 조회 테스트와 그룹 매핑은 [별도 저장소](https://github.com/softm/evchargingstation-worker)에서 관리한다. 이 저장소에는 Worker 인증키나 비공개 저장소 접근 토큰이 필요하지 않다. 전국 수집용 Actions 인증키는 Worker 저장소에서 관리한다.

- Worker 저장소는 검증된 지역별 JSON.gz 파일, manifest, 검색 인덱스와 `data/status-v1/00.json`부터 `ff.json`까지의 등록부를 계속 생성한다. 등록부 파일 번호는 충전소 ID로 계산한다. 32개 지역 그룹과 별개다.
- 등록부의 행은 `[시도, 운영사, 연속 확인 시각, 충전기 배열]`이다. 각 충전기는 ID, 상태, 확인 시각으로 구성한다. 불완전한 자료에는 연속 확인 시각을 넣지 않는다.
- API 주소와 화면의 동작은 [기존 계약](STATUS_API.md)을 유지한다. 웹 빌드는 Worker 코드를 내려받지 않는다. 지역별 데이터에서 새 시군구 코드가 나오면 Worker 저장소에서 매핑 검토가 필요하다.
- 웹의 배포, Worker의 배포는 각각 독립적이다. 공개 등록부와 manifest는 같은 릴리스로 갱신한다. 문제가 있으면 영향을 받은 저장소의 분리 커밋만 되돌리고 기존 API 주소와 배포본을 유지한다.

## 화면별 충전기 상태 갱신

- 기본 설정은 기존 공개 자료와 상세 직접 조회를 유지한다. 조회 Worker에서 그룹 조회가 활성화된 뒤 `?status-preview=1`로 시험한다. 웹의 Actions 변수 `PUBLIC_EV_GROUP_READS=true`를 적용해 빌드해야 일반 화면이 전환된다. 중단할 때는 변수를 해제하고 웹을 다시 배포한다.
- 화면 이동과 60초 갱신마다 선택한 충전소, 목록 앞부분, 지도 안의 후보를 합쳐 최대 384곳을 읽는다. 충전대기 조건은 후보를 찾을 때만 해제한다. 요청당 최대 96곳, 8개 그룹으로 제한한다. 전국 검색 등으로 그룹이 많아지면 최대 4회 분할한 뒤 실패 시 기존 자료를 유지한다.
- 요청은 `GET /api/status/batch?ids=ID1,ID2`이며 시도 코드와 충전기 ID 전부를 검증한다. 동일 화면에서 서로 다른 세대 또는 순번을 섞지 않는다. 상태 변경 시각, 직접 관측 시각, 연속 확인 범위는 서로 대체하지 않는다. 이전 응답과 동일 시각 충돌로는 대기 차량을 추천하지 않는다.
- 장애가 나면 이전 확인 시각을 보존한다. 600초를 넘긴 상태는 충전대기 추천에서 제외한다. 화면이 숨겨지면 요청을 중지한다. 상태를 확인하려면 `data-status.html`에서 게시 시각, 변경분 연속 확인 시각, 직전 실패 사유를 각각 대조한다.
