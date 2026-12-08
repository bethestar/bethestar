import "server-only";
import { getLawDocument, getThreeTier, type LawDocument } from "./lawGoKr";
import { buildDelegationMap, type DelegateLevel, type DelegationMap } from "./lawDelegation";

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
