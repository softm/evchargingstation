# SEO HTTP 검증 1.0.2

- 원본: softm/hannun-seo-geo, main 고정 `49e79fe87d864fcc40a6b7ca6d40f3c1a292f3ea` (PR #2).
- index.mjs SHA-256: `f543e063c5e525cdc1c817bb6df66f2a2f892b246fd601548430d4c2839e0f80`. CI는 동일 커밋을 .seo-geo에 명시적으로 checkout하고 loader가 무결성을 검사한다.
- 기존 생성·정적 검증 API 유지. body noindex/refresh와 CDATA loc 누락도 검사한다.
- `npm run verify:seo:http`: https://ev.softm.net/의 사이트맵 및 모든 정규 URL을 GET으로 검사한다. 200·HTML·자기 canonical·HTTP robots/Refresh/Link 검사. 최대 동시 4개, 요청당 20초, 재시도 없음.
- PR에서는 현재 운영 상태를 검사하며 후보 PR 배포 검증으로 해석하지 않는다. 배포 성공 뒤 같은 명령을 다시 실행한다.
- 실패 URL 및 이유는 verification/seo/http.json과 Actions artifact에 저장한다. Google 실제 색인 여부·robots.txt 경로 규칙·JS 이동은 별도다.
- 롤백: 이 PR을 revert하여 pin·SHA-256·명령·워크플로 연결을 함께 이전 버전으로 복원하고 정상 배포 검사를 실행한다. 이전 pin ad9be2897676582795e17fee5d1a9654a707e672, SHA-256 318ba99fbcccfbcbdd37dbac9496ad1b0350c31261ef5f5af2dba092e9ca9fcd.
