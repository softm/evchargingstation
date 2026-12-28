# @softm/hannun-seo-geo 1.0.0

Node.js 22 이상에서 정적 페이지와 검색 파일을 생성하는 독립 패키지입니다. 지도 SDK와 런타임 의존성이 없습니다.

## 다른 한눈 서비스에 설치

이 디렉터리에서 `npm test && npm pack`을 실행하고 소비 서비스에서 `npm install --save-dev /path/to/softm-hannun-seo-geo-1.0.0.tgz`로 버전을 고정합니다. 자동 빌드에서는 패키지를 프로젝트의 vendor 디렉터리에 두고 상대 경로로 설치합니다.

```js
import { createSite, groupRegions, esc } from '@softm/hannun-seo-geo';
const site = createSite({out:'dist', base:'https://example.org/', name:'공원한눈'});
const regions = [];
for (const [name, rows] of groupRegions(records, r => r.city, 3)) {
  const route = 'region/' + encodeURIComponent(name) + '/';
  regions.push([route, name]);
  await site.page(route, name+' 공원', rows.length+'곳', rows.map(r=>'<p>'+esc(r.name)+'</p>').join(''));
}
await site.page('region/', '지역별 공원', '시군구별 공원 목록', site.list(regions));
await site.faqPage({route:'guide/', title:'이용 안내', description:'자주 묻는 질문',
  entries:[['어디에서 찾나요?', '지역별 공원 목록을 열어주세요.']]});
await site.finish({summary:'공원 검색 서비스',links:[['region/','지역 목록'],['guide/','이용 안내']]});
```

## 적용 기준

- 비어 있는 새 빌드 디렉터리에 기존 홈페이지와 아이콘을 복사한 다음 실행합니다. 기존 정적 주소는 existing 배열에 홈페이지 빈 문자열과 함께 지정합니다. 기본 아이콘은 icon-192.png입니다.
- 서비스는 공개 데이터 검증, 분류 기준, 출처, 갱신 시각, 지도 링크를 관리합니다. 개인정보, 테스트 데이터, 유효기간이 지난 상태 정보는 제외합니다.
- page의 본문과 footer는 신뢰하는 템플릿 HTML입니다. 외부 값은 esc와 link로 처리합니다. 부모 경로 배열과 추가 JSON-LD 배열은 page의 5번째와 6번째 인수입니다.
- finish는 기본 2만 URL씩 분할합니다. 루트가 아닌 서비스는 호스트 관리자에게 사이트맵을 등록합니다. 기존 robots 정책은 robots 옵션으로 전달하거나 false로 보존합니다. llms.txt는 선택적 안내 문서입니다.
- 게시 전 신규 페이지, canonical, 사이트맵 URL과 실제 표시 내용을 대조합니다. 롤백은 소비 프로젝트의 패키지 버전과 연결 코드를 함께 복원합니다.
