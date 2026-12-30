# 전국 충전기 표준요금과 출처 검토

2026-12-30 KST 집계 · 12월 29일 최초 조사 [전국 집계표](TARIFF-COVERAGE.md) · [단가 및 원문 링크](../public/js/tariff-book.js) · [기기별 판정](../public/js/fees.js) · [범계 대조 기록](CHARGER-FEES.md)

## 조사 범위

한국환경공단 설비 자료에서 144개 운영기관 코드와 348개 코드·표기 조합을 확인했다. 각 대표 명칭으로 공식 안내와 재사용 조건을 검색하고, [무공해차 통합누리집](https://ev.or.kr/nportal/evcarInfo/initEvcarChargePriceV2.do)의 사업자별 안내와 대조했다. 충전기별 최종 결제 단가를 조회할 수 있는 전국 공개 API는 확인하지 못했다. 가입, 사업자 문의, 원본 요금표의 자동 전재는 하지 않았다.

| 검토 결과 | 코드 수 | 서비스 처리 |
|---|---:|---|
| 직접 확인한 운영사 공표 단가 | 15 | 개별 수치만 표준 참고값으로 표시. 요금표 페이지와 확인일 제공 |
| 기후부 공공요금 | 1 | 기존 공표자료의 회원가만 사용 |
| 별도 요금·권리·시점·매핑 등 보류 | 13 | 원문 연결. 기기별 숫자 미표시 |
| 그 외 누리집과 대표 명칭 일치 | 60 | 명칭 비교는 조사 단서로만 사용. 단가 미수록 |
| 그 외 단가·재사용 근거 미확인 | 55 | 요금 미확인. 무료로 계산하지 않음 |

누리집 명칭 일치는 조사 당시 운영 코드별 최다 표기에서 공백, 법인 표기와 영문 대소문자를 정규화한 비교다. 동명 사업자도 있으므로 운영사 확인이나 단가 전용의 근거가 되지 않는다. 각 코드의 판정 및 원문 링크는 집계표 마지막 열에서 확인할 수 있다.

## 재사용 구분

- [한국환경공단 API](https://www.data.go.kr/data/15076352/openapi.do)는 공공누리 제1유형과 제3자 권리 표시가 함께 있다. 충전소와 설비 정보에 출처를 표시한다. [공공 충전요금 공지](https://ev.or.kr/nportal/board/generalView.do?ARTC_ID=24873&boardType=notice&curPage=1&searchValue=)의 회원카드 단가는 따로 구분한다.
- [누리집 회원약관 제17조](https://ev.or.kr/nportal/member/initMemberJoinAction.do) 및 차지인포의 권리 확인 절차를 고려해 중앙 요금표, 엑셀, 화면, 응답을 가져와 배포하지 않는다. 기존 CHARGEINFO_REUSE_APPROVED 및 외부 수집기 설정을 변경하지 않았다.
- 공식 단가 참고는 각 운영사가 일반에 알린 개별 수치의 독립적인 사실 기록이다. 사업자별 설명·표현·원표·이미지·로고를 재배포하지 않는다. [저작권법 제93조](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1033064023)상 반복적이고 체계적인 추출은 별도 판단 대상이다. public_fact는 광고 포함 앱에서 원 DB를 복제·재판매할 수 있다는 동의나 개별 적용가 승인 표시가 아니다. 명시적인 광고 앱 재배포 승낙은 확인되지 않았다. 원본 데이터 연동·자동 수집·재판매는 별도 조건 검토 대상이다.
- [플러그링크 이용약관](https://pluglink.kr/policy), [해피차저 약관](https://tweb.happecharger.com/auth/singup/step_1), [이지차저](https://www.ezcharger.co.kr/) 이용약관의 서비스 정보 영리 이용 관련 동의 조건을 확인했다. 범위가 확인되기 전까지 이 세 사업자는 수치 없이 공식 링크만 제공한다.
- [한전KDN CHA-ON](https://www.data.go.kr/data/15163630/fileData.do)은 이용허락 범위 제한 없음으로 안내되지만 요금 스케줄과 각 기기의 회원·비회원 결제 구분을 검증할 수 없어 보류했다.

## 운영사별 기준

| 코드 | 표준가 선택 및 보류 근거 |
|---|---|
| PI | 회원가는 단독 커넥터 최소 정격 기준. 비회원 일반 단가는 출력별 동일 금액일 때 동시·복합도 허용. 서울시 지원 여부를 가릴 수 없는 서울 설비와 3 kW 과금형 여부 불명은 보류. 별도 지원 표기가 있으면 별도. 범계 09번 위치 불일치 시 적용 보류 |
| EV | [직영 요금표](https://everon-pricing.web.app/www/everon/pc.webp)의 베이직·비회원 단가. 스마트, 시간 할인은 계산하지 않음 |
| LU | 현행 FAQ의 회원 단가 우선. [3월 공지](https://voltup.kr/notice/PKFNL) 이후 요금 변동 및 아파트 급속 행사를 고려해 아파트 급속은 별도. 비회원 미확인 |
| NT | [한국전자금융 사명 변경](https://www.niceinfra.co.kr/pages/customer/notice.view.jsp?board_no=4&no=256) 확인. 일반 회원 단가만 제공. 개별 계약·로밍 제외 |
| ST·CV | 일반 생활권 및 일반 요금제. 휴게소·구독·제휴 요금 제외 |
| HM·PC | 공식 안내의 출력에 해당하는 단가만 표시. 비회원 이용 가능 여부는 결제 단말에 따라 다름 |
| SF | 3.5 kW와 3 kW는 다르게 취급. 7·11 kW AC 표준형만 비회원 단가 연결 |
| HY | E-pit 일반 요금. 12월 15일 종료 행사는 제외. 해피차저 제휴소는 별도 |
| GS·BN | GS칼텍스 직접 결제 단가, 블루네트웍스 회원 구분 없는 공표 단가 |
| PK·ER·BE | 펌프킨 버스 전용 제외, 위브이 7 kW 단지별 요금 보류, 워터 지점별 비회원가 보류 |
| PW·KL·TE | 계약 전압·시간대·브랜드·지점에 따라 달라지는 요금. 공통 단가 지정 보류 |
| EP·TS·RE | 공식 안내와 공공 포털의 수치 차이. 현행 요금 대조 보류 |
| SG·BT·EL | 도로공사·민자 휴게소 계약 구분 또는 과거 공지의 현행 여부 미확인 |

## 판정 및 갱신

- 적용은 승인된 직접 결제 단가, 일치하는 설비, 유효한 기간 및 원본을 검증한 경우만 허용한다. 현재 검증 대상은 범계 9기이며 실제 게시된 개별 적용 단가는 0건이다. 회원가와 비회원가는 독립적이며 한쪽이 비면 미확인으로 둔다.
- 표준은 운영 코드와 명칭이 일치하고 타입·출력·방식·구간을 특정한 경우만 표시한다. 동시 충전·복합 커넥터의 총출력을 나누거나 개별 출력으로 추정하지 않는다. 별도는 계약·지원·시간대 등 예외, 미확인은 근거 부족이다. 출입 제한과 가격은 별개다.
- 표준 DB는 웹 버전에 포함된다. 가격표 변경 시 해당 운영사의 공식 안내·약관, 경계값과 시행일을 재검증하고 아래 절차로 갱신한다. 확인일을 원본의 적용 시작일 또는 만료일로 해석하지 않는다. 상태 새로고침은 표준가의 확인일을 변경하지 않는다.
- 집계는 같은 stationPrices를 호출한다. 요금 제공 여부는 상태와 무관하며 하나의 물리 충전기를 한 번 센다. 잘못된 운영사명과 중복 ID는 금액을 보류한다. 자료 누락, 개수 불일치, 중복 충전소, 세대 혼합은 집계를 중단한다.

## 12월 30일 전수 재검증

12월 29일 23:44:05 KST [배포 원본](https://github.com/softm/evchargingstation-worker/actions/runs/52544070229)과 12월 30일 12:55:03 KST 원본을 각각 같은 시점의 설비·요금 자료로 두 번 계산했다. 비교 기준은 [변경 전 구현](https://github.com/softm/evchargingstation/tree/1729b9fce85d707387e30bf08744bb958a34e221)이다. 기존에 표시하던 단가와 배지가 하나라도 바뀌면 비교를 중단한다.

| 기준 | 전체 | 기존 표시 | 기존 미표시 | 두 가격 추가 | 비회원만 추가 | 변경 후 표시 | 잔여 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 12월 29일 | 532,544 | 259,582 | 272,962 | 8,192 | 10,563 | 278,337 | 254,207 |
| 12월 30일 | 532,606 | 259,644 | 272,962 | 8,194 | 10,563 | 278,401 | 254,205 |

[12월 29일 미표시 사유](TARIFF-BASELINE.md) · [12월 30일 144개 코드별 전체 결과와 사유](TARIFF-COVERAGE.md)

- [GS차지비](https://www.gschargev.co.kr/pricing.html), [채비](https://chaevi.com/kr/service/price.php), [SK일렉링크](https://skelectlink.co.kr/membership/charge)는 일반 비회원가가 전 구간 동일할 때 해당 열만 독립적으로 연결한다. 기존 서울 지원·과금형, 휴게소 및 특별 계약 제외 규칙이 우선한다.
- SK일렉링크와 [블루네트웍스](https://kblue.co.kr/home/sub.php?menukey=486)는 단일 DC콤보 타입 50 kW 이상 설비의 급속 등급에 공통인 요금을 사용한다. SK일렉링크 단일 AC 완속 30 kW 이하도 동일하다. 복합 타입에는 이 규칙으로 회원가를 부여하지 않는다.
- 에버온은 정액이어서 방식 누락만 허용한다. 스타코프는 코드 SF의 동일 명칭 2회 중복 표기만 추가한다. 3 kW를 3.5 kW로 치환하지 않는다.

## 변경 감지 및 반영

1. [요금 출처 점검](../.github/workflows/tariff-watch.yml)은 매일 05:17 KST 예약, 요금 모듈 변경 시 main에서 실행, 필요시 수동 실행한다. 조회 전용이며 충전 상태 수집·배포 권한이 없다. 미등록 115개 코드는 자동 조회하지 않고 보류 13개 코드도 외부 요청하지 않는다.
2. ME는 Worker의 공개 기준표에서 5개 구간·출처·기간·통화·단위를 검증해 비교한다. 민간 15곳 중 11곳은 robots 정책에 따라 공개 안내의 텍스트·이미지 경로 또는 EV 요금 이미지의 해시를 비교한다. 원문·이미지를 저장하지 않는다. 화면 변경은 단가 인상과 무관할 수 있으며 동적 데이터만 바뀌면 놓칠 수 있다. 원문 해시와 서비스에 공표된 단가 해시를 따로 비교한다.
3. Actions 요약과 30일 보관 보고서에서 initial은 기준 생성, same은 일치, review는 변경 검토, unavailable은 확인 실패, held는 요청 보류다. 마지막 성공값은 Actions 캐시에 유지한다. 캐시가 사라지면 기준을 새로 만든다. 원문 변경 시 해당 코드의 검토일을 바꾸거나 원문이 복구될 때까지 검토 경고가 유지된다. 네트워크 오류로 검토일을 바꾸지 않는다.
4. 민간 요금은 검토 후 [단가 DB](../public/js/tariff-book.js)의 해당 항목에 reviewedOn, 실제 시행일 from, 공개된 경우 종료일 다음 날 until을 YYYY-MM-DD로 기록하고 단가만 수정한다. 새 구간·예외는 매칭 코드와 테스트도 함께 변경한다. PR 검사와 병합 후 빌드가 standard-tariffs.json을 생성한다. 민간 원문을 임의로 숫자로 변환해 운영 DB에 쓰지 않는다.
5. 앱이 열린 동안 일반 갱신에서 검토된 표준가 파일을 최대 한 시간마다 확인한다. 실패 시 5분 뒤 재시도한다. 검토일이 더 최신이며 출처·기간·구간·회원 구분이 맞는 개별 코드만 교체한다. 공공 자료는 기존 fees.json 갱신을 이용한다. 역순·중복·만료·이상값을 거부하고 유효한 직전 자료는 세션 내 유지한다. 변경은 표준가에만 해당한다. 범계 적용가는 별도 검증이 필요하다.

## 2026-12-30 공식 출처 4곳 재검증

[기존 점검 기록](https://github.com/softm/evchargingstation/actions/runs/52676634521)에서 네 곳 모두 첫 비교값을 얻지 못했다. 공개 화면 접근과 광고 앱의 요금표 자동 수집·재게시 조건을 구분했다. 아래 판단은 자동 점검 범위에 한정한다. 기존 개별 단가, 적용가 판정, 검토일은 변경하지 않았다.

| 운영사 | 당시 오류와 재확인 | 공식 대안·이용 조건 | 자동 점검 |
|---|---|---|---|
| HY 현대엔지니어링 | ValueError. [E-pit](https://www.e-pit.co.kr/e-pit/traffic-guide) 최초 HTML에는 제목만 있고 렌더링 이후 회원·비회원 세 구간이 표시된다. 공지·약관·요금 화면의 Last-Modified가 같아 단가 변경을 판별할 수 없다. | [EV&](https://evn.hec.co.kr/brand/instructions.html)는 회원 단가와 구간이 달라 대체하지 않는다. [서비스 이용약관](https://www.e-pit.co.kr/policy/service) 제27조는 상업적 이용과 제3자 제공에 사전 승낙 조건을 둔다. | E-pit 접속 상태만 검사 |
| NT 나이스차저 | URLError. 당시 DNS·TLS·시간 초과 중 어느 원인인지는 남아 있지 않다. 재확인 시 [기본 주소](https://www.nicecharger.co.kr/pages/info/pay.jsp)와 [보조 주소](https://nicecharger.co.kr/pages/info/pay.jsp)의 일반요금과 개별계약 구분이 일치했다. 가격을 식별할 ETag·Last-Modified는 없었다. | [회원 약관](https://www.nicecharger.co.kr/pages/policy/service.terms.jsp) 제19조의 영리 이용 사전 서면 승낙 조건을 고려했다. 보조 주소는 별도 이용허락이 아니다. | 접속 오류나 5xx에만 보조 주소 확인. 호스트별 robots 재확인 |
| GS GS칼텍스 | HTTPError. [공식 요금표](https://www.gscev.com/kr/information/)와 robots 모두 [점검 공지](https://www.gscev.com/parking/service_pause_notice.html)로 302 응답. 공지 기간은 12월 24일 20시부터 2027년 1월 4일 08시까지다. | [법적 고지](https://www.gscev.com/kr/LegalNotice)는 개인적·비상업적 사용으로 제한한다. 점검 종료 시 자동으로 수집을 재개하지 않는다. | 외부 요청 보류 |
| PK 펌프킨 | ValueError. [공식 요금 안내](https://www.e-bab.com/ebab-service/charge-fee/)는 열리지만 www 유무와 관계없이 robots 요청이 일반 포털 HTML을 반환했다. | [이용약관](https://www.e-bab.com/member/terms/) 제7조와 제11조의 수익 목적 이용 및 타인 제공 제한을 고려했다. | 외부 요청 보류 |

[무공해차 통합누리집](https://ev.or.kr/nportal/member/initMemberJoinAction.do) 제17조와 [차지인포 약관](https://chargeinfo.ksga.org/front/register/step1)의 정보 이용 제한을 확인했다. [차지인포 공개 API 안내](https://chargeinfo.ksga.org/front/cs/api/infomation)만으로는 이들 네 사업자의 직접결제 요금 재사용을 확인할 수 없다. 로밍표·검색 캐시·비공개 응답으로 대체하지 않는다.

- 출처 상태 held는 자동 원문 점검 보류다. 접속 상태 reachable은 고정한 공식 주소의 HEAD 응답이 HTML 200이라는 의미만 갖는다. 리디렉션, 접근 거부, 호출 제한, 잘못된 robots에는 다른 주소로 재시도하지 않는다. 원문 해시와 마지막 성공 시각, 검토 대기 표시는 유지한다.
- 배포 상태 match는 [충전한눈 배포본](https://ev.softm.net/standard-tariffs.json)이 현재 저장소에서 빌드할 표준가와 일치한다는 뜻이다. 사업자 원문 변경 여부나 최신 단가를 보증하지 않는다. 중복·누락·가격 차이는 mismatch로, 형식·통신 실패는 unavailable로 표시한다. 일치한 경우에만 별도로 배포 단가 해시를 비교·갱신한다. main 변경 직후 배포가 진행 중이면 완료 이후 다시 비교한다.
- [실행 기록](https://github.com/softm/evchargingstation/actions/workflows/tariff-watch.yml)의 요약 표와 tariff-watch 보고서에서 출처·접속·배포 결과를 분리해 확인한다. 원문 수집을 재개하려면 허용 출처와 이용 조건을 검토하고 정책·회귀 검사를 함께 수정한다.

## 재현

비교 대상의 manifest.json, fees.json 및 manifest의 regions 경로에 원본 압축 파일을 준비한다. 원본 설비는 저장소에 넣지 않는다. 두 번째 인자는 신뢰하는 이전 버전의 로컬 체크아웃이며 생략하면 현재 값만 집계한다.

```sh
node scripts/tariff-coverage.mjs /path/to/worker/data /path/to/prior-web > coverage.md
npm test
npm run check
npm run build
```
