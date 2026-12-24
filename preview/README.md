# 충전한눈 공통 0.4.29 미리보기

공통 c5bff5e227e5a5395547c4c13c6a85b2c1b48990 작업 디렉터리를 인수로 지정한다. 빌드 시 사용 모듈과 CSS의 SHA-256을 대조한다. 기존 검색·정렬·요금·상세·상태 판정은 충전한눈 코드를 사용하고 조건 요약, 마커 라벨 배치와 개수, 패널을 고려한 위치 보정은 공통 모듈을 사용한다.

## 실제 지도

저장소 루트에서 아래 명령으로 만든다.

```sh
node preview/build.mjs ../hannun-map-web --live
node preview/cert.mjs
node preview/serve.mjs
```

https://localhost:4187/ 에서 네이버 인증을 시도하며 해당 주소가 등록되지 않았다면 기존 Leaflet과 OpenStreetMap으로 전환한다. 정적 배포의 전국 목록과 지역별 gzip, 요금 파일을 조회한다. 충전소를 열면 기존 상태 API로 조회한다. 로컬 서버는 동일 출처의 상태·건강 확인 GET만 고정 운영 API로 전달한다. 키와 계정 쿠키는 전송하지 않는다. 서비스 키는 서버 전용 DATA_GO_KR_SERVICE_KEY이며 HTML에 넣지 않는다.

.cache/ev-map-preview.html을 직접 열면 외부 네트워크를 사용해 OpenStreetMap과 운영 자료를 보여 준다. 파일 주소에서는 상태 API의 허용 출처 제한으로 직접 조회가 차단될 수 있다. 이때 수집 시점 자료만 표시한다. 수집 시각과 현재 충전 가능 여부를 구분한다. 현재 상태 서버는 UNCONFIGURED를 반환하며 서버 구성이 완료되기 전에는 실시간 조회를 확인할 수 없다.

## 예시 회귀 검사

`node preview/build.mjs ../hannun-map-web`으로 만든 .cache/ev-preview.html은 8개 예시 충전소만 사용한다. 커넥터와 충전 대기 조건을 함께 선택하고 개별 해제와 전체 초기화를 확인한다. 실제 지도 모드와 예시 모드는 즐겨찾기 키를 분리한다. 미리보기는 수집 및 운영 배포 경로에 포함하지 않는다.

### 서버 연동 미리보기
Node 24에서 npm ci --prefix services/status-api 후 node services/status-api/scripts/build-registry.mjs --preview로 공개 충전소 목록을 검증한다. 위의 --live 빌드 후 서버 환경에 DATA_GO_KR_SERVICE_KEY가 있으면 node preview/serve.mjs가 기존 상태 API 처리기를 사용한다. localhost:4187에서 열고 지도 인증에는 PUBLIC_NAVER_MAP_CLIENT_ID 또는 앱에 등록된 공개 ID를 사용한다. 127.0.0.1과 localhost는 인증 출처가 다르다. 서버 프로세스당 하루 최대 30회, 동일 지점 120초 캐시다. 키가 없으면 기존 Vercel API로 요청한다. HTML 파일에는 키를 넣지 않는다.

미리보기 브랜치에서만 실행되는 preview-live.yml은 실제 환경공단 응답과 네이버 인증·타일, 상세 상태 반영을 검사하며 페이지를 배포하지 않는다. CI 종료 후 해당 서버는 유지되지 않는다.

네이버 HTTPS 타일을 사용한다. 로컬 개발용 인증서가 있다면 .cache/localhost.crt와 .cache/localhost.key에 준비하고 cert.mjs를 생략한다. 임시 인증서는 localhost 전용으로 생성되고 자동으로 시스템에 설치되지 않는다. CI는 이 인증서의 공개키만 허용한다. 인증서·개인키는 결과물에 포함하지 않는다.
