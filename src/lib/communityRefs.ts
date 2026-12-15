// 커뮤니티 글·댓글 속 근거(조문 인용·사건번호)를 찾는다. 런타임 의존성 없음(브라우저·서버 공용).
//
// 법령 본문용 규칙(lawRefs.ts)은 「법령명」이나 "법·영"처럼 법령 문장 문맥을 전제로 해서,
// 회원이 평소 쓰는 "소득세법 89조 1항", "소령 154①", "조특법 제69조" 같은 표기는 잡지 못한다.
// 여기서는 이 사이트 메뉴에 있는 법령의 이름·줄임말 뒤에 조문 번호가 붙은 것만 링크한다(어느 법인지 확실할 때만).
// - 이름 뒤 조문: "소득세법 시행령 제154조제1항", "「소득세법」 제89조", "소령 154조 1항", "조특법 §69①"
// - 앞에서 법령이 나온 뒤의 "같은 법 제n조"·"법 n조"·"영 n조"·"시행규칙 n조" → 그 법령 묶음
// - 바로 앞 인용에 이어지는 "제154조 및 제155조", "154조, 155조" → 앞 인용과 같은 법령
// - 기본통칙·집행기준: "소득세법 기본통칙 89-154…1", "「소득세법 기본통칙」 89-154...1", "소득세법 집행기준 89-154-1"
//   (번호 앞에 법령 이름과 "기본통칙·통칙·집행기준"이 있을 때만. 지방세 운영예규는 번호 체계가 달라 아직 뺀다)
// - 사건번호: 법원 판결("2015두12345", "95누123")과 조세심판원 결정("조심2020서1234")

export type CatalogLevel = "law" | "decree" | "rule";

/** 이 사이트 메뉴에 있는 법령 한 건 (서버의 communityLawCatalog 가 만든다) */
export interface CatalogDoc {
  id: string;
  name: string;
  /** 이 사이트 법령 화면 주소 (#a89 를 붙여 이동) */
  href: string;
  level: CatalogLevel;
  /** 같은 법률·시행령·시행규칙 묶음 이름 (법률 이름) */
  group: string;
  /** 법률이고 이 사이트에 통칙·집행기준 화면이 있으면 그 주소 (통칙 데이터의 메뉴 id 와 함께) */
  rules?: { menu: string; bsc?: string; exe?: string };
}

export interface LawRef {
  kind: "law";
  start: number;
  end: number;
  docId: string;
  docName: string;
  href: string;
  /** 조문 앵커 "a154" 또는 "a155-2" */
  anchor: string;
  hang?: number;
  /** "3" 또는 "3-2" */
  ho?: string;
  /** "소득세법 시행령 제154조제1항" */
  label: string;
}

export interface CaseRef {
  kind: "case";
  start: number;
  end: number;
  /** "2015두12345", "조심2020서1234" */
  no: string;
  court: "court" | "tribunal";
  href: string;
}

export interface RuleRef {
  kind: "rule";
  start: number;
  end: number;
  /** bsc 기본통칙, exe 집행기준 */
  ruleKind: "bsc" | "exe";
  /** 통칙 데이터의 메뉴 id (income-tax) */
  menu: string;
  /** 통칙 앵커 r89-154-1, 집행기준 e89-154-1 */
  anchor: string;
  /** 89-154…1 / 89-154-1 */
  no: string;
  lawName: string;
  href: string;
  /** "소득세법 기본통칙 89-154…1" */
  label: string;
}

export type CommunityRef = LawRef | CaseRef | RuleRef;

/**
 * 줄임말 (공백 뺀 정식 이름 → 줄임말들). 메뉴에 그 법령이 있을 때만 쓴다.
 * 다른 낱말과 헷갈리는 줄임말(법령·부령·지법 등)은 넣지 않는다.
 */
const ALIASES: Record<string, string[]> = {
  소득세법: ["소법", "소득법"],
  소득세법시행령: ["소령", "소득령", "소득세령", "소법시행령", "소법 시행령"],
  소득세법시행규칙: ["소칙", "소득칙", "소법시행규칙", "소법 시행규칙"],
  법인세법: ["법법", "법인법"],
  법인세법시행령: ["법인령", "법인세령", "법법시행령", "법법 시행령"],
  법인세법시행규칙: ["법인칙", "법법시행규칙", "법법 시행규칙"],
  부가가치세법: ["부법", "부가법", "부가세법"],
  부가가치세법시행령: ["부가령", "부가세령", "부가세법 시행령", "부가세법시행령", "부법 시행령", "부법시행령"],
  부가가치세법시행규칙: ["부가칙", "부가세법 시행규칙", "부가세법시행규칙", "부법 시행규칙"],
  조세특례제한법: ["조특법"],
  조세특례제한법시행령: ["조특령", "조특법 시행령", "조특법시행령"],
  조세특례제한법시행규칙: ["조특칙", "조특규칙", "조특법 시행규칙", "조특법시행규칙"],
  상속세및증여세법: ["상증법", "상증세법"],
  상속세및증여세법시행령: ["상증령", "상증세령", "상증법 시행령", "상증법시행령", "상증세법 시행령", "상증세법시행령"],
  상속세및증여세법시행규칙: ["상증칙", "상증규칙", "상증법 시행규칙", "상증법시행규칙", "상증세법 시행규칙"],
  종합부동산세법: ["종부법", "종부세법"],
  종합부동산세법시행령: ["종부령", "종부세령", "종부세법 시행령", "종부세법시행령"],
  종합부동산세법시행규칙: ["종부칙", "종부세법 시행규칙", "종부세법시행규칙"],
  국세기본법: ["국기법"],
  국세기본법시행령: ["국기령", "국기법 시행령", "국기법시행령"],
  국세기본법시행규칙: ["국기칙", "국기법 시행규칙", "국기법시행규칙"],
  국제조세조정에관한법률: ["국조법"],
  국제조세조정에관한법률시행령: ["국조령", "국조법 시행령", "국조법시행령"],
  국제조세조정에관한법률시행규칙: ["국조칙", "국조법 시행규칙", "국조법시행규칙"],
  국세징수법: ["국징법"],
  국세징수법시행령: ["국징령", "국징법 시행령"],
  지방세기본법: ["지기법"],
  지방세특례제한법: ["지특법"],
  지방세특례제한법시행령: ["지특령", "지특법 시행령"],
};

const NORM = (s: string) => s.replace(/\s+/g, "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 이름 속 띄어쓰기는 있어도 없어도 맞게 */
const loose = (s: string) => esc(NORM(s)).split("").join("[ \\t]?");

// 조문 번호: "제154조의2", "154조 의2", "§154", "§155의2" + 항("제1항", "1항", "①") + 호("제3호", "3호의2")
// "3조원"처럼 돈 단위는 빼려고 "조" 뒤 "원"은 받지 않는다.
const ART =
  "(?:§[ \\t]?(\\d{1,4})(?:[ \\t]?의[ \\t]?(\\d{1,3}))?|(?:제[ \\t]?)?(\\d{1,4})[ \\t]?조(?!원)(?:[ \\t]?의[ \\t]?(\\d{1,3}))?)" +
  "(?:[ \\t]?(?:제[ \\t]?)?(\\d{1,3})[ \\t]?항|[ \\t]?([\\u2460-\\u2473]))?" +
  "(?:[ \\t]?(?:제[ \\t]?)?(\\d{1,3})[ \\t]?호(?:[ \\t]?의[ \\t]?(\\d{1,2}))?)?";
const ART_GROUPS = 8;
/** 앞이 글자·숫자에 붙어 있으면 다른 낱말의 일부로 본다 */
const NOT_AFTER_WORD = "(?<![가-힣A-Za-z0-9])";

const FAMILY_WORDS: [RegExp, "same" | CatalogLevel][] = [
  [/^같은\s?법\s?시행령$/, "decree"],
  [/^같은\s?법\s?시행규칙$/, "rule"],
  [/^같은\s?(?:법|영)$/, "same"],
  [/^(?:시행령|영|령)$/, "decree"],
  [/^(?:시행규칙|규칙)$/, "rule"],
  [/^법$/, "law"],
];
const FAMILY_ALT = "같은[ \\t]?법[ \\t]?시행령|같은[ \\t]?법[ \\t]?시행규칙|같은[ \\t]?법|같은[ \\t]?영|시행령|시행규칙|규칙|법|영|령";

/** 바로 앞 인용에 이어지는 인용으로 볼 사이 글자 */
const CHAIN_GAP = /^(?:\s|,|ㆍ|·|및|또는|와|과|이나|이랑|랑|하고|그리고|내지|부터|~|-)*$/;

const COURT_RE = new RegExp(
  `(?<![0-9가-힣A-Za-z])((?:19|20)?\\d{2})[ \\t]?(두|누|구합|구단|구|도|다|나|가합|가단|재두|헌바|헌마|헌가)[ \\t]?(\\d{2,6})(?![0-9])`,
  "g",
);
const TRIBUNAL_RE = /(?<![가-힣A-Za-z0-9])(조심|국심)[ \t]?(\d{4})[ \t]?([가-힣])[ \t]?(\d{1,5})(?![0-9])/g;

// 통칙 번호 "89-154…1"(마지막 칸은 …, ..., ··, - 로도 씀), 집행기준 번호 "89-154-1". 조문 번호엔 "의2"가 붙을 수 있다.
const RNUM = "\\d{1,3}(?:의\\d{1,2})?";
const RULE_NUM = `(${RNUM})-(${RNUM})(…|\\.{2,3}|·{2,3}|ㆍ{2,3}|-)(\\d{1,3})(?![0-9])`;
const RULE_WORD = "(기본통칙|통칙|집행기준)";

export interface RefFinder {
  find(text: string): CommunityRef[];
  /** 이름·줄임말로 법령 찾기 (근거 찾기 창) */
  docs: CatalogDoc[];
}

/** 카탈로그로 찾기 함수를 만든다. 정규식은 한 번만 만든다. */
export function makeRefFinder(catalog: CatalogDoc[]): RefFinder {
  const byAlias = new Map<string, CatalogDoc>();
  for (const d of catalog) {
    const n = NORM(d.name);
    if (!byAlias.has(n)) byAlias.set(n, d);
    for (const a of ALIASES[n] ?? []) if (!byAlias.has(NORM(a))) byAlias.set(NORM(a), d);
  }
  const names = [...byAlias.keys()].sort((a, b) => b.length - a.length);
  const lawRe = names.length
    ? new RegExp(`${NOT_AFTER_WORD}(?:「[ \\t]?)?(${names.map(loose).join("|")})[ \\t]?」?[ \\t]?${ART}`, "g")
    : null;
  const famRe = new RegExp(`${NOT_AFTER_WORD}(${FAMILY_ALT})[ \\t]?${ART}`, "g");
  const bareRe = new RegExp(`${NOT_AFTER_WORD}${ART}`, "g");
  // 통칙·집행기준이 있는 법률 이름·줄임말
  const ruleNames = [...byAlias.entries()].filter(([, d]) => d.rules).map(([n]) => n).sort((a, b) => b.length - a.length);
  const ruleRe = ruleNames.length
    ? new RegExp(
        `${NOT_AFTER_WORD}(?:「[ \\t]?)?(${ruleNames.map(loose).join("|")})[ \\t]?」?[ \\t]?「?${RULE_WORD}」?[ \\t]?${RULE_NUM}`,
        "g",
      )
    : null;
  const groups = new Map<string, Partial<Record<CatalogLevel, CatalogDoc>>>();
  for (const d of catalog) ((groups.get(d.group) ?? groups.set(d.group, {}).get(d.group)!)[d.level] ??= d);

  function find(text: string): CommunityRef[] {
    type Hit = { start: number; end: number; how: "law" | "fam" | "bare"; doc?: CatalogDoc; fam?: string; art: (string | undefined)[] };
    const hits: Hit[] = [];
    if (lawRe) {
      for (const m of text.matchAll(lawRe)) {
        const doc = byAlias.get(NORM(m[1]));
        if (doc) hits.push({ start: m.index!, end: m.index! + m[0].length, how: "law", doc, art: m.slice(2, 2 + ART_GROUPS) });
      }
    }
    for (const m of text.matchAll(famRe)) {
      hits.push({ start: m.index!, end: m.index! + m[0].length, how: "fam", fam: m[1], art: m.slice(2, 2 + ART_GROUPS) });
    }
    for (const m of text.matchAll(bareRe)) {
      hits.push({ start: m.index!, end: m.index! + m[0].length, how: "bare", art: m.slice(1, 1 + ART_GROUPS) });
    }
    // 같은 자리에서는 이름 붙은 것 → 법·영 → 번호만 순으로, 먼저 시작하는 것을 고른다
    const rank = { law: 0, fam: 1, bare: 2 };
    hits.sort((a, b) => a.start - b.start || rank[a.how] - rank[b.how] || b.end - a.end);

    const out: CommunityRef[] = [];
    let last: CatalogDoc | undefined; // 마지막으로 이름이 나온 법령
    let prev: { end: number; doc: CatalogDoc } | undefined; // 바로 앞 링크
    let pos = 0;
    for (const h of hits) {
      if (h.start < pos) continue;
      let doc: CatalogDoc | undefined;
      if (h.how === "law") doc = h.doc;
      else if (h.how === "fam") {
        if (!last) continue;
        const kind = FAMILY_WORDS.find(([re]) => re.test(h.fam!.replace(/\s+/g, " ")))?.[1];
        doc = kind === "same" ? last : kind ? groups.get(last.group)?.[kind] : undefined;
      } else {
        // 번호만 쓴 인용은 바로 앞 인용에 이어질 때만
        if (prev && CHAIN_GAP.test(text.slice(prev.end, h.start))) doc = prev.doc;
      }
      if (!doc) continue;
      const ref = toRef(doc, h.start, h.end, h.art);
      if (!ref) continue;
      out.push(ref);
      pos = h.end;
      prev = { end: h.end, doc };
      if (h.how !== "bare") last = doc;
    }

    // 기본통칙·집행기준
    if (ruleRe) {
      for (const m of text.matchAll(ruleRe)) {
        const doc = byAlias.get(NORM(m[1]));
        const isExe = m[2] === "집행기준";
        // 통칙은 마지막 칸을 …(또는 ..., ··, -)로, 집행기준은 - 로만 쓴다
        if (isExe && m[5] !== "-") continue;
        const nums = [m[3], m[4], m[6]];
        const page = isExe ? doc?.rules?.exe : doc?.rules?.bsc;
        if (!doc?.rules || !page) continue;
        const ruleKind = isExe ? "exe" : "bsc";
        const no = isExe ? `${nums[0]}-${nums[1]}-${nums[2]}` : `${nums[0]}-${nums[1]}…${nums[2]}`;
        const anchor = ruleAnchor(ruleKind, no);
        out.push({
          kind: "rule",
          start: m.index!,
          end: m.index! + m[0].length,
          ruleKind,
          menu: doc.rules.menu,
          anchor,
          no,
          lawName: doc.name,
          href: `${page}#${anchor}`,
          label: `${doc.name} ${isExe ? "집행기준" : "기본통칙"} ${no}`,
        });
      }
    }

    // 사건번호
    for (const m of text.matchAll(COURT_RE)) {
      const no = `${m[1]}${m[2]}${m[3]}`;
      out.push({ kind: "case", start: m.index!, end: m.index! + m[0].length, no, court: "court", href: caseHref(no, "court") });
    }
    for (const m of text.matchAll(TRIBUNAL_RE)) {
      const no = `${m[1]}${m[2]}${m[3]}${m[4]}`;
      out.push({ kind: "case", start: m.index!, end: m.index! + m[0].length, no, court: "tribunal", href: caseHref(no, "tribunal") });
    }
    out.sort((a, b) => a.start - b.start);
    // 겹치면 앞의 것만
    return out.filter((r, i) => i === 0 || out.slice(0, i).every((p) => p.end <= r.start));
  }

  return { find, docs: catalog };
}

function toRef(doc: CatalogDoc, start: number, end: number, a: (string | undefined)[]): LawRef | undefined {
  const jo = a[0] ?? a[2];
  const joSub = a[0] ? a[1] : a[3];
  if (!jo || Number(jo) === 0) return undefined;
  const hang = a[4] ? Number(a[4]) : a[5] ? a[5].charCodeAt(0) - 0x2460 + 1 : undefined;
  const ho = a[6] ? (a[7] ? `${a[6]}-${a[7]}` : a[6]) : undefined;
  const anchor = `a${Number(jo)}${joSub ? `-${Number(joSub)}` : ""}`;
  return {
    kind: "law",
    start,
    end,
    docId: doc.id,
    docName: doc.name,
    href: doc.href,
    anchor,
    hang: hang || undefined,
    ho,
    label: refLabel(doc.name, anchor, hang, ho),
  };
}

/** "소득세법 시행령 제155조의2제1항제3호" */
export function refLabel(docName: string, anchor: string, hang?: number, ho?: string): string {
  const [jo, sub] = anchor.replace(/^a/, "").split("-");
  let s = `${docName} 제${jo}조${sub ? `의${sub}` : ""}`;
  if (hang) s += `제${hang}항`;
  if (ho) {
    const [h, hs] = ho.split("-");
    s += `제${h}호${hs ? `의${hs}` : ""}`;
  }
  return s;
}

/** 본문에 넣는 글: 「소득세법 시행령」 제154조제1항 */
export function refInsertText(docName: string, anchor: string, hang?: number): string {
  return `「${docName}」 ${refLabel("", anchor, hang).trim()}`;
}

/** 사건번호 → 이 사이트 판례 검색 */
export function caseHref(no: string, court: "court" | "tribunal"): string {
  const qs = new URLSearchParams({ type: "case", q: no });
  if (court === "tribunal") qs.set("court", "tribunal");
  return `/search?${qs}`;
}

/** 통칙 번호 → 앵커: 89-154…1 → r89-154-1, 2의2-0…1 → r2_2-0-1, 집행기준 1의2-2-1 → e1_2-2-1 (통칙 데이터와 같은 규칙) */
export function ruleAnchor(kind: "bsc" | "exe", no: string): string {
  return (kind === "bsc" ? "r" : "e") + no.replace("…", "-").replace(/의/g, "_");
}

/** 앵커 → 통칙 번호 (ruleAnchor 의 반대) */
export function ruleNoFromAnchor(anchor: string): string {
  const kind = anchor[0];
  const parts = anchor.slice(1).replace(/_/g, "의").split("-");
  return kind === "r" && parts.length === 3 ? `${parts[0]}-${parts[1]}…${parts[2]}` : parts.join("-");
}

/** 사건번호 칸 글("2015두12345, 2015두12346(병합)")에서 첫 사건번호를 근거 키 모양으로 */
export function normalizeCaseNo(s: string): string | undefined {
  const m = s.match(/((?:19|20)?\d{2})\s?(두|누|구합|구단|구|도|다|나|가합|가단|재두|헌바|헌마|헌가)\s?(\d{2,6})/) ?? null;
  if (m) return `${m[1]}${m[2]}${m[3]}`;
  const t = s.match(/(조심|국심)\s?(\d{4})\s?([가-힣])\s?(\d{1,5})/);
  return t ? `${t[1]}${t[2]}${t[3]}${t[4]}` : undefined;
}

/** 근거로 저장할 것 (같은 것은 한 번). 조문은 조 단위로 묶는다. 통칙·판례는 ref_key 로 */
export type RefRow = { docId: string; anchor: string } | { refKey: string };
export function refRows(refs: CommunityRef[]): RefRow[] {
  const seen = new Set<string>();
  const out: RefRow[] = [];
  for (const r of refs) {
    const row: RefRow =
      r.kind === "law"
        ? { docId: r.docId, anchor: r.anchor }
        : r.kind === "rule"
          ? { refKey: `${r.ruleKind}:${r.menu}:${r.anchor}` }
          : { refKey: `case:${r.no}` };
    const k = "refKey" in row ? row.refKey : `${row.docId}:${row.anchor}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(row);
  }
  return out;
}
