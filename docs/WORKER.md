# 전기차 상태 조회 Worker
기존 GitHub Actions 정기 수집과 Pages 배포를 유지한다. 빌드는 검증된 전국 검색 자료에서 충전소별 지역·운영사와 상태만 추려 data/status-v1에 분할한다. Worker는 이 목록에 존재하는 충전소와 지역 조합만 환경공단에 요청한다. 공개 경로와 응답은 기존 /api/health, /api/status 계약을 따른다.

services/status-api에서 npm ci 후 wrangler deploy로 evchargingstation-status를 갱신한다. Cloudflare의 암호화된 DATA_GO_KR_SERVICE_KEY를 사용한다. 직접 조회 미설정 시 scheduled=true와 원래 수집 시각을 반환한다. 10분 경과 건은 웹 직접 조회 결과로 채택하지 않는다. API 장애 시 기존 상태를 유지한다. 성공 캐시는 최대 120초간 재사용한다. 호출 제한은 인스턴스 단위이며 계정 전체를 보장하지 않는다.

배포 순서는 Pages 분할 자료, Worker, 운영 URL 변경이다. 운영에서 https://evchargingstation-status.softm.workers.dev/api/health 및 /api/status?stationId=SE000014&region=11 응답과 CORS를 확인한다. 문제가 생기면 웹 연결 변경을 먼저 되돌리고 이전 Worker 버전을 복원한다. 정기 수집 파일을 삭제하지 않는다.
