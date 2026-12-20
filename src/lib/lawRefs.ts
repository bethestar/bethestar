// 법령 본문 속 조문 인용("제20조제1항", 「법인세법」 제52조, 법 제20조, 영 제38조)을 찾는다. 런타임 의존성 없음.
//
// 어느 법령의 조문인지 확실할 때만 링크한다.
// - 바로 앞이 「법령명」 → 그 법령 (단, 「…」 뒤 괄호에 "개정되기 전" 등이 있거나 앞에 "종전의"가 있으면 옛 법이라 링크하지 않음)
// - "같은 법"·"같은 영"·"같은 법 시행령" → 같은 줄에서 바로 앞에 나온 법령
// - "법" / "영" (시행령·시행규칙에서) → 상위 법률 / 시행령, "이 법"·"이 영"·"이 규칙" → 지금 문서
// - "제20조 및 제21조", "제20조부터 제22조까지"처럼 이어지는 인용 → 앞 인용과 같은 법령
// - 바로 앞 낱말이 "부칙"이거나 "…법·…령·…규칙" 등으로 끝나면 (어느 법인지 모름) 링크하지 않음
// - 그 밖의 "제n조" → 지금 문서

export type RefLevel = "law" | "decree" | "rule";

export type RefTarget =
  | { kind: "self" }
  | { kind: "family"; level: RefLevel }
  | { kind: "named"; name: string };

export interface ArticleRef {
  start: number;
  end: number;
  /** "20" 또는 "20-2" (앵커 a20 / a20-2) */
  jo: string;
  hang?: number;
  /** "2" 또는 "22-2" */
  ho?: string;
  /** "나" */
  mok?: string;
  /** "제2항 및 제3항"·"제2항부터 제4항까지"처럼 같은 조의 항이 이어지면 그 항들 (이때 hang 은 비운다) */
  hangs?: number[];
  /** "제1호 및 제2호"처럼 같은 항(조)의 호가 이어지면 그 호들 (이때 ho 는 비운다) */
  hos?: string[];
  target: RefTarget;
}

/**
 * 인용 바로 뒤에 같은 단계 번호가 "및·또는·,·ㆍ·와·과 제n항" 또는 "부터 제n항까지"로 이어지면 그 번호들과 이어진 글자 길이.
 * 가지번호(제2호의2)가 섞인 범위는 번호를 셀 수 없어 이어지는 데까지만 본다.
 */
function siblingRun(after: string, unit: "항" | "호", first: string): { nums: string[]; len: number } | null {
  const nums = [first];
  let pos = 0;
  // 가지번호는 "제2호의2"처럼 호 뒤에 붙는다
  const list = new RegExp(`^\\s*(?:,|ㆍ|·|및|또는|와|과|이나)\\s*제(\\d+)${unit}(?:의(\\d+))?`);
  const range = new RegExp(`^\\s*부터\\s*제(\\d+)${unit}(의\\d+)?\\s*까지`);
  for (;;) {
    const rest = after.slice(pos);
    const r = rest.match(range);
    if (r) {
      const from = Number(nums[nums.length - 1]);
      const to = Number(r[1]);
      if (r[2] || !Number.isInteger(from) || !Number.isInteger(to) || to <= from || to - from > 30) break;
      for (let k = from + 1; k <= to; k++) nums.push(String(k));
      pos += r[0].length;
      continue;
    }
    const l = rest.match(list);
    if (!l) break;
    nums.push(l[2] ? `${l[1]}-${l[2]}` : l[1]);
    pos += l[0].length;
  }
  return nums.length > 1 ? { nums, len: pos } : null;
}

const TOKEN = /제(\d+)조(?:의\s?(\d+))?(?:\s?제(\d+)항)?(?:\s?제(\d+)호(?:의(\d+))?)?(?:\s?([가-하])목)?/g;
// "나목·다목", "제1호 및 제2호", "제1항부터 제3항까지"처럼 같은 단계가 여럿이면 한 단계 위(호·항·조)를 보여 준다.
const SIB = /^\s*(?:,|ㆍ|·|및|또는|부터|와|과|이나)\s*/;
// 앞 인용과 이 인용 사이에 이것들만 있으면 이어지는 인용으로 본다.
// "법 제51조제1항, 같은 조 제5항 단서, 제52조제1항"처럼 나열 중간에 "같은 조(항) …"가 끼어도 앞 인용과 같은 법령으로 본다
// (2026-12-20, 시행령의 상위법 인용이 시행령 조문으로 열리던 오류). "각 호 외의 부분 및 제n조"는 상위법·지금 문서 양쪽이 다 있어 이어받지 않는다
// (외부감사규정 제13조의3 "영 제15조제2항 각 호 외의 부분 및 제13조의2"는 규정 자신의 제13조의2).
const CHAIN_GAP = /^(?:\s|,|ㆍ|·|및|또는|부터|까지|와|과|이나|나|제\d+항|제\d+호(?:의\d+)?|[가-하]목|각\s?호|같은\s?(?:조|항)|본문|단서|전단|후단)*$/;

export function findArticleRefs(text: string, pageLevel: RefLevel): ArticleRef[] {
  const out: ArticleRef[] = [];
  let prev: { end: number; target: RefTarget | null } | null = null;
  let lastQualified: RefTarget | null = null;
  /** lastQualified 인용이 끝난 위치 ("같은 법"이 그보다 뒤에 나온 「법령명」을 가리키는지 가리는 데 씀) */
  let lastQualifiedAt = -1;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index!;
    const end = start + m[0].length;
    // 바로 앞이 한글 낱말에 붙어 있으면(예: "동법제3조") 건너뛴다. "제"로 시작하는 토큰만 본다.
    let target: RefTarget | null;
    if (prev && CHAIN_GAP.test(text.slice(prev.end, start))) {
      target = prev.target;
    } else {
      target = qualify(text.slice(0, start), pageLevel, lastQualified, lastQualifiedAt);
      if (target && target.kind !== "self") {
        lastQualified = target;
        lastQualifiedAt = end;
      }
    }
    prev = { end, target };
    if (!target) continue;
    let hang = m[3] ? Number(m[3]) : undefined;
    let ho = m[4] ? (m[5] ? `${m[4]}-${m[5]}` : m[4]) : undefined;
    let mok = m[6] || undefined;
    // 같은 조의 항(또는 같은 항의 호)이 이어지면 한 링크로 묶어 그 항(호)들을 같이 펼친다 (2026-12-20 사용자 요청 "2항 및 3항이니까 묶어 같이")
    if (!mok && (ho || hang !== undefined)) {
      const run = ho ? siblingRun(text.slice(end), "호", ho) : siblingRun(text.slice(end), "항", String(hang));
      if (run) {
        const refEnd = end + run.len;
        if (ho) out.push({ start, end: refEnd, jo: m[2] ? `${m[1]}-${m[2]}` : m[1], hang, hos: run.nums, target });
        else out.push({ start, end: refEnd, jo: m[2] ? `${m[1]}-${m[2]}` : m[1], hangs: run.nums.map(Number), target });
        prev = { end: refEnd, target };
        continue;
      }
    }
    const after = text.slice(end).replace(SIB, (g) => (g ? "\u0000" : g));
    const sib = after.startsWith("\u0000") ? after.slice(1) : "";
    if (sib) {
      if (mok) {
        if (/^[가-하]목/.test(sib)) mok = undefined;
      } else if (ho) {
        if (/^제\d+호/.test(sib)) ho = undefined;
      } else if (hang !== undefined && /^제\d+항/.test(sib)) hang = undefined;
    }
    out.push({ start, end, jo: m[2] ? `${m[1]}-${m[2]}` : m[1], hang, ho, mok, target });
  }
  return out;
}

/** 인용 바로 앞 글로 어느 법령인지 정한다. 모르면 null (링크 안 함). */
function qualify(pre: string, pageLevel: RefLevel, lastRef: RefTarget | null, lastAt: number): RefTarget | null {
  // 표 안에서 줄이 바뀌어 "법  │\n│제64조"처럼 테두리가 끼면 테두리를 걷고 본다 (조특령 제61조 계산식 표).
  // 단, 그 줄 안에 칸 사이 넓은 띄어쓰기가 있으면 여러 칸을 나란히 적은 표라 윗줄 글자가 이 인용의 앞말이 아니다 (조특령 제17조).
  const wrap = pre.match(/(?:^|\n)│([^\n]*)│\s*\n\s*│\s*$/);
  const p = (wrap && !/\S {4,}\S/.test(wrap[1]) ? pre.slice(0, wrap.index! + wrap[0].length).replace(/\s*│\s*\n\s*│\s*$/, "") : pre).replace(/\s+$/, "");
  // 「법령명」 (뒤에 괄호가 붙을 수 있음)
  const named = p.match(/(종전의\s*|구\s*)?「([^「」]+)」(\s*\(([^()]*)\))?$/);
  if (named) {
    if (named[1]) return null;
    if (named[4] && /전의|전\s?것|폐지|법률\s?제\d+호|대통령령\s?제\d+호/.test(named[4])) return null;
    return { kind: "named", name: named[2].replace(/\s+/g, " ").trim() };
  }
  const same = p.match(/같은\s?(법|영)(\s?시행령|\s?시행규칙)?$/);
  if (same) {
    // "같은 법"은 바로 앞에 나온 법령. 조문 인용 없이 이름만 나온 「법령명」(예: 「조세특례제한법」에 따른 조세특례(같은 법 제104조의8…))이
    // 마지막 조문 인용보다 뒤에 있으면 그 법령으로 본다.
    let last = lastRef;
    const head = p.slice(0, p.length - same[0].length);
    const names = [...head.matchAll(/(종전의\s*|구\s*)?「([^「」]+)」/g)];
    const lastName = names[names.length - 1];
    if (lastName && lastName.index! + lastName[0].length > lastAt) {
      if (lastName[1]) return null;
      last = { kind: "named", name: lastName[2].replace(/\s+/g, " ").trim() };
    }
    if (!last) return null;
    if (!same[2]) return last;
    // "같은 법 시행령" — 앞 법령이 법률 이름일 때만
    const lower = same[2].trim();
    if (last.kind === "named" && !/시행령|시행규칙/.test(last.name)) return { kind: "named", name: `${last.name} ${lower}` };
    if (last.kind === "family" && last.level === "law") return { kind: "family", level: lower === "시행령" ? "decree" : "rule" };
    return null;
  }
  if (/(?:^|[^가-힣])이\s?(법|영|규칙)$/.test(p)) return { kind: "self" };
  if (/(?:^|[^가-힣])법$/.test(p)) return pageLevel === "law" ? null : { kind: "family", level: "law" };
  if (/(?:^|[^가-힣])영$/.test(p)) return pageLevel === "rule" ? { kind: "family", level: "decree" } : null;
  if (/(?:^|[^가-힣])(규칙|시행령|시행규칙)$/.test(p)) return null;
  const word = p.match(/([가-힣]+)$/)?.[1];
  if (word && (word === "부칙" || word === "구" || /(법|령|규칙|규정|조례|협약|조약|법률)$/.test(word))) return null;
  return { kind: "self" };
}
