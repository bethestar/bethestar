/**
 * 검색엔진 노출 스위치 (한 곳).
 *
 * 정식 오픈 전에는 구글·네이버·다음 등 모든 검색엔진에 사이트를 숨긴다.
 * 접속 자체는 막지 않는다. 숨기는 방법은 세 겹이다.
 *   1) robots.txt  : 구글 외 모든 로봇 Disallow: / (구글은 noindex 를 읽도록 허용, src/app/robots.ts)
 *   2) 메타 태그    : <meta name="robots" content="noindex, nofollow"> (src/app/layout.tsx)
 *   3) 응답 헤더    : X-Robots-Tag: noindex, nofollow  (next.config.ts, API·이미지 포함 전 경로)
 *
 * 오픈할 때: Vercel 환경변수 SITE_INDEXING=on 을 Production 에 넣고 다시 배포한다.
 * (값이 없거나 on 이 아니면 숨김 상태다. next.config.ts 도 같은 값을 본다.)
 */
export const siteIndexable = process.env.SITE_INDEXING === "on";

/** 검색에 올릴 대표 주소. 화면별 대표 주소(canonical)·sitemap·robots.txt 가 이 값을 쓴다. */
export const SITE_ORIGIN = "https://www.semuin.co.kr";
/** 대표 주소의 호스트. 이 호스트가 아닌 주소(bethestar.vercel.app 등)는 오픈 뒤에도 검색에 올리지 않는다 (next.config.ts). */
export const SITE_HOST = "www.semuin.co.kr";
