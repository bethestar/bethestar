// 행정안전부 「지방세관계법 운영 예규」(국가법령정보센터 행정규칙 API 응답) → 법별 항목
//
// 본문(조문내용)은 줄바꿈 없이 한 덩어리로 온다. 장 머리 "제1장 지방세기본법(법…시행령…시행규칙-일련번호)" 로 법을 나누고,
// 항목 머리 "법2…시행령2-1[친족관계]" 로 항목을 나눈다. 문단은 "1." "가." "※" 같은 머리 앞에서 나눈다(원문 줄바꿈이 없어 추정).

const CHAPTER_SITE = {
  지방세기본법: "local-tax-basic",
  지방세징수법: "local-tax-collection",
  지방세법: "local-tax",
  지방세특례제한법: "local-tax-incentive",
};

const CHAPTER_RE = /제\s*(\d+)\s*장\s*(지방세기본법|지방세징수법|지방세법|지방세특례제한법)\s*\(법…시행령…시행규칙-일련번호\)/g;
// 법2-1, 법2…시행령2-1, 법84의5…시행령85의3-1, 법106…영101-1, 법106…시행령103…규칙52-1, 법62-2…시행령43-1
const ITEM_RE =
  /법(\d+(?:의\d+)?)(?:-(\d+))?(?:…(?:시행령|영)(\d+(?:의\d+)?))?(?:…(?:시행규칙|규칙)(\d+(?:의\d+)?))?-(\d+)\s*\[([^\[\]]{1,80})\]/g;

function articleAnchor(article) {
  const [n, b] = article.split("의");
  return `a${Number(n)}${b ? `-${Number(b)}` : ""}`;
}

/** 줄바꿈이 사라진 본문을 문단으로 나눈다 */
export function splitLocalParagraphs(text) {
  const t = text
    .replace(/<img[^<>]*>(?:<\/img>)?/gi, "\n[표·그림은 원문 참조]\n")
    .replace(/\s+/g, " ")
    .replace(/([가-힣])(?=\d{1,2}\.\s[가-힣「])/g, "$1\n")
    .replace(/(참고)\s*(?=ㆍ)/g, "$1\n")
    .replace(/([.다:\]」])\s*(?=\d{1,2}\.\s*[^\d\s.])/g, "$1\n")
    .replace(/([.다:\]」])\s*(?=[가-하]\.\s)/g, "$1\n")
    .replace(/([.다:\]」])\s*(?=[①-⑳])/g, "$1\n")
    .replace(/\s*(?=※)/g, "\n")
    .replace(/\s*(?=\(\d순위\))/g, "\n")
    .replace(/([.:])\s*(?=ㆍ\s)/g, "$1\n");
  return t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function parseLocalRules(raw) {
  const svc = raw.body.AdmRulService;
  const info = svc["행정규칙기본정보"];
  const text = String(svc["조문내용"] ?? "");
  const meta = {
    issuedAt: `${info["발령일자"].slice(0, 4)}.${info["발령일자"].slice(4, 6)}.${info["발령일자"].slice(6, 8)}.`,
    no: info["발령번호"],
  };
  const problems = [];
  const chapters = [...text.matchAll(CHAPTER_RE)];
  if (chapters.length !== 4) problems.push(`장 머리를 ${chapters.length}개 찾음 (4개여야 함)`);
  const docs = [];
  chapters.forEach((ch, ci) => {
    const site = CHAPTER_SITE[ch[2]];
    const start = ch.index + ch[0].length;
    const end = ci + 1 < chapters.length ? chapters[ci + 1].index : text.length;
    const body = text.slice(start, end);
    const heads = [...body.matchAll(ITEM_RE)];
    const items = [{ kind: "heading", level: 1, text: `제${ch[1]}장 ${ch[2]}` }];
    const used = new Set();
    heads.forEach((h, hi) => {
      const [whole, law, lawBranch, decree, rule, , title] = h;
      const contentEnd = hi + 1 < heads.length ? heads[hi + 1].index : body.length;
      const content = body.slice(h.index + whole.length, contentEnd);
      const no = whole.slice(0, whole.indexOf("[")).trim();
      if (lawBranch) problems.push(`${ch[2]} ${no}: "법${law}-${lawBranch}" 형식이라 법 제${law}조에 붙임 (확실하지 않음)`);
      const paragraphs = splitLocalParagraphs(content);
      let anchor = `r${no.replace(/…/g, "-").replace(/의/g, "_").replace(/[법령영시행규칙]/g, "")}`;
      for (let i = 2; used.has(anchor); i++) anchor = `${anchor}-d${i}`;
      used.add(anchor);
      const deleted = paragraphs.length === 0 || /^<?\s*삭제/.test(paragraphs.join(" "));
      const item = {
        kind: "rule",
        no,
        anchor,
        lawArticle: law,
        lawAnchor: articleAnchor(law),
        title: title.trim(),
        paragraphs,
        deleted,
      };
      if (decree) {
        item.decreeArticle = decree;
        item.decreeAnchor = articleAnchor(decree);
      }
      if (rule) item.ruleArticle = rule;
      items.push(item);
    });
    docs.push({ site, items });
  });
  // 본문에 이미지로만 들어간 표 (법33-2 등) — 원문에서 확인하라고 알린다
  return { docs, problems, meta };
}
