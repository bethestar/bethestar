import { getCase } from "@/lib/lawGoKr";
import { findSnippet, type SnippetSize } from "@/lib/caseSnippet";
import SnippetText from "./SnippetText";

/** 판례 한 건의 발췌. 판결문을 받아(하루 캐시) 검색어가 처음 나오는 곳을 보여 준다. 못 받으면 아무것도 안 그린다. */
export default async function CaseSnippet({ id, terms, size }: { id: string; terms: string[]; size: SnippetSize }) {
  let detail;
  try {
    detail = await getCase(id);
  } catch {
    return null;
  }
  if (!detail) return null;
  const snippet = findSnippet(
    [
      { label: "판시사항", text: detail.holdings },
      { label: "판결요지", text: detail.summary },
      { label: "참조조문", text: detail.refArticles },
      { label: "본문", text: detail.body },
    ],
    terms,
    size,
  );
  return snippet ? <SnippetText snippet={snippet} lines={size.lines} /> : null;
}
