# 안양시 에이스하이테크시티범계 요금 검증

2026-12-29 KST 기준. 한국환경공단 전기자동차 충전소 정보에서 제공한 ID와 설비 정보를 충전한눈이 가공했다. [경기 지역 게시 자료](https://softm.github.io/evchargingstation-worker/data/releases/20261228T180931-63c9009d37/regions/41.json.gz)의 충전소는 PI313875, 운영사는 PI(GS차지비)다. 주소는 경기도 안양시 동안구 시민대로109번길 29다.

| 충전기 ID | 커넥터 | 출력·방식 | 공식 지도 표시 순서 | 대조 결과 |
|---|---|---|---|---|
| 01~08 | 02 AC완속 | 각 7 kW 단독 | 2~9행 | 지상 1층 10번 기둥 일치 |
| 09 | 04 DC콤보 | 50 kW 단독 | 1행 | 지상 1층까지 일치. 기둥 정보가 달라 적용가 보류 |

[통합 지도](https://ev.or.kr/nportal/monitor/evMap.do)에서 시설명 검색 후 더보기로 9행을 확인했다. 팝업은 원본 ID를 노출하지 않는다. 충전소명·주소·운영사와 출력 구성, 충전기별 타입 및 상태 변경 시각을 대조했다. 당시 변경 시각은 분 단위로 9건 모두 구별됐다. 이는 보조 근거이며, 행 순번·시각·위치만으로 ID를 부여하지 않는다. [충전소 요금 검색](https://ev.or.kr/nportal/evcarInfo/initEvcarChargePriceV2.do)의 회원가와 비회원가를 각각 조회했다. 해당 지도 9행 모두 표준 안내가였다. 별도 계약·프로모션·로밍·현장 결제가는 확인되지 않았다.

## 출처와 활용 범위

- [한국환경공단 Open API](https://www.data.go.kr/data/15076352/openapi.do)는 [공공누리 제1유형](https://www.kogl.or.kr/info/licenseType1.do)이다. 설비·상태 정보에 출처를 표시한다. 이 허락을 별도 사이트의 요금표에 확대하지 않는다.
- [누리집 회원약관 제17조](https://ev.or.kr/nportal/member/initMemberJoinAction.do)는 서비스 정보의 복제·재배포 등에 사전 승낙을 요구한다. 화면은 교차 확인에만 사용한다. 원본 엑셀·페이지·응답은 저장소에 싣지 않는다.
- [GS차지비 공표 기준](https://www.gschargev.co.kr/pricing.html)은 2026-08-01 기준의 기존 표준요금 데이터다. 커넥터당 최소 정격이 기준이며 서울시 지원사업·3 kW 과금형·양팔형·프로모션은 별도 확인한다. 공시만으로 개별 요금 재배포가 승인됐다고 판단하지 않는다.

## 적용가 입력과 거부 조건

기존 운영 fees.json에는 승인된 충전기별 단가가 없다. 운영사 표준표는 참고용이며 적용가를 채우지 않는다. 적용가 원천과 재사용 근거를 확인한 게시자만 선택 필드 chargerRates를 발행한다. 운영사 집계 데이터의 사용 승인은 별개다. 프런트엔드는 게시자가 검증한 메타데이터를 검사하며 원천 계약을 직접 인증하지 않는다.

- schemaVersion 1, KRW/kWh. stationId, operatorId, chargerId, type은 선행 0을 포함한 문자열, outputKw는 수치, method는 단독이다. 설비 ID나 요금 행이 중복되면 보류한다.
- 운영사 개별 공시 주소 source, basis=operator_unit, plan=direct, reuseApproved=true, exception=false가 필요하다. 검증 시각 checkedAt과 유효 구간 validFrom 이상 validUntil 미만은 초 단위 UTC로 한다.
- 회원 member와 비회원 nonmember는 각각 양수만 허용한다. 누락·0원·오류는 해당 항목만 미확인으로 둔다. 특이사항·이용 제한·위치 불일치·만료·출력 변경은 적용가를 숨긴다.
- 확인된 범계 설비에만 적용한다. 다른 지점은 운영사 표준표를 참고한다. 테스트의 가상 승인·요금은 운영 데이터에 포함하지 않는다.
