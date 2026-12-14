import "server-only";
import { getDelegatedAdmRules, getLawDocument, getThreeTier, resolveAdmRule, type LawDocument } from "./lawGoKr";
import {
  buildAdmRuleMap,
  buildDelegationMap,
  mergeLinkMaps,
  type AdmRulePhrase,
  type DelegateLevel,
  type DelegationMap,
} from "./lawDelegation";

/** 한 법률과 그 시행령·시행규칙의 법령ID */
export interface LawFamily {
  law: string;
  decree?: string;
  rule?: string;
}

/**
 * 법률·시행령 화면의 위임 문구 링크. 3단비교나 하위 법령을 못 가져오면 링크 없이 본문만 보이도록 undefined.
 * (본문 표시가 위임 연결 때문에 실패하면 안 된다.)
 */
export async function getDelegationMap(page: LawDocument, pageLevel: "law" | "decree", family: LawFamily): Promise<DelegationMap | undefined> {
  try {
    const levels: DelegateLevel[] = pageLevel === "law" ? ["decree", "rule"] : ["rule"];
    const [three, ...docs] = await Promise.all([
      getThreeTier(family.law),
      ...levels.map((lv) => (family[lv] ? getLawDocument(family[lv]!) : Promise.resolve(undefined))),
    ]);
    const targets: Partial<Record<DelegateLevel, LawDocument>> = {};
    levels.forEach((lv, i) => {
      const doc = docs[i];
      // 3단비교가 말하는 시행령·시행규칙과 이름이 같은 문서만 쓴다 (다른 법령 조문을 잘못 보여 주지 않게).
      const expected = lv === "decree" ? three.decreeName : three.ruleName;
      if (doc && expected && doc.name.replace(/\s+/g, "") === expected.replace(/\s+/g, "")) targets[lv] = doc;
    });
    if (!Object.keys(targets).length) return undefined;
    return buildDelegationMap({ page, pageLevel, targets, rows: three.rows });
  } catch (err) {
    console.error("위임 조문 연결 실패", family.law, err instanceof Error ? err.message : err);
    return undefined;
  }
}

/**
 * "○○부장관이 정하는" 처럼 행정규칙(훈령·고시)에 맡긴 문구의 링크.
 * 국가법령정보센터 위임 법령 조회(lsDelegated)의 위임행정규칙을 쓰고, 옛 판 일련번호는 같은 행정규칙ID 의 현행본으로 바꾼다.
 * 실패하면 undefined (본문은 그대로 보인다).
 */
export async function getAdmRuleMap(page: LawDocument): Promise<DelegationMap | undefined> {
  try {
    const raw = await getDelegatedAdmRules(page.id);
    if (!raw.length) return undefined;
    const resolved = new Map(
      await Promise.all(
        [...new Map(raw.map((r) => [r.serial, r.title])).entries()].map(async ([serial, title]) => [serial, await resolveAdmRule(serial, title)] as const),
      ),
    );
    const groups = new Map<string, AdmRulePhrase>();
    for (const r of raw) {
      const k = `${r.jo}|${r.loc}|${r.linkText}`;
      const g = groups.get(k) ?? { jo: r.jo, loc: r.loc, linkText: r.linkText, lineText: r.lineText, rules: [] };
      const info = resolved.get(r.serial);
      if (info && !g.rules.some((x) => x.serial === info.serial)) g.rules.push(info);
      groups.set(k, g);
    }
    return buildAdmRuleMap(page, [...groups.values()]);
  } catch (err) {
    console.error("위임 행정규칙 연결 실패", page.id, err instanceof Error ? err.message : err);
    return undefined;
  }
}

/** 화면의 모든 위임 링크: 하위 법령(법률·시행령 화면) + 위임 행정규칙(모든 단계). */
export async function getPageLinks(page: LawDocument, pageLevel: "law" | "decree" | "rule", family?: LawFamily): Promise<DelegationMap | undefined> {
  const [lower, admrul] = await Promise.all([
    pageLevel !== "rule" && family ? getDelegationMap(page, pageLevel, family) : Promise.resolve(undefined),
    getAdmRuleMap(page),
  ]);
  return mergeLinkMaps(lower, admrul);
}
