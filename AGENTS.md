## 한눈·해요 공통 개발 기준 (작업 전 필수 참조)

- 모든 신규 개발·수정·검토 작업을 시작하기 전에 [중앙 AGENTS.md](https://github.com/softm/hannun-development-standards/blob/main/AGENTS.md), [COMMON-LIBRARIES.md](https://github.com/softm/hannun-development-standards/blob/main/COMMON-LIBRARIES.md), [library-inventory.json](https://github.com/softm/hannun-development-standards/blob/main/library-inventory.json), [WEB-MAP.md](https://github.com/softm/hannun-development-standards/blob/main/WEB-MAP.md) 및 해당 분야의 세부 지침을 우선 확인한다.
- 대상 서비스 최신 main과 현재 적용된 공통 라이브러리의 실제 버전/commit, 공개 API, 호환성 및 중복 구현을 먼저 확인한다. 재사용 기능은 독립 공통 모듈을 우선 사용하며 전체 앱 템플릿이나 공통 소스를 복제하지 않는다.
- 중앙 기준을 접근할 수 없으면 해당 사실을 기록하고 기존 pin과 서비스 동작을 유지한다. 사용자 최신 지시 및 서비스별 승인된 예외를 우선하며 고유 기능·데이터·테마·운영 설정은 보존한다.
- 공통 라이브러리 변경은 호환성, 고정 버전, 검증 및 롤백을 기록한다. main 병합·운영 배포·릴리스·앱 게시·광고/인증 변경은 별도 요청 범위에서만 수행한다.

# evchargingstation 개발 지침

이 저장소는 한국환경공단 공공데이터 기반 전기차 충전소 앱입니다. 사용자 소유 돌봄한눈 소스의 공통 지도 모듈과 수집 설계를 활용하며 출처는 `docs/SOURCE_REUSE.md`에 기록합니다.

## 유지할 동작

- 기본 화면에는 실제 수집한 데이터만 사용합니다. 예시는 `?demo=1`에서만 별도 표시합니다.
- `statUpdDt`를 heartbeat로 해석하지 않습니다. 상태 변경 시각과 수집 확인 시각을 구분합니다.
- 충전대기, 커넥터, 출력 조건은 같은 충전기가 모두 만족해야 합니다.
- 확인이 오래됐거나 통신이상·예약중·미확인인 충전기를 현재 충전대기로 추천하지 않습니다.
- 알 수 없는 주차료·출입제한을 무료·제한 없음으로 바꾸지 않습니다.
- 충전소ID·충전기ID의 선행 0과 영문을 보존합니다. 복합 커넥터는 충전기 한 기로 계산합니다.
- 전체 목록과 변경분 API를 구분하고, 모든 페이지 검증이 끝나기 전 정상 snapshot을 교체하지 않습니다.
- 상태 조회창을 초과한 공백은 전체 수집으로 복구합니다.
- 지도 내부 선택 이동과 사용자의 지도 탐색을 구분합니다. 상세 닫기에서 배율을 초기화하지 않습니다.
- 전국 검색은 지도 경계와 무관합니다. 전국 검색 중 지도 이동·마커 선택으로 조회 범위를 조용히 지도 주변으로 바꾸지 않습니다.
- 전국 검색용 요약 데이터는 상세 정보로 표시하지 않습니다. 선택한 충전소의 원본 지역 데이터에서 상세를 불러옵니다.
- 화면의 게시 자료 재조회와 원본 API 재수집을 구분합니다. GitHub 예약 실행을 실시간·정시 갱신 보장으로 안내하지 않습니다.
- 모바일에서 가로 넘침, 키보드 포커스, 위치 권한 거절, 로딩·빈 결과·오류를 확인합니다.

## 비밀 설정과 배포

- 공공데이터 키는 `DATA_GO_KR_SERVICE_KEY` 서버 환경변수·Actions Secret으로만 관리합니다.
- 브라우저 `EV_CONFIG`에는 공개 Maps Application Key ID와 데이터 URL만 넣습니다.
- Pages Source는 GitHub Actions이며 `.github/workflows/collect-and-deploy.yml`만 배포를 담당합니다.
- `dist/`는 빌드 산출물입니다. 운영 URL에는 `/dist`를 붙이지 않습니다.
- API 인증이 없는 환경에서는 실데이터 연결에 성공했다고 보고하지 않습니다.

## 검사

- 데이터 수집 기능이 있는 모든 프로젝트는 루트 `data-status.html`을 필수 제공한다. [공통 기준](https://github.com/softm/softm.github.io/blob/main/projects/development/DATA-STATUS-STANDARD.md)을 따른다.
- 수집 현황은 실제 배포 데이터에서 자동으로 읽고, 총계·지역별 건수·수집 시각·압축 용량·오류 및 미수집 상태를 구분한다. 메인 화면에서 연결하고 배포 검사에서 페이지 누락·집계 불일치를 검사한다.
- 배포 성공을 수집 성공 또는 최신 상태 확인으로 대신 표시하지 않는다. API 인증정보·원본 오류 응답을 현황 페이지에 노출하지 않는다.

`npm run check`, `npm test`, `npm run build`로 변경된 계약과 빌드를 확인합니다. 의미 있는 실패 위험을 다루는 테스트를 우선하고 동일 결과를 불필요하게 반복 검사하지 않습니다. HTTP 테스트에는 로컬 소켓 생성 권한이 필요합니다.
