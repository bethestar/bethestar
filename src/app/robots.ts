import type { MetadataRoute } from "next";
import { siteIndexable } from "@/lib/siteIndexing";

// 오픈 전(SITE_INDEXING 이 on 이 아님)에는 모든 검색 로봇의 수집을 막는다. src/lib/siteIndexing.ts 참고.
export default function robots(): MetadataRoute.Robots {
  if (!siteIndexable) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return { rules: { userAgent: "*", allow: "/" } };
}
