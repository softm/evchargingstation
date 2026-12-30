# SEO HTTP 검증 1.0.3

- 원본: softm/hannun-seo-geo, main 고정 `7217473ea4364439f6f74f6201df2f8af2d89438` (PR #2, #3).
- index.mjs SHA-256: `67c6b67e9a37a2baf7de42b311781623acb1984ea921ba437698ef26184e74a5`. CI는 동일 커밋을 .seo-geo에 명시적으로 checkout하고 loader가 무결성을 검사한다.
- 기존 생성·정적 검증 API 유지. body noindex/refresh와 CDATA loc 누락도 검사한다.
- `npm run verify:seo:http`: https://ev.softm.net/의 사이트맵 및 모든 정규 URL을 GET으로 검사한다. 200·HTML·자기 canonical·HTTP robots/Refresh/Link 검사. 최대 동시 4개, 요청당 20초, 재시도 없음.
- PR에서는 현재 운영 상태를 검사하며 후보 PR 배포 검증으로 해석하지 않는다. 배포 성공 뒤 같은 명령을 다시 실행한다.
- 실패 URL 및 이유는 verification/seo/http.json과 Actions artifact에 저장한다. Google 실제 색인 여부·robots.txt 경로 규칙·JS 이동은 별도다.
- 롤백: 이 PR을 revert하여 pin·SHA-256·명령·워크플로 연결을 함께 이전 버전으로 복원하고 정상 배포 검사를 실행한다. 이전 pin ad9be2897676582795e17fee5d1a9654a707e672, SHA-256 318ba99fbcccfbcbdd37dbac9496ad1b0350c31261ef5f5af2dba092e9ca9fcd.

HTTP/HTML의 max-image-preview: none은 색인 차단으로 오인하지 않는다. 반복 HTTP 헤더가 합쳐진 모호한 독립 noindex/none은 전역 제한 가능성 때문에 실패 처리한다. 공통 회귀 26개로 검증한다.
