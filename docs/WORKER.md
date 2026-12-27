# 충전소 상태 API 연동

> 운영 경로 변경 · 2026-12-28 KST
> [Worker 저장소의 수집 작업](https://github.com/softm/evchargingstation-worker/actions/workflows/collect-and-deploy.yml)이 전국 원본, 검색 인덱스, 요금, 256개 등록부를 [전용 데이터 주소](https://softm.github.io/evchargingstation-worker/data/manifest.json)에 게시한다. 웹의 deploy-web.yml은 UI와 SEO만 게시한다. 이전 웹 수집 경로와 실행 이력은 과거 운영 기록이다.

Cloudflare Worker 구현, 설정, 직접 조회 테스트와 그룹 매핑은 [별도 저장소](https://github.com/softm/evchargingstation-worker)에서 관리한다. 이 저장소에는 Worker 인증키나 비공개 저장소 접근 토큰이 필요하지 않다. 전국 수집용 Actions 인증키는 Worker 저장소에서 관리한다.

- Worker 저장소는 검증된 지역별 JSON.gz 파일, manifest, 검색 인덱스와 `data/status-v1/00.json`부터 `ff.json`까지의 등록부를 계속 생성한다. 등록부 파일 번호는 충전소 ID로 계산한다. 32개 지역 그룹과 별개다.
- 등록부의 행은 `[시도, 운영사, 연속 확인 시각, 충전기 배열]`이다. 각 충전기는 ID, 상태, 확인 시각으로 구성한다. 불완전한 자료에는 연속 확인 시각을 넣지 않는다.
- API 주소와 화면의 동작은 [기존 계약](STATUS_API.md)을 유지한다. 웹 빌드는 Worker 코드를 내려받지 않는다. 지역별 데이터에서 새 시군구 코드가 나오면 Worker 저장소에서 매핑 검토가 필요하다.
- 웹의 배포, Worker의 배포는 각각 독립적이다. 공개 등록부와 manifest는 같은 릴리스로 갱신한다. 문제가 있으면 영향을 받은 저장소의 분리 커밋만 되돌리고 기존 API 주소와 배포본을 유지한다.
