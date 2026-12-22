import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/siteIndexing";
import { communityCategories, otherLawCategories, readyCalculators, taxLaws } from "@/lib/menuData";
import { canSeeBoard, isMembersOnlyBoard } from "@/lib/communityShared";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { ACCOUNTING_DOCS } from "@/lib/accountingDocs";
import { getOfficeRuleRefs } from "@/lib/officeRules";
import { sectionsOf } from "@/components/law/TaxSectionView";

/**
 * 검색엔진에 알려 줄 화면 목록 (/sitemap.xml). robots.txt 가 오픈 뒤에 이 주소를 알린다 (src/app/robots.ts).
 *
 * 넣는 기준: 실제로 열리고(다른 주소로 넘기지 않고), 검색 제외(noindex)가 아니며, 로봇 수집을 막지 않은 화면.
 * 넣지 않는 것:
 *  - 커뮤니티 글 화면과 구인·구직·세무사 전용 게시판: 내용이 회원 전용이라 화면마다 noindex 다. (게시판 목록은 넣는다.)
 *  - 검색·부동산 정보·로그인·가입·내 정보: 화면마다 noindex 이거나 로그인으로 넘긴다.
 *  - 예규·판례 목록과 상세: robots.txt 에서 수집을 막는다.
 * 화면을 새로 만들면 여기에 넣을지 함께 정한다.
 */
const STATIC_PATHS = [
  "/",
  "/tax",
  "/tax/changes",
  "/accounting",
  "/accounting/accounts",
  "/calculator",
  "/tools",
  "/close",
  "/yearend",
  "/biz-status",
  "/links",
  "/forms",
  "/forms/labor-contract",
  "/support",
  "/guide",
  "/terms",
  "/privacy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const usableTaxLaws = taxLaws.filter((l) => TAX_LAW_IDS[l.id]);
  const paths = [
    ...STATIC_PATHS,
    // 세법: 법·시행령·시행규칙·통칙·집행기준·별표·서식 탭 (예규·판례 탭은 뺀다)
    ...usableTaxLaws.flatMap((l) =>
      sectionsOf(l)
        .filter((s) => s.id !== "rulings")
        .map((s) => `/tax/${l.id}/${s.id}`),
    ),
    // 세법별 국세청 사무처리규정 본문
    ...usableTaxLaws.flatMap((l) => getOfficeRuleRefs(l.id).map((r) => `/tax/${l.id}/office-rules/${r.slug}`)),
    ...usableTaxLaws.map((l) => `/forms/${l.id}`),
    // 기타법: 분야 목록, 법령 본문(법 탭은 ? 없이, 시행령·시행규칙 탭은 ?tab= 으로)
    ...otherLawCategories.map((c) => `/other-laws/${c.id}`),
    ...otherLawCategories.flatMap((c) =>
      c.laws.flatMap((l) => {
        const base = `/other-laws/${c.id}/${l.id}`;
        const docTabs = (OTHER_LAW_DOCS[l.id] ?? []).filter((d) => d.key !== "law").map((d) => `${base}?tab=${d.key}`);
        return [base, ...docTabs];
      }),
    ),
    ...ACCOUNTING_DOCS.map((d) => `/accounting/${d.slug}`),
    ...readyCalculators.map((c) => `/calculator/${c.id}`),
    // 커뮤니티: 첫 화면, 전체 글, 로그아웃 방문자에게 목록이 보이는 게시판
    "/community",
    "/community/all",
    ...communityCategories.filter((c) => !isMembersOnlyBoard(c.id) && canSeeBoard(c.id)).map((c) => `/community/${c.id}`),
  ];
  return [...new Set(paths)].map((p) => ({ url: `${SITE_ORIGIN}${p === "/" ? "" : p}` }));
}
