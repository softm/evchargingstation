# 충전소 직접 상태 조회 서버

> 운영 경로 변경 · 2026-12-28 KST
> [Worker 저장소의 수집 작업](https://github.com/softm/evchargingstation-worker/actions/workflows/collect-and-deploy.yml)이 전국 원본, 검색 인덱스, 요금, 256개 등록부를 [전용 데이터 주소](https://softm.github.io/evchargingstation-worker/data/manifest.json)에 게시한다. 웹의 deploy-web.yml은 UI와 SEO만 게시한다. 이전 웹 수집 경로와 실행 이력은 과거 운영 기록이다.

GitHub Pages의 gzip 시설·전국 검색 자료는 그대로 사용한다. Cloudflare Worker가 상세 화면에서 선택한 충전소만 한국환경공단 `getChargerInfo`로 조회한다. 변경분 API의 빈 응답을 충전소 전체 정상 확인으로 해석하지 않는다.

- 프로젝트 `evchargingstation-status`는 [별도 Worker 저장소](https://github.com/softm/evchargingstation-worker)에서 실행된다. [배포와 복구](WORKER.md)를 참조한다.
- 운영 API는 `https://evchargingstation-status.softm.workers.dev/api`이다.
- `GET /api/status?stationId=NT100483&region=51`: 전체 응답 건수·충전소·지역·운영사·충전기 ID 중복 검증 후 상태와 원본 확인 시각만 반환한다. 사이트에 게시된 충전소 등록부에 없는 ID는 API를 호출하지 않는다.
- `GET /api/health`: 인증 설정 유무, 캐시 상태, 최근 실제 조회 결과, 확인 시각을 제공한다. 키와 원본 오류 내용은 반환하지 않는다. `ready`는 최근 충전기 상태 확인 성공을 뜻하지 않는다.
- 인증키는 Worker Secret `DATA_GO_KR_SERVICE_KEY`에 등록한다. GitHub Actions의 정기 수집 키와 별도로 관리한다.
- 공개 주소는 `PUBLIC_EV_STATUS_API_BASE_URL`과 `EV_CONFIG.statusApiBaseUrl`로 설정한다. 허용 Origin은 `https://ev.softm.net`과 `https://softm.github.io`이다.
- UI는 상세가 열려 있는 동안 60초마다 확인한다. 수동 버튼도 같은 브라우저 쿨다운을 적용한다. Cloudflare 지역별 캐시의 성공 결과는 120초 재사용하며 `observedAt`을 다시 찍지 않는다. 실패하면 마지막 정상 자료를 유지한다.
- 인스턴스당 원본은 동시에 최대 2건, 한국 시각 기준 일 200건까지 요청한다. 지역별 캐시와 인스턴스 제한은 계정 전체 호출량을 보장하지 않는다.
- 캐시 오류 시 원본 호출을 막고 오류를 표시한다. 직접 조회 실패 시 웹에서 최근 확인 상태와 시각을 유지한다.
- Pages 빌드마다 충전소 등록부와 정기 수집 자료를 분할 생성한다. 키 미설정 시 scheduled 플래그로 출처를 구분한다.

새 Worker는 매핑된 충전소에 한해 응답에 선택 항목 `stationGroup`을 추가한다. 웹은 기존 응답도 계속 처리한다.

웹 검사는 `npm run check`, `npm test`, `npm run build` 순서로 진행한다.

근거: [공공데이터포털 및 v1.25 활용가이드](https://www.data.go.kr/data/15076352/openapi.do)
